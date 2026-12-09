"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  aiFlags,
  defaultReviewPurpose,
  type AiReviewState,
  type CriteriaScan,
} from "@/lib/ai-review";
import { decisionLabels } from "@/lib/library-review";

const control =
  "w-full min-w-0 border-2 border-black bg-white px-3 py-2 text-sm disabled:opacity-50";
const button =
  "border-2 border-black bg-white px-3 py-2 text-sm font-bold hover:bg-lime-100 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2";
async function post(body: Record<string, unknown>) {
  const response = await fetch("/api/library/ai-review", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok)
    throw new Error(data.error || "Could not complete AI review.");
  return data;
}
export default function AiReviewPanel({
  playlist,
  snapshot,
  selectedIds,
  revision,
  onDecisionsChanged,
}: {
  playlist: string;
  snapshot: string;
  selectedIds: string[];
  revision: number | undefined;
  onDecisionsChanged: () => void;
}) {
  const [state, setState] = useState<AiReviewState | null>(null);
  const [purpose, setPurpose] = useState(defaultReviewPurpose);
  const [expanded, setExpanded] = useState(true);
  const [runChoice, setRunChoice] = useState("");
  const [filter, setFilter] = useState("attention");
  const [focus, setFocus] = useState(true);
  const [sessionReviewed, setSessionReviewed] = useState(0);
  const pageSize = focus ? 10 : 20;
  const sessionFinished = focus && sessionReviewed >= 10;
  const [purposeRevision, setPurposeRevision] = useState(0);
  const [scan, setScan] = useState<CriteriaScan | null>(null);
  const [criteriaOpen, setCriteriaOpen] = useState(true);
  const purposeDirty = useRef(false);
  const requestSequence = useRef(0);
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [selectionRevision, setSelectionRevision] = useState<number | null>(
    null,
  );
  const [confirmation, setConfirmation] = useState<{
    ids: string[];
    revision: number;
  } | null>(null);
  const [autoPaused, setAutoPaused] = useState(false);
  const purposeLoaded = useRef(false);
  const confirmButton = useRef<HTMLButtonElement>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const load = useCallback(
    async (signal?: AbortSignal) => {
      const sequence = ++requestSequence.current;
      const params = new URLSearchParams({
        playlist,
        page: String(page),
        filter,
        pageSize: String(pageSize),
      });
      if (runChoice) params.set("run", runChoice);
      const response = await fetch(`/api/library/ai-review?${params}`, {
        cache: "no-store",
        signal,
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Could not load AI suggestions.");
      if (
        signal?.aborted ||
        !mounted.current ||
        sequence !== requestSequence.current
      )
        return;
      setState(data);
      if (!purposeLoaded.current)
        setCriteriaOpen(
          !data.run ||
            !data.criteria.saved ||
            !!data.run?.legacy_scope ||
            !!data.run?.criteria_changed,
        );
      if (!purposeLoaded.current || !purposeDirty.current) {
        setPurpose(data.criteria.purpose);
        setPurposeRevision(data.criteria.revision);
        purposeLoaded.current = true;
      }
      if (page > Math.max(1, Math.ceil(data.total / pageSize)))
        setPage(Math.max(1, Math.ceil(data.total / pageSize)));
    },
    [playlist, page, filter, runChoice, pageSize],
  );
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setSelected(new Set());
    setConfirmation(null);
    load(controller.signal)
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [load, revision]);
  const run = state?.run;
  const active = run && ["queued", "running"].includes(run.state);
  const unfinished = run && ["queued", "running", "paused"].includes(run.state);
  const differentCriteria =
    !!run &&
    (run.criteria_changed ||
      run.legacy_scope ||
      purpose.trim() !== run.purpose);
  useEffect(() => {
    if (!active || !run || autoPaused) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        await post({ action: "step", run: run.id });
        if (!disposed) await load();
      } catch (e) {
        if (!disposed) {
          setError(
            e instanceof Error
              ? e.message
              : "AI progress could not be refreshed.",
          );
          setAutoPaused(true);
        }
      }
      if (!disposed) timer = setTimeout(tick, 1500);
    };
    timer = setTimeout(tick, 800);
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [active, run?.id, run?.state, run?.pending, run?.calls, load, autoPaused]);
  useEffect(() => {
    if (confirmation) confirmButton.current?.focus();
  }, [confirmation]);
  async function action(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The action could not finish.");
      await load().catch(() => {});
    } finally {
      setBusy(false);
    }
  }
  async function start(scope: "all" | "selected") {
    await action(async () => {
      const data = await post({
        action: "start",
        playlist,
        snapshot,
        purpose,
        purposeRevision,
        ...(scope === "selected" ? { ids: selectedIds } : {}),
      });
      setRunChoice(data.id);
      setPage(1);
      purposeDirty.current = false;
      setCriteriaOpen(false);
      setSessionReviewed(0);
      setFilter("attention");
      setSelected(new Set());
      setAutoPaused(false);
      setNotice(
        "AI review started. Your decisions will only change when you approve suggestions.",
      );
    });
  }
  async function decide(
    actionName: "approve" | "dismiss",
    ids: string[],
    atRevision: number,
  ) {
    if (!run) return;
    await action(async () => {
      const result = await post({
        action: actionName,
        run: run.id,
        ids,
        revision: atRevision,
      });
      setConfirmation(null);
      setSessionReviewed((n) => n + result.changed);
      setSelected(new Set());
      setNotice(
        actionName === "approve"
          ? `${ids.length} approved ${ids.length === 1 ? "decision" : "decisions"} saved to your library. YouTube was not changed.`
          : `${ids.length} ${ids.length === 1 ? "suggestion" : "suggestions"} dismissed. Your saved decisions are unchanged.`,
      );
      await load();
      if (actionName === "approve") onDecisionsChanged();
    });
  }
  const selectedSuggestions =
    state?.suggestions.filter((s) => selected.has(s.playlist_item_id)) || [];
  const confirmationSuggestions =
    state?.suggestions.filter((s) =>
      confirmation?.ids.includes(s.playlist_item_id),
    ) || [];
  const available =
    state?.suggestions.filter(
      (s) =>
        !differentCriteria &&
        !sessionFinished &&
        s.status === "ready" &&
        s.can_approve,
    ) || [];
  const staleSelection = selectionRevision !== state?.revision;
  return (
    <section
      className="border-2 border-black bg-violet-50 p-4 sm:p-5 space-y-4"
      aria-labelledby="ai-review-title"
    >
      <div className="flex flex-wrap gap-3 justify-between items-start">
        <div>
          <h3 id="ai-review-title" className="text-lg font-bold">
            AI-assisted review
          </h3>
          <p className="text-sm text-gray-700 mt-1">
            A few decisions at a time, guided by this playlist’s own criteria.
          </p>
        </div>
        <button
          className="text-sm font-bold underline"
          aria-expanded={expanded}
          aria-controls="ai-review-body"
          onClick={() => setExpanded((v) => !v)}
        >
          {expanded ? "Hide AI review" : "Open AI review"}
          {run ? ` · ${run.ready} awaiting review` : ""}
        </button>
      </div>
      {expanded && (
        <div id="ai-review-body" className="space-y-4">
          <details
            className="border border-violet-200 bg-white p-3"
            open={criteriaOpen}
            onToggle={(e) => setCriteriaOpen(e.currentTarget.open)}
          >
            <summary className="font-bold text-sm cursor-pointer">
              Playlist criteria
              {state?.criteria.title ? ` · ${state.criteria.title}` : ""}
              <span className="block font-normal text-xs text-gray-600 mt-1">
                {criteriaOpen
                  ? "Set what belongs here before reviewing."
                  : "Edit the saved purpose or ask AI to suggest a direction."}
              </span>
            </summary>
            <div className="space-y-3 mt-4">
              <label className="block text-sm font-bold">
                Playlist purpose
                {state?.criteria.title ? ` · ${state.criteria.title}` : ""}
                <textarea
                  className={`${control} mt-2 font-normal`}
                  rows={3}
                  maxLength={1500}
                  value={purpose}
                  disabled={!!unfinished || busy || loading}
                  onChange={(e) => {
                    purposeDirty.current = true;
                    setPurpose(e.target.value);
                  }}
                />
              </label>
              <p className="text-xs text-gray-700">
                Describe what belongs here, what to flag, and which older
                material is still useful. Criteria are saved separately for each
                playlist.
              </p>
              <div className="flex flex-wrap gap-2 items-center">
                <button
                  className={button}
                  disabled={
                    busy ||
                    loading ||
                    !!unfinished ||
                    purpose.trim().length < 20 ||
                    (state?.criteria.saved &&
                      purpose.trim() === state.criteria.purpose)
                  }
                  onClick={() =>
                    action(async () => {
                      const saved = await post({
                        action: "save_purpose",
                        playlist,
                        purpose,
                        purposeRevision,
                      });
                      purposeDirty.current = false;
                      setPurpose(saved.purpose);
                      setPurposeRevision(saved.revision);
                      setScan(null);
                      await load();
                      setNotice(
                        "Criteria saved for this playlist. Existing suggestions keep the criteria used when they were generated; start a new review to apply changes.",
                      );
                    })
                  }
                >
                  Save criteria
                </button>
                <button
                  className={button}
                  disabled={
                    busy || loading || !!unfinished || !state?.configured
                  }
                  onClick={() =>
                    action(async () => {
                      setScan(
                        await post({
                          action: "scan_criteria",
                          playlist,
                          snapshot,
                          purpose,
                          purposeRevision,
                        }),
                      );
                      setNotice(
                        "Choose a suggested direction below, edit it if needed, then save. No criteria or decisions have changed.",
                      );
                    })
                  }
                >
                  {busy ? "Working…" : "Suggest criteria with AI"}
                </button>
                <span className="text-xs">
                  {state?.criteria.saved &&
                  purpose.trim() === state.criteria.purpose
                    ? "Saved for this playlist"
                    : "Draft · saved when you save criteria or start a review"}
                </span>
                {state && purpose.trim() !== state.criteria.purpose && (
                  <button
                    className="text-xs underline"
                    disabled={busy}
                    onClick={() => {
                      purposeDirty.current = false;
                      setPurpose(state.criteria.purpose);
                      setPurposeRevision(state.criteria.revision);
                    }}
                  >
                    Reset to saved criteria
                  </button>
                )}
              </div>
              <p className="text-xs text-gray-600">
                The optional criteria scan sends a sample of up to 24
                unprotected entries’ titles, short descriptions, and creators to
                OpenAI. It uses one API request and proposes options for you to
                choose.
              </p>
              {scan && (
                <div
                  className="border border-violet-300 bg-white p-4 space-y-3"
                  aria-label="Suggested playlist criteria"
                >
                  <p className="font-bold text-sm">
                    Choose a direction for this playlist
                  </p>
                  <p className="text-sm">{scan.summary}</p>
                  <p className="text-xs text-gray-600">
                    Sampled {scan.sampled} of {scan.eligible} eligible entries
                    across the playlist. This is a starting point, not a full
                    content audit.
                  </p>
                  <div className="grid lg:grid-cols-3 gap-3">
                    {scan.proposals.map((p) => (
                      <div
                        key={p.label}
                        className="border border-gray-300 p-3 flex flex-col gap-2"
                      >
                        <h4 className="font-bold text-sm">{p.label}</h4>
                        <p className="text-xs text-gray-600">{p.reason}</p>
                        <p className="text-sm grow">{p.purpose}</p>
                        <button
                          className={button}
                          disabled={
                            busy || scan.revision !== state?.criteria.revision
                          }
                          onClick={() => {
                            purposeDirty.current = true;
                            setPurpose(p.purpose);
                            setPurposeRevision(scan.revision);
                            setNotice(
                              "Suggestion placed in the purpose field. Edit it, then save or start a review.",
                            );
                          }}
                        >
                          Use these criteria
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {differentCriteria && (
                <div
                  role="status"
                  className="border border-amber-500 bg-amber-50 p-3 text-sm space-y-2"
                >
                  <p className="font-bold">
                    {run?.legacy_scope
                      ? "These earlier results used outdated review rules."
                      : "These suggestions used different criteria."}
                  </p>
                  <p>
                    Changing the purpose does not rewrite existing results. Save
                    the criteria you want, then start a new review. Approval is
                    disabled for these results; your existing saved decisions
                    stay in place.
                  </p>
                  {unfinished && (
                    <p>
                      Stop the current review below before updating its
                      criteria.
                    </p>
                  )}
                </div>
              )}
              <p className="text-xs text-gray-700">
                Starting a review sends unprotected entries’ titles,
                descriptions (up to 1,600 characters), creator names,
                publication dates, and durations to OpenAI with this purpose. It
                uses API credits, in batches of up to 10. No video, audio, or
                transcript is analyzed. Suggestions are app-generated opinions,
                not YouTube classifications.
              </p>
              {!state?.configured && !loading && (
                <p role="status" className="text-sm">
                  AI review needs an OpenAI key configured on the server.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  className={`${button} bg-lime-200`}
                  disabled={
                    busy ||
                    loading ||
                    !state?.configured ||
                    !!unfinished ||
                    purpose.trim().length < 20
                  }
                  onClick={() => start("all")}
                >
                  Review entire playlist
                </button>
                <button
                  className={button}
                  disabled={
                    busy ||
                    loading ||
                    !state?.configured ||
                    !!unfinished ||
                    !selectedIds.length ||
                    purpose.trim().length < 20
                  }
                  onClick={() => start("selected")}
                >
                  Review selected entries ({selectedIds.length})
                </button>
                <button
                  className={button}
                  disabled={busy}
                  onClick={() =>
                    action(async () => {
                      await load();
                      setAutoPaused(false);
                    })
                  }
                >
                  Refresh suggestions
                </button>
              </div>
              <details className="text-sm">
                <summary className="cursor-pointer font-bold">
                  How protected entries and evidence work
                </summary>
                <div className="space-y-2 mt-2 text-gray-700">
                  <p>
                    Keep / protect entries are skipped. If you protect or
                    manually change an entry during analysis, its suggestion
                    cannot overwrite that choice. Approving Keep also protects
                    the entry. Dismissed suggestions stay dismissed for the same
                    purpose and imported snapshot.
                  </p>
                  <p>
                    To change a protected entry, select it in the playlist
                    workspace, choose Clear decision / unprotect, and confirm.
                    Then save a new decision. AI never removes protection.
                  </p>
                  <p>
                    Old does not mean outdated. Possible obsolescence goes to
                    Review later. A removal candidate requires clear off-topic
                    metadata; it is still only a suggestion. Any linked
                    references are checked source notes, not proof of what a
                    video teaches.
                  </p>
                </div>
              </details>
            </div>
          </details>
          {error && (
            <div
              role="alert"
              className="border border-red-700 bg-red-50 p-3 text-sm"
            >
              {error}
            </div>
          )}
          {notice && (
            <p
              role="status"
              className="border border-lime-700 bg-lime-50 p-3 text-sm"
            >
              {notice}
            </p>
          )}
          {loading && !state && <p role="status">Loading AI review…</p>}
          {run && (
            <>
              <div className="border border-violet-300 bg-white p-3 space-y-2">
                {differentCriteria && !criteriaOpen && (
                  <p className="text-sm font-bold text-amber-800">
                    These results need a new review. Open Playlist criteria to
                    update the purpose and review again.
                  </p>
                )}
                <p className="font-bold text-sm" aria-live="polite">
                  {run.state === "complete"
                    ? "Review complete"
                    : run.state === "paused"
                      ? "Review paused"
                      : run.state === "cancelled"
                        ? "Review stopped"
                        : "Review in progress"}{" "}
                  · {run.total - run.pending} / {run.total} entries processed
                </p>
                <progress
                  className="w-full accent-violet-700"
                  value={run.total - run.pending}
                  max={Math.max(run.total, 1)}
                  aria-label="AI review progress"
                />
                <p className="text-xs text-gray-700">
                  {run.ready} awaiting review · {run.approved} approved ·{" "}
                  {run.dismissed} dismissed · {run.skipped} skipped ·{" "}
                  {run.pending} remaining
                </p>
                <details className="text-xs text-gray-600">
                  <summary className="cursor-pointer">Analysis details</summary>
                  <p className="mt-2">
                    Metadata review · {run.model} · {run.calls} API requests ·{" "}
                    {run.input_tokens.toLocaleString()} input /{" "}
                    {run.output_tokens.toLocaleString()} output tokens
                  </p>
                </details>
                <details className="text-xs text-gray-700">
                  <summary className="cursor-pointer">
                    Purpose used for these suggestions
                  </summary>
                  <p className="mt-2">{run.purpose}</p>
                </details>
                {run.error_message && (
                  <p role="alert" className="text-sm text-red-800">
                    {run.error_message}
                  </p>
                )}
                {active && (
                  <p className="text-xs">
                    Keep this page open while analysis runs. Completed
                    suggestions are saved automatically.
                  </p>
                )}
                <div className="flex gap-2 flex-wrap">
                  {run.state === "paused" && (
                    <button
                      className={button}
                      disabled={busy}
                      onClick={() =>
                        action(async () => {
                          await post({ action: "resume", run: run.id });
                          setAutoPaused(false);
                          await load();
                        })
                      }
                    >
                      Resume review
                    </button>
                  )}
                  {unfinished && (
                    <button
                      className={button}
                      disabled={busy}
                      onClick={() =>
                        action(async () => {
                          await post({ action: "cancel", run: run.id });
                          await load();
                        })
                      }
                    >
                      Stop review
                    </button>
                  )}
                </div>
              </div>
              <div
                className="grid grid-cols-2 sm:grid-cols-4 gap-2"
                aria-label="Review queues"
              >
                {[
                  {
                    key: "attention",
                    label: "Needs attention",
                    count: run.queues.attention,
                  },
                  {
                    key: "keep",
                    label: "Likely keeps",
                    count: run.queues.keep,
                  },
                  {
                    key: "remove",
                    label: "Removal proposals",
                    count: run.queues.remove,
                  },
                  {
                    key: "reviewed",
                    label: "Reviewed",
                    count: run.approved + run.dismissed,
                  },
                ].map((q) => (
                  <button
                    key={q.key}
                    className={`${button} text-left ${filter === q.key ? "bg-lime-200" : ""}`}
                    aria-pressed={filter === q.key}
                    disabled={busy}
                    onClick={() => {
                      setFilter(q.key);
                      setPage(1);
                    }}
                  >
                    <span className="block text-2xl">{q.count}</span>
                    <span className="block text-xs">{q.label}</span>
                  </button>
                ))}
              </div>
              <div
                className="border border-gray-300 bg-white p-3 space-y-2"
                aria-label="Review session"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-bold text-sm">
                      {focus
                        ? "A focused session · 10 decisions"
                        : "Browse and review in batches"}
                    </p>
                    <p className="text-xs text-gray-600">
                      {focus
                        ? `${sessionReviewed} reviewed this session. You can stop at any time; saved decisions stay saved.`
                        : "Choose a queue, inspect the evidence, and approve only the entries you want."}
                    </p>
                  </div>
                  <button
                    className={button}
                    onClick={() => {
                      setFocus(!focus);
                      setPage(1);
                      setSessionReviewed(0);
                    }}
                    disabled={busy}
                  >
                    {focus ? "Browse 20 at a time" : "Start a 10-item session"}
                  </button>
                </div>
                {focus && (
                  <progress
                    className="w-full accent-lime-600"
                    aria-label="Session progress"
                    value={Math.min(sessionReviewed, 10)}
                    max={10}
                  />
                )}
                {sessionFinished && (
                  <div className="bg-lime-50 p-3 text-sm">
                    <p className="font-bold">
                      Ten decisions done. A good place to pause.
                    </p>
                    <p className="mt-1">
                      Your choices are saved. Continue when you’re ready.
                    </p>
                    <button
                      className={`${button} mt-3`}
                      onClick={() => {
                        setSessionReviewed(0);
                        setPage(1);
                      }}
                    >
                      Review the next 10
                    </button>
                  </div>
                )}
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                <label className="text-sm font-bold">
                  Review run
                  <select
                    className={`${control} mt-1 font-normal`}
                    value={runChoice || run.id}
                    disabled={busy}
                    onChange={(e) => {
                      setRunChoice(e.target.value);
                      setPage(1);
                      setAutoPaused(false);
                      setSessionReviewed(0);
                      setSelected(new Set());
                    }}
                  >
                    {state.runs.map((r) => (
                      <option value={r.id} key={r.id}>
                        {new Date(r.created_at).toLocaleString()} · {r.state}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="text-sm font-bold">
                  Show AI suggestions
                  <select
                    className={`${control} mt-1 font-normal`}
                    value={filter}
                    disabled={busy}
                    onChange={(e) => {
                      setFilter(e.target.value);
                      setPage(1);
                    }}
                  >
                    <option value="ready">Awaiting review</option>
                    <option value="attention">
                      Needs attention · prioritize decisions
                    </option>
                    <option value="keep">Likely keeps · batch review</option>
                    <option value="later">Review later proposals</option>
                    <option value="remove">Removal proposals</option>
                    <option value="flagged">Flagged for attention</option>
                    <option value="reviewed">
                      Reviewed · approved and dismissed
                    </option>
                    <option value="approved">Approved</option>
                    <option value="dismissed">Dismissed</option>
                    <option value="skipped">Skipped / protected</option>
                    <option value="all">All entries in this run</option>
                  </select>
                </label>
              </div>
              <div className="flex flex-wrap gap-3 items-center text-sm">
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    aria-label="Select this suggestion page"
                    disabled={busy || loading || !available.length}
                    checked={
                      !!available.length &&
                      available.every((s) => selected.has(s.playlist_item_id))
                    }
                    onChange={(e) => {
                      setSelected(
                        new Set(
                          e.target.checked
                            ? available.map((s) => s.playlist_item_id)
                            : [],
                        ),
                      );
                      setSelectionRevision(state.revision);
                    }}
                  />
                  Select this page
                </label>
                <span>{selectedSuggestions.length} suggestions selected</span>
                <button
                  className={button}
                  disabled={
                    busy ||
                    loading ||
                    differentCriteria ||
                    sessionFinished ||
                    !selectedSuggestions.length ||
                    staleSelection
                  }
                  onClick={() =>
                    setConfirmation({
                      ids: [...selected],
                      revision: state.revision,
                    })
                  }
                >
                  Approve selected suggestions
                </button>
                <button
                  className="underline disabled:opacity-40"
                  disabled={
                    busy ||
                    loading ||
                    sessionFinished ||
                    !selectedSuggestions.length ||
                    staleSelection
                  }
                  onClick={() =>
                    decide("dismiss", [...selected], state.revision)
                  }
                >
                  Dismiss selected
                </button>
              </div>
              {confirmation && (
                <div
                  role="alertdialog"
                  aria-label="Approve AI suggestions"
                  aria-describedby="ai-approve-description"
                  className="border-2 border-violet-800 bg-white p-4 space-y-3"
                >
                  <p id="ai-approve-description" className="font-bold">
                    Save these {confirmation.ids.length} suggested decisions?
                  </p>
                  <p className="text-sm">
                    {(["keep", "later", "remove"] as const)
                      .map(
                        (d) =>
                          `${confirmationSuggestions.filter((s) => s.assessment?.suggestedDecision === d).length} ${decisionLabels[d]}`,
                      )
                      .join(" · ")}
                  </p>
                  <p className="text-sm">
                    Keep decisions protect entries. Removal candidates remain in
                    your YouTube playlist.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      ref={confirmButton}
                      className={`${button} bg-lime-200`}
                      disabled={
                        busy ||
                        differentCriteria ||
                        confirmation.revision !== state.revision
                      }
                      onClick={() =>
                        decide(
                          "approve",
                          confirmation.ids,
                          confirmation.revision,
                        )
                      }
                    >
                      Confirm approved decisions
                    </button>
                    <button
                      className={button}
                      disabled={busy}
                      onClick={() => setConfirmation(null)}
                    >
                      Go back to suggestions
                    </button>
                  </div>
                </div>
              )}
              <div aria-busy={loading} className="space-y-3">
                {!sessionFinished && !state.suggestions.length && (
                  <p className="bg-white p-4 text-sm">
                    {run.pending
                      ? "No suggestions in this view yet. Analysis may still be running."
                      : differentCriteria
                        ? "Start a new review to build a queue using this playlist’s criteria."
                        : "This queue is clear. Choose another queue or come back later."}
                  </p>
                )}
                {(!sessionFinished ? state.suggestions : []).map((s) => (
                  <article
                    className="border border-gray-300 bg-white p-4 space-y-3"
                    key={s.playlist_item_id}
                  >
                    <div className="flex items-start gap-3">
                      {s.status === "ready" && (
                        <input
                          className="mt-1 shrink-0"
                          type="checkbox"
                          aria-label={`Select AI suggestion for entry ${s.position + 1}`}
                          disabled={
                            busy ||
                            loading ||
                            differentCriteria ||
                            !s.can_approve
                          }
                          checked={selected.has(s.playlist_item_id)}
                          onChange={(e) => {
                            setSelected((current) => {
                              const next = new Set(current);
                              if (e.target.checked)
                                next.add(s.playlist_item_id);
                              else next.delete(s.playlist_item_id);
                              return next;
                            });
                            setSelectionRevision(state.revision);
                          }}
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs text-gray-500">
                          Entry {s.position + 1} · Saved:{" "}
                          {decisionLabels[s.decision]}
                        </p>
                        <h4 className="font-bold text-sm mt-1 break-words">
                          {s.video_id ? (
                            <a
                              className="underline"
                              href={`https://www.youtube.com/watch?v=${encodeURIComponent(s.video_id)}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {s.title}
                            </a>
                          ) : (
                            s.title
                          )}
                        </h4>
                      </div>
                    </div>
                    {s.assessment ? (
                      <>
                        <div className="flex flex-wrap gap-2 text-xs">
                          <span
                            className={`px-2 py-1 font-bold ${s.assessment.flag === "relevant" ? "bg-lime-100" : "bg-amber-100"}`}
                          >
                            {aiFlags[s.assessment.flag]}
                          </span>
                          <span className="bg-gray-100 px-2 py-1">
                            {s.assessment.confidence} evidence confidence
                          </span>
                          <span className="bg-violet-100 px-2 py-1">
                            Suggest:{" "}
                            {decisionLabels[s.assessment.suggestedDecision]}
                          </span>
                        </div>
                        <p className="text-sm leading-relaxed">
                          {s.assessment.explanation}
                        </p>
                        <details className="text-xs text-gray-700">
                          <summary className="cursor-pointer font-bold">
                            Evidence and limitations
                          </summary>
                          <div className="space-y-2 mt-2">
                            {s.assessment.evidence.map((e, i) => (
                              <blockquote
                                className="border-l-2 border-gray-300 pl-3 break-words"
                                key={i}
                              >
                                {e.field}: “{e.quote}”
                              </blockquote>
                            ))}
                            {s.assessment.referenceIds.map((id) => {
                              const reference = run.references.find(
                                (r) => r.id === id,
                              );
                              return reference ? (
                                <p key={id}>
                                  <a
                                    href={reference.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="underline"
                                  >
                                    {reference.title}
                                  </a>{" "}
                                  · checked {reference.checkedAt}
                                  <br />
                                  {reference.summary}
                                </p>
                              ) : null;
                            })}
                            <p>
                              Based on metadata only; the video was not watched.
                              Publication age does not prove obsolescence.
                              Confidence is the model’s qualitative assessment,
                              not measured accuracy.
                            </p>
                          </div>
                        </details>
                        {s.status === "ready" ? (
                          <div className="flex flex-wrap gap-2 items-center">
                            <button
                              className={button}
                              disabled={
                                busy ||
                                loading ||
                                differentCriteria ||
                                !s.can_approve
                              }
                              aria-label={`Approve suggestion for entry ${s.position + 1}`}
                              onClick={() =>
                                setConfirmation({
                                  ids: [s.playlist_item_id],
                                  revision: state.revision,
                                })
                              }
                            >
                              Approve{" "}
                              {decisionLabels[s.assessment.suggestedDecision]}
                            </button>
                            <button
                              className="text-sm underline"
                              disabled={busy || loading}
                              aria-label={`Dismiss suggestion for entry ${s.position + 1}`}
                              onClick={() =>
                                decide(
                                  "dismiss",
                                  [s.playlist_item_id],
                                  state.revision,
                                )
                              }
                            >
                              Dismiss
                            </button>
                            {!s.can_approve && (
                              <p className="text-xs font-bold">
                                Protected or changed manually. Your decision
                                takes priority.
                              </p>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs font-bold capitalize">
                            {s.status}
                          </p>
                        )}
                      </>
                    ) : (
                      <p className="text-sm text-gray-600">
                        {s.skip_reason || "Waiting for analysis…"}
                      </p>
                    )}
                  </article>
                ))}
              </div>
              <div className="flex gap-3 justify-between items-center text-sm">
                <button
                  className={button}
                  disabled={busy || loading || page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous suggestions
                </button>
                <span>
                  {state.total} results · {page} /{" "}
                  {Math.max(1, Math.ceil(state.total / pageSize))}
                </span>
                <button
                  className={button}
                  disabled={busy || loading || page * pageSize >= state.total}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next suggestions
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}

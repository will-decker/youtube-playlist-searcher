"use client";

import { useState } from "react";
import type { AiReviewState, CriteriaScan } from "@/lib/ai-review";
import { buttonBase, controlBase, postAiReview } from "./library-utils";

export default function AiCriteriaDrawer({
  playlist,
  snapshot,
  selectedIds,
  aiState,
  purpose,
  purposeRevision,
  purposeDirty,
  runChoice,
  open,
  onToggleOpen,
  onPurposeChange,
  onPurposeReset,
  onPurposeSaved,
  onRunStarted,
  onRunChoiceChange,
  onRefresh,
  onBusyChange,
}: {
  playlist: string;
  snapshot: string;
  selectedIds: string[];
  aiState: AiReviewState | null;
  purpose: string;
  purposeRevision: number;
  purposeDirty: boolean;
  runChoice: string;
  open: boolean;
  onToggleOpen: () => void;
  onPurposeChange: (value: string, revision?: number) => void;
  onPurposeReset: () => void;
  onPurposeSaved: (saved: { purpose: string; revision: number }) => void;
  onRunStarted: (runId: string) => void;
  onRunChoiceChange: (runId: string) => void;
  onRefresh: () => Promise<void>;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [scan, setScan] = useState<CriteriaScan | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const run = aiState?.run ?? null;
  const active = !!run && ["queued", "running"].includes(run.state);
  const unfinished =
    !!run && ["queued", "running", "paused"].includes(run.state);
  const differentCriteria =
    !!run &&
    (run.criteria_changed ||
      run.legacy_scope ||
      purpose.trim() !== run.purpose);

  async function runAction(work: () => Promise<void>) {
    setBusy(true);
    onBusyChange?.(true);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Action could not finish.");
      await onRefresh().catch(() => {});
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  async function start(scope: "all" | "selected") {
    await runAction(async () => {
      const data = await postAiReview<{ id: string }>({
        action: "start",
        playlist,
        snapshot,
        purpose,
        purposeRevision,
        ...(scope === "selected" ? { ids: selectedIds } : {}),
      });
      setScan(null);
      setNotice(
        "AI review started. Your decisions only change when you choose or approve them.",
      );
      onRunStarted(data.id);
    });
  }

  return (
    <section
      className="border-2 border-black bg-violet-50"
      aria-label="AI review setup and status"
    >
      {/* Compact single-row status bar */}
      <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide px-2 py-0.5 bg-violet-200 text-violet-950 border border-violet-700 shrink-0">
            AI Assist
          </span>
          {run ? (
            <p className="text-sm font-medium text-gray-900 truncate">
              {active ? (
                <>
                  Analyzing{" "}
                  <strong>
                    {run.total - run.pending}/{run.total}
                  </strong>
                  …
                </>
              ) : run.state === "paused" ? (
                <span className="text-amber-900 font-bold">
                  Paused · {run.total - run.pending}/{run.total} processed
                </span>
              ) : differentCriteria ? (
                <span className="text-amber-900 font-bold">
                  Criteria updated — start a fresh review to apply
                </span>
              ) : (
                <>
                  <strong>{run.queues.attention}</strong> need attention ·{" "}
                  <strong>{run.queues.keep}</strong> likely keeps ·{" "}
                  <span className="text-gray-600">
                    {run.approved + run.dismissed} reviewed
                  </span>
                </>
              )}
            </p>
          ) : (
            <p className="text-sm text-gray-700">
              {aiState?.configured === false
                ? "AI review is not configured on this server."
                : "Set playlist criteria to prioritize attention & likely keeps."}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {run?.state === "paused" && (
            <button
              type="button"
              disabled={busy}
              className={`${buttonBase} py-1.5 text-xs`}
              onClick={() =>
                runAction(async () => {
                  await postAiReview({ action: "resume", run: run.id });
                  await onRefresh();
                })
              }
            >
              Resume
            </button>
          )}
          {unfinished && run && (
            <button
              type="button"
              disabled={busy}
              className={`${buttonBase} py-1.5 text-xs`}
              onClick={() =>
                runAction(async () => {
                  await postAiReview({ action: "cancel", run: run.id });
                  await onRefresh();
                })
              }
            >
              Stop
            </button>
          )}
          <button
            type="button"
            aria-expanded={open}
            aria-controls="ai-criteria-drawer-body"
            onClick={onToggleOpen}
            className={`${buttonBase} py-1.5 text-xs ${open ? "bg-black text-white hover:bg-gray-800" : "bg-white"}`}
          >
            {open ? "Hide AI setup" : "Criteria & AI setup"}
          </button>
        </div>
      </div>

      {/* Live progress bar visible even when collapsed */}
      {active && run && (
        <div className="px-4 pb-3 space-y-1">
          <progress
            className="w-full h-2 accent-violet-700"
            value={run.total - run.pending}
            max={Math.max(run.total, 1)}
            aria-label="AI review progress"
          />
          <p className="text-xs text-gray-600">
            Keep this tab open (or run the worker) while batches finish. You can
            already triage completed cards below.
          </p>
        </div>
      )}

      {run?.error_message && !open && (
        <div className="px-4 pb-3">
          <p role="alert" className="text-xs font-bold text-red-800">
            {run.error_message}
          </p>
        </div>
      )}

      {/* Expanded setup drawer */}
      {open && (
        <div
          id="ai-criteria-drawer-body"
          className="border-t-2 border-black bg-white p-4 sm:p-5 space-y-4"
        >
          {error && (
            <div
              role="alert"
              className="border-2 border-red-700 bg-red-50 p-3 text-sm text-red-900"
            >
              {error}
            </div>
          )}
          {notice && (
            <p
              role="status"
              className="border-2 border-lime-700 bg-lime-50 p-3 text-sm"
            >
              {notice}
            </p>
          )}
          {differentCriteria && (
            <div
              role="status"
              className="border-2 border-amber-600 bg-amber-50 p-3 text-sm space-y-1"
            >
              <p className="font-bold">
                {run?.legacy_scope
                  ? "Earlier results used outdated review rules."
                  : "These suggestions were generated with different criteria."}
              </p>
              <p className="text-xs text-gray-800">
                Save your criteria and start a new review to apply changes. Bulk
                approval of stale suggestions is disabled; your manual decisions
                stay intact.
              </p>
            </div>
          )}

          <div className="grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-5">
            {/* Left column: playlist purpose & scanner */}
            <div className="space-y-3">
              <label className="block text-sm font-bold">
                Playlist purpose
                {aiState?.criteria.title ? ` · ${aiState.criteria.title}` : ""}
                <textarea
                  className={`${controlBase} mt-1.5 font-normal`}
                  rows={3}
                  maxLength={1500}
                  value={purpose}
                  disabled={unfinished || busy}
                  onChange={(e) => onPurposeChange(e.target.value)}
                />
              </label>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  className={buttonBase}
                  disabled={
                    busy ||
                    unfinished ||
                    purpose.trim().length < 20 ||
                    (aiState?.criteria.saved &&
                      !purposeDirty &&
                      purpose.trim() === aiState.criteria.purpose)
                  }
                  onClick={() =>
                    runAction(async () => {
                      const saved = await postAiReview<{
                        purpose: string;
                        revision: number;
                      }>({
                        action: "save_purpose",
                        playlist,
                        purpose,
                        purposeRevision,
                      });
                      setScan(null);
                      onPurposeSaved(saved);
                      setNotice("Criteria saved for this playlist.");
                    })
                  }
                >
                  Save criteria
                </button>
                <button
                  type="button"
                  className={buttonBase}
                  disabled={busy || unfinished || !aiState?.configured}
                  onClick={() =>
                    runAction(async () => {
                      const result = await postAiReview<CriteriaScan>({
                        action: "scan_criteria",
                        playlist,
                        snapshot,
                        purpose,
                        purposeRevision,
                      });
                      setScan(result);
                      setNotice(
                        "Pick one of the three suggested directions below, tweak if needed, then save or start a review.",
                      );
                    })
                  }
                >
                  {busy ? "Scanning…" : "Suggest criteria with AI"}
                </button>
                {aiState && purpose.trim() !== aiState.criteria.purpose && (
                  <button
                    type="button"
                    className="text-xs font-bold underline"
                    disabled={busy}
                    onClick={onPurposeReset}
                  >
                    Reset to saved
                  </button>
                )}
              </div>
              <p className="text-xs text-gray-600">
                Optional scan samples up to 24 unprotected entries (1 API
                request). Starting a review sends unprotected titles,
                descriptions (up to 1,600 chars), creators, dates, and durations
                to OpenAI in batches of 10. No video or transcript is analyzed.
              </p>
            </div>

            {/* Right column: start run & run history */}
            <div className="space-y-3 border-t-2 lg:border-t-0 lg:border-l-2 border-gray-200 pt-4 lg:pt-0 lg:pl-5">
              <p className="text-sm font-bold">Run AI triage</p>
              {!aiState?.configured && (
                <p role="status" className="text-xs text-gray-700">
                  Configure <code>OPENAI_API_KEY</code> on the server to enable
                  AI review runs.
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  className={`${buttonBase} bg-lime-300 shadow-neo-sm`}
                  disabled={
                    busy ||
                    !aiState?.configured ||
                    unfinished ||
                    purpose.trim().length < 20
                  }
                  onClick={() => start("all")}
                >
                  Review entire playlist
                </button>
                <button
                  type="button"
                  className={buttonBase}
                  disabled={
                    busy ||
                    !aiState?.configured ||
                    unfinished ||
                    !selectedIds.length ||
                    purpose.trim().length < 20
                  }
                  onClick={() => start("selected")}
                >
                  Review selected ({selectedIds.length})
                </button>
              </div>

              {aiState && aiState.runs.length > 0 && (
                <label className="block text-xs font-bold pt-1">
                  Review run history
                  <select
                    className={`${controlBase} mt-1 text-xs font-normal`}
                    value={runChoice || run?.id || ""}
                    disabled={busy}
                    onChange={(e) => onRunChoiceChange(e.target.value)}
                  >
                    {aiState.runs.map((r) => (
                      <option value={r.id} key={r.id}>
                        {new Date(r.created_at).toLocaleString()} · {r.state}
                      </option>
                    ))}
                  </select>
                </label>
              )}

              {run && (
                <details className="text-xs text-gray-600 pt-1">
                  <summary className="cursor-pointer font-bold">
                    Run stats &amp; safety notes
                  </summary>
                  <div className="mt-2 space-y-1.5">
                    <p>
                      {run.model} · {run.calls} requests ·{" "}
                      {run.input_tokens.toLocaleString()} in /{" "}
                      {run.output_tokens.toLocaleString()} out tokens
                    </p>
                    <p>
                      {run.ready} awaiting · {run.approved} approved ·{" "}
                      {run.dismissed} dismissed · {run.skipped} skipped ·{" "}
                      {run.pending} pending
                    </p>
                    <p className="text-gray-500">
                      Protected (Keep) entries are skipped. Age alone never
                      triggers removal; YouTube is never modified here.
                    </p>
                  </div>
                </details>
              )}

              {run?.error_message && (
                <p role="alert" className="text-xs font-bold text-red-800">
                  {run.error_message}
                </p>
              )}
            </div>
          </div>

          {scan && (
            <div
              className="border-2 border-violet-700 bg-violet-50 p-4 space-y-3"
              aria-label="Suggested playlist criteria"
            >
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-bold text-sm">
                  Choose a direction for this playlist
                </p>
                <span className="text-xs text-gray-600">
                  Sampled {scan.sampled} of {scan.eligible} eligible entries
                </span>
              </div>
              <p className="text-sm text-gray-800">{scan.summary}</p>
              <div className="grid lg:grid-cols-3 gap-3">
                {scan.proposals.map((p) => (
                  <div
                    key={p.label}
                    className="border-2 border-black bg-white p-3 flex flex-col gap-2"
                  >
                    <h4 className="font-bold text-sm">{p.label}</h4>
                    <p className="text-xs text-gray-600">{p.reason}</p>
                    <p className="text-xs text-gray-900 grow leading-relaxed">
                      {p.purpose}
                    </p>
                    <button
                      type="button"
                      className={`${buttonBase} text-xs py-1.5 bg-lime-200`}
                      disabled={
                        busy || scan.revision !== aiState?.criteria.revision
                      }
                      onClick={() => {
                        onPurposeChange(p.purpose, scan.revision);
                        setNotice(
                          "Draft updated with suggested criteria. Edit if needed, then save or start a review.",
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
        </div>
      )}
    </section>
  );
}

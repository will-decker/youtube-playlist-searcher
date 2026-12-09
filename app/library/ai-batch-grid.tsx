"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { aiFlags, type AiReviewState } from "@/lib/ai-review";
import { decisionLabels } from "@/lib/library-review";
import {
  buttonBase,
  controlBase,
  decisionStyles,
  formatDuration,
  formatYear,
  fromAiSuggestion,
  postAiReview,
  readJson,
  youtubeWatchUrl,
  type TriageItem,
} from "./library-utils";

export default function AiBatchGrid({
  playlist,
  runChoice,
  initialFilter = "keep",
  differentCriteria,
  revision,
  onDecisionsChanged,
  onPreview,
}: {
  playlist: string;
  runChoice: string;
  initialFilter?: string;
  differentCriteria: boolean;
  revision: number | undefined;
  onDecisionsChanged: () => Promise<void> | void;
  onPreview: (item: TriageItem) => void;
}) {
  const [filter, setFilter] = useState(initialFilter);
  const [pageSize, setPageSize] = useState<10 | 20>(10);
  const [page, setPage] = useState(1);
  const [state, setState] = useState<AiReviewState | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [selectionRevision, setSelectionRevision] = useState<number | null>(
    null,
  );
  const [confirmApprove, setConfirmApprove] = useState(false);
  const confirmButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    setFilter(initialFilter);
    setPage(1);
  }, [initialFilter]);

  const load = useCallback(
    async (signal?: AbortSignal) => {
      const params = new URLSearchParams({
        playlist,
        page: String(page),
        filter,
        pageSize: String(pageSize),
      });
      if (runChoice) params.set("run", runChoice);
      const data = await fetch(`/api/library/ai-review?${params}`, {
        cache: "no-store",
        signal,
      }).then((r) => readJson<AiReviewState>(r, "Could not load AI queue."));
      if (signal?.aborted) return;
      setState(data);
      if (page > Math.max(1, Math.ceil(data.total / pageSize))) {
        setPage(Math.max(1, Math.ceil(data.total / pageSize)));
      }
    },
    [playlist, page, filter, pageSize, runChoice],
  );

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setSelected(new Set());
    setConfirmApprove(false);
    load(controller.signal)
      .catch((e) => {
        if (!controller.signal.aborted)
          setError(e instanceof Error ? e.message : "Could not load AI queue.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [load, revision]);

  useEffect(() => {
    if (confirmApprove) confirmButtonRef.current?.focus();
  }, [confirmApprove]);

  const run = state?.run ?? null;
  const suggestions = state?.suggestions || [];
  const available = suggestions.filter(
    (s) => !differentCriteria && s.status === "ready" && s.can_approve,
  );
  const selectedSuggestions = suggestions.filter((s) =>
    selected.has(s.playlist_item_id),
  );
  const staleSelection =
    selected.size > 0 && selectionRevision !== state?.revision;

  async function runAction(work: () => Promise<void>) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update suggestions.");
      await load().catch(() => {});
    } finally {
      setBusy(false);
    }
  }

  async function batchAction(actionName: "approve" | "dismiss") {
    if (!run || !state || !selectedSuggestions.length) return;
    await runAction(async () => {
      const ids = selectedSuggestions.map((s) => s.playlist_item_id);
      await postAiReview({
        action: actionName,
        run: run.id,
        ids,
        revision: state.revision,
      });
      setConfirmApprove(false);
      setSelected(new Set());
      setNotice(
        actionName === "approve"
          ? `Approved ${ids.length} ${ids.length === 1 ? "decision" : "decisions"} to your library. YouTube was not changed.`
          : `Dismissed ${ids.length} ${ids.length === 1 ? "suggestion" : "suggestions"}.`,
      );
      await onDecisionsChanged();
      await load();
    });
  }

  async function decideOne(
    itemId: string,
    decision: "keep" | "later" | "remove",
  ) {
    if (!run || !state) return;
    await runAction(async () => {
      await postAiReview({
        action: "decide",
        run: run.id,
        ids: [itemId],
        decision,
        revision: state.revision,
      });
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(itemId);
        return next;
      });
      setNotice(`Saved ${decisionLabels[decision]} to your library.`);
      await onDecisionsChanged();
      await load();
    });
  }

  if (!run && !loading) {
    return (
      <div className="border-2 border-black bg-white p-6 text-center text-sm text-gray-600">
        No AI review run exists for this snapshot yet. Open{" "}
        <strong>Criteria &amp; AI setup</strong> above to start one.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Queue pills + page size toggle */}
      {run && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="AI batch queues">
            {[
              { key: "keep", label: "Likely keeps", count: run.queues.keep },
              {
                key: "attention",
                label: "Needs attention",
                count: run.queues.attention,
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
              { key: "skipped", label: "Skipped", count: run.skipped },
            ].map((q) => (
              <button
                key={q.key}
                type="button"
                aria-pressed={filter === q.key}
                disabled={busy}
                onClick={() => {
                  setFilter(q.key);
                  setPage(1);
                }}
                className={`border-2 border-black px-3 py-1.5 text-xs sm:text-sm font-bold flex items-center gap-2 ${
                  filter === q.key
                    ? "bg-black text-white shadow-neo-sm"
                    : "bg-white hover:bg-lime-100"
                }`}
              >
                <span>{q.label}</span>
                <span
                  className={`px-1.5 py-0.5 text-xs tabular-nums ${
                    filter === q.key
                      ? "bg-lime-400 text-black"
                      : "bg-gray-100 text-gray-800"
                  }`}
                >
                  {q.count}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs">
            <label className="sr-only" htmlFor="ai-grid-filter-more">
              More AI filters
            </label>
            <select
              id="ai-grid-filter-more"
              className={`${controlBase} py-1.5 text-xs w-auto`}
              value={filter}
              disabled={busy}
              onChange={(e) => {
                setFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="keep">Likely keeps</option>
              <option value="attention">Needs attention</option>
              <option value="remove">Removal proposals</option>
              <option value="later">Review later proposals</option>
              <option value="ready">All awaiting review</option>
              <option value="flagged">Flagged for attention</option>
              <option value="reviewed">Reviewed (approved + dismissed)</option>
              <option value="approved">Approved</option>
              <option value="dismissed">Dismissed</option>
              <option value="skipped">Skipped / protected</option>
              <option value="all">All in run</option>
            </select>
            <button
              type="button"
              className={`${buttonBase} py-1.5 text-xs`}
              onClick={() => {
                setPageSize((s) => (s === 10 ? 20 : 10));
                setPage(1);
              }}
            >
              {pageSize === 10 ? "Show 20" : "Show 10"}
            </button>
          </div>
        </div>
      )}

      {differentCriteria && (
        <div
          role="status"
          className="border-2 border-amber-600 bg-amber-50 p-3 text-sm"
        >
          <strong>Criteria changed since this run.</strong> Batch approval is
          paused; open <strong>Criteria &amp; AI setup</strong> to start a fresh
          review, or override individual items manually.
        </div>
      )}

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

      {/* Sticky batch action bar with inline confirmation */}
      <div className="sticky top-0 z-10 border-2 border-black bg-gray-50 p-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 font-bold cursor-pointer">
              <input
                type="checkbox"
                aria-label="Select this suggestion page"
                disabled={busy || loading || !available.length}
                checked={
                  available.length > 0 &&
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
                  setSelectionRevision(state?.revision ?? null);
                  setConfirmApprove(false);
                }}
                className="h-4 w-4 accent-lime-700"
              />
              Select page ({available.length})
            </label>
            {selectedSuggestions.length > 0 && (
              <span className="text-xs font-bold px-2 py-0.5 bg-lime-200 border border-black">
                {selectedSuggestions.length} selected
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              className={`${buttonBase} bg-lime-300 text-xs py-1.5`}
              disabled={
                busy ||
                loading ||
                differentCriteria ||
                !selectedSuggestions.length ||
                staleSelection
              }
              onClick={() => setConfirmApprove(true)}
            >
              Approve selected ({selectedSuggestions.length})
            </button>
            <button
              type="button"
              className={`${buttonBase} text-xs py-1.5`}
              disabled={
                busy || loading || !selectedSuggestions.length || staleSelection
              }
              onClick={() => batchAction("dismiss")}
            >
              Dismiss selected
            </button>
          </div>
        </div>

        {confirmApprove && selectedSuggestions.length > 0 && (
          <div
            role="alertdialog"
            aria-label="Confirm batch approval"
            className="border-2 border-violet-800 bg-white p-3.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="text-sm space-y-0.5">
              <p className="font-bold">
                Save {selectedSuggestions.length} AI-suggested{" "}
                {selectedSuggestions.length === 1 ? "decision" : "decisions"}?
              </p>
              <p className="text-xs text-gray-700">
                {(["keep", "later", "remove"] as const)
                  .map(
                    (d) =>
                      `${selectedSuggestions.filter((s) => s.assessment?.suggestedDecision === d).length} ${decisionLabels[d]}`,
                  )
                  .join(" · ")}{" "}
                — YouTube stays unchanged.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                ref={confirmButtonRef}
                type="button"
                disabled={busy}
                className={`${buttonBase} bg-lime-300 text-xs py-1.5`}
                onClick={() => batchAction("approve")}
              >
                Confirm save
              </button>
              <button
                type="button"
                disabled={busy}
                className={`${buttonBase} text-xs py-1.5`}
                onClick={() => setConfirmApprove(false)}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Visual card grid */}
      <div aria-busy={loading}>
        {!loading && suggestions.length === 0 ? (
          <div className="border-2 border-black bg-white p-8 text-center text-sm text-gray-600">
            {run?.pending
              ? "No suggestions in this view yet — analysis is still running."
              : "This queue is clear. Choose another queue above."}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {suggestions.map((s) => {
              const isSelected = selected.has(s.playlist_item_id);
              const duration = formatDuration(s.duration_seconds);
              const year = formatYear(s.published_at);
              const item = fromAiSuggestion(s, run?.references || []);
              const aiPick = s.assessment?.suggestedDecision;
              return (
                <article
                  key={s.playlist_item_id}
                  className={`border-2 border-black bg-white flex flex-col overflow-hidden transition-shadow ${
                    isSelected
                      ? "ring-2 ring-black shadow-neo-sm bg-lime-50/40"
                      : "hover:shadow-neo-sm"
                  }`}
                >
                  {/* Color accent bar */}
                  <div
                    className={`h-1.5 w-full ${
                      aiPick
                        ? decisionStyles[aiPick].stripe
                        : decisionStyles[s.decision].stripe
                    }`}
                  />

                  {/* Thumbnail header */}
                  <div className="relative aspect-video bg-neutral-900 overflow-hidden border-b-2 border-black group">
                    {s.thumbnail ? (
                      <img
                        src={s.thumbnail}
                        alt=""
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs text-neutral-400 px-4 text-center">
                        {s.availability !== "available"
                          ? "Metadata unavailable"
                          : "No thumbnail"}
                      </div>
                    )}

                    {/* Select checkbox overlay */}
                    {s.status === "ready" && (
                      <label className="absolute top-2 left-2 flex items-center gap-1.5 bg-white/95 border-2 border-black px-2 py-1 cursor-pointer shadow-sm">
                        <input
                          type="checkbox"
                          aria-label={`Select entry ${s.position + 1}: ${s.title}`}
                          disabled={
                            busy ||
                            loading ||
                            differentCriteria ||
                            !s.can_approve
                          }
                          checked={isSelected}
                          onChange={(e) => {
                            setSelected((curr) => {
                              const next = new Set(curr);
                              if (e.target.checked)
                                next.add(s.playlist_item_id);
                              else next.delete(s.playlist_item_id);
                              return next;
                            });
                            setSelectionRevision(state?.revision ?? null);
                            setConfirmApprove(false);
                          }}
                          className="h-4 w-4 accent-lime-700"
                        />
                        <span className="font-mono text-[11px] font-bold">
                          #{s.position + 1}
                        </span>
                      </label>
                    )}

                    {/* Play preview button */}
                    {s.video_id && (
                      <button
                        type="button"
                        onClick={() => onPreview(item)}
                        aria-label={`Preview ${s.title}`}
                        className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/35 transition-colors"
                      >
                        <span className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity bg-lime-400 text-black border-2 border-black px-2.5 py-1 text-xs font-bold shadow-neo-sm">
                          ▶ Preview
                        </span>
                      </button>
                    )}

                    {duration && (
                      <span className="absolute bottom-2 right-2 px-1.5 py-0.5 bg-black/90 text-white font-mono text-[11px] font-bold">
                        {duration}
                      </span>
                    )}
                  </div>

                  {/* Body */}
                  <div className="p-3.5 flex flex-col gap-2.5 grow">
                    <div>
                      <h4 className="font-bold text-sm leading-snug line-clamp-2 break-words">
                        {s.video_id ? (
                          <a
                            href={youtubeWatchUrl(s.video_id)}
                            target="_blank"
                            rel="noreferrer"
                            className="hover:underline"
                          >
                            {s.title}
                          </a>
                        ) : (
                          s.title
                        )}
                      </h4>
                      <p className="text-xs text-gray-600 mt-1 truncate">
                        {s.uploader || "Creator unknown"}
                        {year ? ` · ${year}` : ""}
                      </p>
                    </div>

                    {s.assessment ? (
                      <>
                        <div className="flex flex-wrap gap-1 text-[11px]">
                          <span
                            className={`px-1.5 py-0.5 font-bold ${
                              s.assessment.flag === "relevant"
                                ? "bg-lime-100 text-lime-950"
                                : "bg-amber-100 text-amber-950"
                            }`}
                          >
                            {aiFlags[s.assessment.flag]}
                          </span>
                          <span className="px-1.5 py-0.5 bg-violet-100 text-violet-950 font-bold">
                            AI: {decisionStyles[s.assessment.suggestedDecision].short}
                          </span>
                          <span className="px-1.5 py-0.5 bg-gray-100 text-gray-700">
                            {s.assessment.confidence}
                          </span>
                        </div>
                        <p className="text-xs text-gray-700 leading-relaxed line-clamp-3">
                          {s.assessment.explanation}
                        </p>
                        <details className="text-[11px] text-gray-600">
                          <summary className="cursor-pointer font-bold">
                            Evidence ({s.assessment.evidence.length})
                          </summary>
                          <div className="mt-1.5 space-y-1">
                            {s.assessment.evidence.map((ev, i) => (
                              <blockquote
                                key={i}
                                className="border-l-2 border-gray-300 pl-2 break-words"
                              >
                                {ev.field}: “{ev.quote}”
                              </blockquote>
                            ))}
                          </div>
                        </details>
                      </>
                    ) : (
                      <p className="text-xs text-gray-600">
                        {s.skip_reason || "Waiting for analysis…"}
                      </p>
                    )}

                    {/* Quick 1-click footer */}
                    <div className="mt-auto pt-2 border-t border-gray-200 flex items-center justify-between gap-1.5">
                      {s.status === "ready" && s.decision !== "keep" ? (
                        <div className="grid grid-cols-3 gap-1.5 w-full">
                          {(["keep", "later", "remove"] as const).map((d) => (
                            <button
                              key={d}
                              type="button"
                              disabled={busy}
                              onClick={() => decideOne(s.playlist_item_id, d)}
                              className={`border border-black px-2 py-1 text-xs font-bold ${
                                decisionStyles[d].button
                              } ${aiPick === d ? "ring-1 ring-black" : ""}`}
                            >
                              {decisionStyles[d].short}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="flex items-center justify-between w-full text-xs">
                          <span
                            className={`px-2 py-0.5 font-bold ${decisionStyles[s.decision].badge}`}
                          >
                            {decisionStyles[s.decision].label}
                          </span>
                          <span className="text-gray-500 capitalize">
                            {s.status}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Pagination */}
      {state && state.total > pageSize && (
        <div className="flex items-center justify-between gap-3 text-sm pt-2">
          <button
            type="button"
            className={buttonBase}
            disabled={busy || loading || page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            Previous
          </button>
          <span className="text-xs font-bold tabular-nums">
            {state.total} items · Page {page} of{" "}
            {Math.max(1, Math.ceil(state.total / pageSize))}
          </span>
          <button
            type="button"
            className={buttonBase}
            disabled={busy || loading || page * pageSize >= state.total}
            onClick={() => setPage((p) => p + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}

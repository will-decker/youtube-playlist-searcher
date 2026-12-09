"use client";

import { useCallback, useEffect, useState } from "react";
import { aiFlags, type AiReviewState } from "@/lib/ai-review";
import {
  decisionLabels,
  type Decision,
  type ReviewResults,
} from "@/lib/library-review";
import {
  buttonBase,
  decisionStyles,
  formatDate,
  formatDuration,
  fromAiSuggestion,
  fromReviewItem,
  postAiReview,
  postReview,
  readJson,
  youtubeEmbedUrl,
  youtubeWatchUrl,
  type TriageItem,
} from "./library-utils";

type QueueOption = {
  id: string;
  source: "ai" | "manual";
  filter: string;
  label: string;
  count: number;
};

type UndoRecord = {
  source: "ai" | "manual";
  runId?: string;
  itemId: string;
  title: string;
  savedDecision: Exclude<Decision, "unreviewed"> | "dismissed";
  previousDecision: Decision;
  revisionAfter: number;
};

const SPRINT_GOAL = 10;

export default function FocusTriageDeck({
  playlist,
  snapshot,
  summary,
  revision,
  aiState,
  differentCriteria,
  runChoice,
  previewModalOpen,
  onDecisionsChanged,
  onSwitchToGrid,
  onOpenAiSetup,
}: {
  playlist: string;
  snapshot: string;
  summary: ReviewResults["summary"] | null;
  revision: number | undefined;
  aiState: AiReviewState | null;
  differentCriteria: boolean;
  runChoice: string;
  previewModalOpen: boolean;
  onDecisionsChanged: () => Promise<void> | void;
  onSwitchToGrid: (target?: { source?: "library" | "ai"; aiFilter?: string }) => void;
  onOpenAiSetup: () => void;
}) {
  const run = aiState?.run ?? null;
  const hasUsableAi =
    !!run && !differentCriteria && (run.queues.attention > 0 || run.queues.keep > 0);

  const queues: QueueOption[] =
    run && !differentCriteria
      ? [
          {
            id: "ai:attention",
            source: "ai",
            filter: "attention",
            label: "Needs attention",
            count: run.queues.attention,
          },
          {
            id: "ai:keep",
            source: "ai",
            filter: "keep",
            label: "Likely keeps",
            count: run.queues.keep,
          },
          {
            id: "ai:remove",
            source: "ai",
            filter: "remove",
            label: "Removal proposals",
            count: run.queues.remove,
          },
          {
            id: "manual:unreviewed",
            source: "manual",
            filter: "unreviewed",
            label: "All unreviewed",
            count: summary?.unreviewed ?? 0,
          },
        ]
      : [
          {
            id: "manual:unreviewed",
            source: "manual",
            filter: "unreviewed",
            label: "Unreviewed",
            count: summary?.unreviewed ?? 0,
          },
          {
            id: "manual:later",
            source: "manual",
            filter: "later",
            label: "Review later",
            count: summary?.later ?? 0,
          },
          {
            id: "manual:remove",
            source: "manual",
            filter: "remove",
            label: "Removal candidates",
            count: summary?.remove ?? 0,
          },
        ];

  const defaultQueueId = hasUsableAi
    ? run!.queues.attention > 0
      ? "ai:attention"
      : "ai:keep"
    : "manual:unreviewed";

  const [queueId, setQueueId] = useState<string>(defaultQueueId);
  const [userPickedQueue, setUserPickedQueue] = useState(false);

  // Sync default queue once AI state arrives if user hasn't picked one yet.
  useEffect(() => {
    if (!userPickedQueue && hasUsableAi) {
      setQueueId(run!.queues.attention > 0 ? "ai:attention" : "ai:keep");
    } else if (
      !queues.some((q) => q.id === queueId)
    ) {
      setQueueId("manual:unreviewed");
    }
  }, [hasUsableAi, run?.queues.attention, userPickedQueue, queueId, queues.length]);

  const activeQueue =
    queues.find((q) => q.id === queueId) || queues[0];

  const [items, setItems] = useState<TriageItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [index, setIndex] = useState(0);
  const [queueRevision, setQueueRevision] = useState<number | undefined>(
    revision,
  );
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [showFullDesc, setShowFullDesc] = useState(false);
  const [confirmUnprotect, setConfirmUnprotect] = useState(false);
  const [error, setError] = useState("");
  const [undoRecord, setUndoRecord] = useState<UndoRecord | null>(null);
  const [sprint, setSprint] = useState({ keep: 0, later: 0, remove: 0, dismissed: 0 });
  const [refreshTick, setRefreshTick] = useState(0);

  const sprintTotal =
    sprint.keep + sprint.later + sprint.remove + sprint.dismissed;
  const sprintComplete = sprintTotal >= SPRINT_GOAL;

  const pageSize = activeQueue.source === "ai" ? 20 : 50;

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    async function loadQueue() {
      try {
        if (activeQueue.source === "ai" && run) {
          const params = new URLSearchParams({
            playlist,
            page: String(page),
            filter: activeQueue.filter,
            pageSize: "20",
          });
          if (runChoice || run.id) params.set("run", runChoice || run.id);
          const data = await fetch(`/api/library/ai-review?${params}`, {
            signal: controller.signal,
            cache: "no-store",
          }).then((r) => readJson<AiReviewState>(r, "Could not load triage queue."));
          if (controller.signal.aborted) return;
          const mapped = data.suggestions.map((s) =>
            fromAiSuggestion(s, data.run?.references || []),
          );
          if (page > 1 && mapped.length === 0 && data.total > 0) {
            setPage(Math.max(1, Math.ceil(data.total / 20)));
            return;
          }
          setItems(mapped);
          setTotal(data.total);
          setQueueRevision(data.revision);
          setIndex((cur) => Math.min(cur, Math.max(0, mapped.length - 1)));
        } else {
          const params = new URLSearchParams({
            playlist,
            snapshot,
            q: "",
            page: String(page),
            sort: "position",
            availability: "all",
            decision: activeQueue.filter,
            duplicates: "all",
            creator: "",
            duration: "all",
            dateField: "published",
            from: "",
            to: "",
          });
          const data = await fetch(`/api/library/items?${params}`, {
            signal: controller.signal,
            cache: "no-store",
          }).then((r) => readJson<ReviewResults>(r, "Could not load triage queue."));
          if (controller.signal.aborted) return;
          const mapped = data.items.map(fromReviewItem);
          if (page > 1 && mapped.length === 0 && data.total > 0) {
            setPage(Math.max(1, Math.ceil(data.total / 50)));
            return;
          }
          setItems(mapped);
          setTotal(data.total);
          setQueueRevision(data.revision);
          setIndex((cur) => Math.min(cur, Math.max(0, mapped.length - 1)));
        }
      } catch (e) {
        if (!controller.signal.aborted) {
          setError(e instanceof Error ? e.message : "Could not load queue.");
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    loadQueue();
    return () => controller.abort();
  }, [
    playlist,
    snapshot,
    activeQueue.source,
    activeQueue.filter,
    run?.id,
    runChoice,
    page,
    revision,
    refreshTick,
  ]);

  const current = items[index] || null;
  const globalPosition = (page - 1) * pageSize + index + 1;

  // Reset inline player & description disclosure when moving to a new video.
  useEffect(() => {
    setPlaying(false);
    setShowFullDesc(false);
    setConfirmUnprotect(false);
  }, [current?.playlist_item_id]);

  const stepNext = useCallback(() => {
    if (index + 1 < items.length) {
      setIndex((i) => i + 1);
    } else if (page * pageSize < total) {
      setPage((p) => p + 1);
      setIndex(0);
    }
  }, [index, items.length, page, pageSize, total]);

  const stepPrev = useCallback(() => {
    if (index > 0) {
      setIndex((i) => i - 1);
    } else if (page > 1) {
      setPage((p) => p - 1);
      setIndex(pageSize - 1);
    }
  }, [index, page, pageSize]);

  const applyDecision = useCallback(
    async (choice: "keep" | "later" | "remove" | "dismiss" | "unreviewed") => {
      if (!current || busy || queueRevision === undefined) return;
      if (current.decision === "keep" && choice !== "unreviewed") return;
      setBusy(true);
      setError("");
      try {
        let nextRevision = queueRevision;
        if (activeQueue.source === "ai" && run) {
          if (choice === "dismiss") {
            const res = await postAiReview<{ changed: number; revision: number }>({
              action: "dismiss",
              run: run.id,
              ids: [current.playlist_item_id],
              revision: queueRevision,
            });
            nextRevision = res.revision;
          } else if (choice === "unreviewed") {
            const res = await postReview({
              playlist,
              snapshot,
              revision: queueRevision,
              ids: [current.playlist_item_id],
              decision: "unreviewed",
            });
            nextRevision = res.revision;
          } else {
            const res = await postAiReview<{ changed: number; revision: number }>({
              action: "decide",
              run: run.id,
              ids: [current.playlist_item_id],
              decision: choice,
              revision: queueRevision,
            });
            nextRevision = res.revision;
          }
        } else if (choice !== "dismiss") {
          const res = await postReview({
            playlist,
            snapshot,
            revision: queueRevision,
            ids: [current.playlist_item_id],
            decision: choice,
          });
          nextRevision = res.revision;
        }

        setQueueRevision(nextRevision);
        if (choice !== "unreviewed") {
          setSprint((s) => ({
            ...s,
            [choice === "dismiss" ? "dismissed" : choice]:
              s[choice === "dismiss" ? "dismissed" : choice] + 1,
          }));
          setUndoRecord({
            source: activeQueue.source,
            runId: run?.id,
            itemId: current.playlist_item_id,
            title: current.title,
            savedDecision: choice === "dismiss" ? "dismissed" : choice,
            previousDecision: current.decision,
            revisionAfter: nextRevision,
          });
        } else {
          setUndoRecord(null);
        }
        setConfirmUnprotect(false);
        // If staying in same decision filter (e.g. clicking Later while in Later queue), advance manually.
        if (
          activeQueue.source === "manual" &&
          activeQueue.filter === choice
        ) {
          stepNext();
        }
        await onDecisionsChanged();
        setRefreshTick((t) => t + 1);
      } catch (e) {
        setError(e instanceof Error ? e.message : "Could not save decision.");
        setRefreshTick((t) => t + 1);
      } finally {
        setBusy(false);
      }
    },
    [
      current,
      busy,
      queueRevision,
      activeQueue.source,
      activeQueue.filter,
      run,
      playlist,
      snapshot,
      onDecisionsChanged,
      stepNext,
    ],
  );

  const performUndo = useCallback(async () => {
    if (!undoRecord || busy) return;
    setBusy(true);
    setError("");
    try {
      let nextRevision = undoRecord.revisionAfter;
      if (undoRecord.source === "ai" && undoRecord.runId) {
        const res = await postAiReview<{ changed: number; revision: number }>({
          action: "undo",
          run: undoRecord.runId,
          ids: [undoRecord.itemId],
          revision: undoRecord.revisionAfter,
        });
        nextRevision = res.revision;
      } else {
        const res = await postReview({
          playlist,
          snapshot,
          revision: undoRecord.revisionAfter,
          ids: [undoRecord.itemId],
          decision: undoRecord.previousDecision,
        });
        nextRevision = res.revision;
      }
      setQueueRevision(nextRevision);
      setSprint((s) => {
        const key = undoRecord.savedDecision;
        return { ...s, [key]: Math.max(0, s[key] - 1) };
      });
      setUndoRecord(null);
      await onDecisionsChanged();
      setRefreshTick((t) => t + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not undo last decision.");
      setUndoRecord(null);
    } finally {
      setBusy(false);
    }
  }, [undoRecord, busy, playlist, snapshot, onDecisionsChanged]);

  // Keyboard shortcuts for effortless rapid triage.
  useEffect(() => {
    if (previewModalOpen || sprintComplete) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(
          target.tagName,
        ) ||
          target.isContentEditable)
      ) {
        // Still allow single-letter triage keys unless typing inside an input/textarea/select
        if (
          ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) ||
          target.isContentEditable
        )
          return;
        if (e.key === " ") return;
      }
      const key = e.key.toLowerCase();
      if (key === "z" && undoRecord) {
        e.preventDefault();
        performUndo();
        return;
      }
      if (!current || busy) return;
      if (key === "k" && current.decision !== "keep") {
        e.preventDefault();
        applyDecision("keep");
      } else if (key === "l" && current.decision !== "keep") {
        e.preventDefault();
        applyDecision("later");
      } else if (key === "r" && current.decision !== "keep") {
        e.preventDefault();
        applyDecision("remove");
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepNext();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepPrev();
      } else if (e.key === " " && current.video_id) {
        e.preventDefault();
        setPlaying((p) => !p);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    previewModalOpen,
    sprintComplete,
    current,
    busy,
    undoRecord,
    applyDecision,
    performUndo,
    stepNext,
    stepPrev,
  ]);

  const durationLabel = formatDuration(current?.duration_seconds);
  const aiPick = current?.assessment?.suggestedDecision;

  return (
    <div className="space-y-4">
      {/* Queue selector pills */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Triage queues"
        >
          {queues.map((q) => {
            const active = q.id === activeQueue.id;
            return (
              <button
                key={q.id}
                type="button"
                aria-pressed={active}
                onClick={() => {
                  setUserPickedQueue(true);
                  setQueueId(q.id);
                  setPage(1);
                  setIndex(0);
                  setUndoRecord(null);
                }}
                className={`border-2 border-black px-3 py-1.5 text-xs sm:text-sm font-bold flex items-center gap-2 ${
                  active
                    ? "bg-black text-white shadow-neo-sm"
                    : "bg-white text-black hover:bg-lime-100"
                }`}
              >
                <span>{q.label}</span>
                <span
                  className={`px-1.5 py-0.5 text-xs tabular-nums ${
                    active
                      ? "bg-lime-400 text-black"
                      : "bg-gray-100 text-gray-800"
                  }`}
                >
                  {q.count}
                </span>
              </button>
            );
          })}
        </div>

        {activeQueue.id === "ai:keep" && activeQueue.count > 4 && (
          <button
            type="button"
            className="text-xs font-bold underline hover:text-lime-700"
            onClick={() => onSwitchToGrid({ source: "ai", aiFilter: "keep" })}
          >
            Batch-approve in Visual Grid →
          </button>
        )}
      </div>

      {/* 10-decision visual sprint bar */}
      <div className="border-2 border-black bg-gray-50 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-xs font-bold uppercase tracking-wide shrink-0">
            Sprint {Math.min(sprintTotal, SPRINT_GOAL)}/{SPRINT_GOAL}
          </span>
          <div
            className="flex gap-1"
            role="progressbar"
            aria-label="Focus sprint progress"
            aria-valuemin={0}
            aria-valuemax={SPRINT_GOAL}
            aria-valuenow={Math.min(sprintTotal, SPRINT_GOAL)}
          >
            {Array.from({ length: SPRINT_GOAL }, (_, i) => (
              <span
                key={i}
                className={`h-2.5 w-4 sm:w-5 border border-black transition-colors ${
                  i < sprintTotal ? "bg-lime-400" : "bg-white"
                }`}
              />
            ))}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-gray-600">
          {total > 0 && !sprintComplete && (
            <span className="font-bold text-black tabular-nums">
              Card {Math.min(globalPosition, total)} of {total}
            </span>
          )}
          <span className="hidden lg:inline font-mono text-[11px] text-gray-500">
            [K] Keep · [L] Later · [R] Remove · [Space] Play · [←/→] Skip · [Z]
            Undo
          </span>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="border-2 border-red-700 bg-red-50 p-3 text-sm text-red-900"
        >
          {error}
        </div>
      )}

      {/* Undo toast */}
      {undoRecord && (
        <div
          role="status"
          className="border-2 border-black bg-lime-100 px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm"
        >
          <span className="truncate">
            {undoRecord.savedDecision === "dismissed" ? (
              <>
                Dismissed suggestion for <strong>{undoRecord.title}</strong>
              </>
            ) : (
              <>
                Marked{" "}
                <strong>{decisionLabels[undoRecord.savedDecision]}</strong>:{" "}
                {undoRecord.title}
              </>
            )}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={performUndo}
            className="border-2 border-black bg-white hover:bg-black hover:text-white px-2.5 py-1 text-xs font-bold shrink-0"
          >
            Undo (Z)
          </button>
        </div>
      )}

      {/* Sprint checkpoint celebration */}
      {sprintComplete ? (
        <div className="border-3 border-black bg-lime-50 p-6 sm:p-8 shadow-neo space-y-5 text-center">
          <div className="inline-block border-2 border-black bg-lime-400 px-3 py-1 text-xs font-bold uppercase tracking-wider">
            Sprint Complete
          </div>
          <div>
            <h3 className="font-display font-bold text-2xl sm:text-3xl uppercase">
              {SPRINT_GOAL} decisions done — great pace.
            </h3>
            <p className="text-sm text-gray-700 mt-2">
              Everything is saved to your library (YouTube untouched). Good
              place to pause or roll into the next 10.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3 text-xs font-bold">
            <span className="px-3 py-1.5 border-2 border-black bg-lime-200">
              {sprint.keep} Keep
            </span>
            <span className="px-3 py-1.5 border-2 border-black bg-sky-100">
              {sprint.later} Later
            </span>
            <span className="px-3 py-1.5 border-2 border-black bg-rose-100">
              {sprint.remove} Removal
            </span>
            {sprint.dismissed > 0 && (
              <span className="px-3 py-1.5 border-2 border-black bg-white">
                {sprint.dismissed} Dismissed
              </span>
            )}
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              className={`${buttonBase} bg-lime-400 shadow-neo-sm px-5 py-2.5`}
              onClick={() =>
                setSprint({ keep: 0, later: 0, remove: 0, dismissed: 0 })
              }
            >
              Review next {SPRINT_GOAL}
            </button>
            <button
              type="button"
              className={`${buttonBase} px-5 py-2.5`}
              onClick={() => onSwitchToGrid()}
            >
              Open Visual Grid
            </button>
          </div>
        </div>
      ) : loading && !current ? (
        <div className="border-3 border-black bg-white p-8 text-center">
          <p role="status" className="font-bold text-sm text-gray-600">
            Loading visual triage deck…
          </p>
        </div>
      ) : !current ? (
        <div className="border-3 border-black bg-white p-6 sm:p-8 text-center space-y-4">
          <h3 className="font-display font-bold text-xl uppercase">
            {activeQueue.label} queue is clear
          </h3>
          <p className="text-sm text-gray-600 max-w-md mx-auto">
            {activeQueue.source === "ai" && run?.pending
              ? "AI analysis is still processing remaining entries. Check back in a few seconds."
              : "Pick another queue above, switch to the Visual Grid to scan the whole playlist, or run an AI review."}
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {queues
              .filter((q) => q.id !== activeQueue.id && q.count > 0)
              .slice(0, 2)
              .map((q) => (
                <button
                  key={q.id}
                  type="button"
                  className={`${buttonBase} bg-lime-300`}
                  onClick={() => {
                    setUserPickedQueue(true);
                    setQueueId(q.id);
                    setPage(1);
                    setIndex(0);
                  }}
                >
                  Open {q.label} ({q.count})
                </button>
              ))}
            <button
              type="button"
              className={buttonBase}
              onClick={() => onSwitchToGrid()}
            >
              Browse Visual Grid
            </button>
            {!run && (
              <button
                type="button"
                className={buttonBase}
                onClick={onOpenAiSetup}
              >
                Set up AI review
              </button>
            )}
          </div>
        </div>
      ) : (
        /* Hero Visual Triage Card */
        <article
          className="border-3 border-black bg-white shadow-neo overflow-hidden"
          aria-label={`Triage card for entry ${current.position + 1}`}
        >
          <div className="grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            {/* Media stage */}
            <div className="bg-neutral-950 flex flex-col">
              <div className="aspect-video w-full relative overflow-hidden bg-neutral-900">
                {playing && current.video_id ? (
                  <iframe
                    key={current.video_id}
                    src={youtubeEmbedUrl(current.video_id, true)}
                    title={current.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : (
                  <>
                    {current.thumbnail ? (
                      <img
                        src={current.thumbnail}
                        alt=""
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-neutral-400 p-6 text-center bg-gradient-to-br from-neutral-900 to-neutral-800">
                        <span className="font-display font-bold text-lg text-white">
                          No thumbnail available
                        </span>
                        <span className="text-xs mt-1">
                          {current.availability !== "available"
                            ? "Video metadata was unavailable during import."
                            : "Preview video or inspect title/metadata."}
                        </span>
                      </div>
                    )}

                    {/* Top-left overlays */}
                    <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                      <span className="px-2 py-0.5 bg-black/90 text-white font-mono text-xs font-bold border border-white/20">
                        #{current.position + 1}
                      </span>
                      {current.availability !== "available" && (
                        <span className="px-2 py-0.5 bg-amber-300 text-black text-xs font-bold border border-black">
                          Unavailable
                        </span>
                      )}
                      {(current.duplicate_count || 0) > 1 && (
                        <span className="px-2 py-0.5 bg-white text-black text-xs font-bold border border-black">
                          {current.duplicate_count}× in playlist
                        </span>
                      )}
                    </div>

                    {/* Bottom-right duration badge */}
                    {durationLabel && (
                      <span className="absolute bottom-3 right-3 px-2 py-0.5 bg-black/90 text-white font-mono text-xs font-bold">
                        {durationLabel}
                      </span>
                    )}

                    {/* Inline play button */}
                    {current.video_id && (
                      <button
                        type="button"
                        onClick={() => setPlaying(true)}
                        aria-label={`Play preview of ${current.title}`}
                        className="absolute inset-0 flex items-center justify-center bg-black/25 hover:bg-black/40 transition-colors group"
                      >
                        <span className="inline-flex items-center gap-2 bg-lime-400 group-hover:bg-lime-300 text-black font-display font-bold text-sm uppercase px-4 py-2.5 border-2 border-black shadow-neo-sm">
                          <svg
                            viewBox="0 0 24 24"
                            fill="currentColor"
                            className="w-4 h-4"
                            aria-hidden="true"
                          >
                            <path d="M8 5v14l11-7z" />
                          </svg>
                          Play preview
                        </span>
                      </button>
                    )}
                  </>
                )}
              </div>

              {/* Compact meta strip below video */}
              <div className="px-4 py-2.5 bg-neutral-900 text-neutral-300 text-xs flex flex-wrap items-center justify-between gap-2 border-t border-neutral-800">
                <span>
                  Published{" "}
                  <strong className="text-white">
                    {formatDate(current.published_at)}
                  </strong>{" "}
                  · Added {formatDate(current.added_at)}
                </span>
                <div className="flex items-center gap-3">
                  {playing && (
                    <button
                      type="button"
                      className="underline text-lime-300 font-bold"
                      onClick={() => setPlaying(false)}
                    >
                      Show thumbnail
                    </button>
                  )}
                  {current.video_id && (
                    <a
                      href={youtubeWatchUrl(current.video_id)}
                      target="_blank"
                      rel="noreferrer"
                      className="underline hover:text-lime-300 font-bold"
                    >
                      YouTube ↗
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Right column: title, AI verdict & context */}
            <div className="p-5 flex flex-col justify-between gap-4 border-t-2 lg:border-t-0 lg:border-l-2 border-black">
              <div className="space-y-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-2">
                    <span
                      className={`text-xs font-bold px-2 py-0.5 ${decisionStyles[current.decision].badge}`}
                    >
                      Saved: {decisionStyles[current.decision].label}
                    </span>
                    {durationLabel && (
                      <span className="text-xs font-mono text-gray-600">
                        {durationLabel}
                      </span>
                    )}
                  </div>
                  <h3 className="font-display font-bold text-xl sm:text-2xl leading-snug break-words">
                    {current.video_id ? (
                      <a
                        href={youtubeWatchUrl(current.video_id)}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:underline"
                      >
                        {current.title}
                      </a>
                    ) : (
                      current.title
                    )}
                  </h3>
                  <p className="text-sm font-medium text-gray-600 mt-1">
                    {current.uploader || "Creator unknown"}
                  </p>
                </div>

                {/* AI Take box */}
                {current.assessment && (
                  <div className="border-2 border-violet-700 bg-violet-50 p-3.5 space-y-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span
                        className={`font-bold px-2 py-0.5 border border-black/20 ${
                          current.assessment.flag === "relevant"
                            ? "bg-lime-200 text-lime-950"
                            : "bg-amber-200 text-amber-950"
                        }`}
                      >
                        {aiFlags[current.assessment.flag]}
                      </span>
                      <span className="px-2 py-0.5 bg-white border border-violet-300 font-bold">
                        AI pick:{" "}
                        {decisionLabels[current.assessment.suggestedDecision]}
                      </span>
                      <span className="px-2 py-0.5 bg-white/80 text-gray-700">
                        {current.assessment.confidence} confidence
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-gray-900">
                      {current.assessment.explanation}
                    </p>
                    <details className="text-xs text-gray-700 pt-1">
                      <summary className="cursor-pointer font-bold">
                        Evidence &amp; notes ({current.assessment.evidence.length}
                        )
                      </summary>
                      <div className="mt-2 space-y-2">
                        {current.assessment.evidence.map((ev, i) => (
                          <blockquote
                            key={i}
                            className="border-l-2 border-violet-500 pl-2.5 break-words"
                          >
                            <span className="font-bold capitalize">
                              {ev.field}:
                            </span>{" "}
                            “{ev.quote}”
                          </blockquote>
                        ))}
                        {current.assessment.referenceIds.map((refId) => {
                          const ref = current.references?.find(
                            (r) => r.id === refId,
                          );
                          return ref ? (
                            <p key={refId}>
                              <a
                                href={ref.url}
                                target="_blank"
                                rel="noreferrer"
                                className="underline font-bold"
                              >
                                {ref.title}
                              </a>{" "}
                              (checked {ref.checkedAt}) — {ref.summary}
                            </p>
                          ) : null;
                        })}
                        <p className="text-gray-500">
                          Based on metadata only; video was not watched. Age
                          alone does not prove obsolescence.
                        </p>
                      </div>
                    </details>
                  </div>
                )}

                {/* Video description snippet */}
                {current.description && (
                  <div className="space-y-1">
                    <p
                      className={`text-xs text-gray-700 leading-relaxed break-words whitespace-pre-line ${
                        showFullDesc ? "max-h-40 overflow-y-auto" : "line-clamp-3"
                      }`}
                    >
                      {current.description}
                    </p>
                    {current.description.length > 160 && (
                      <button
                        type="button"
                        className="text-xs font-bold underline text-gray-600"
                        onClick={() => setShowFullDesc((v) => !v)}
                      >
                        {showFullDesc ? "Show less" : "Read more"}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Tactile bottom action dock */}
          <div className="border-t-2 border-black bg-gray-50 p-4 space-y-3">
            {current.decision === "keep" ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                {confirmUnprotect ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 w-full">
                    <span className="text-sm font-bold text-amber-950">
                      Clear Keep / protect so this entry can be changed?
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        className={`${buttonBase} bg-amber-100`}
                        onClick={() => applyDecision("unreviewed")}
                      >
                        Confirm unprotect
                      </button>
                      <button
                        type="button"
                        className={buttonBase}
                        onClick={() => setConfirmUnprotect(false)}
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <p className="text-sm font-bold text-lime-950">
                      Protected (Keep / protect). Clear protection explicitly to
                      change.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        className={buttonBase}
                        disabled={busy}
                        onClick={() => setConfirmUnprotect(true)}
                      >
                        Unprotect entry
                      </button>
                      <button
                        type="button"
                        className={buttonBase}
                        disabled={busy || (index === 0 && page === 1)}
                        onClick={stepPrev}
                      >
                        ← Prev
                      </button>
                      <button
                        type="button"
                        className={`${buttonBase} bg-lime-300`}
                        disabled={busy || globalPosition >= total}
                        onClick={stepNext}
                      >
                        Next →
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => applyDecision("keep")}
                    className={`${buttonBase} ${decisionStyles.keep.button} py-3 text-base shadow-neo-sm justify-between px-4`}
                  >
                    <span className="flex items-center gap-2">
                      <span>Keep / protect</span>
                      {aiPick === "keep" && (
                        <span className="text-[10px] uppercase px-1.5 py-0.5 bg-black text-lime-300">
                          AI pick
                        </span>
                      )}
                    </span>
                    <kbd className="hidden sm:inline text-xs font-mono px-1.5 py-0.5 bg-white/80 border border-black">
                      K
                    </kbd>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => applyDecision("later")}
                    className={`${buttonBase} ${decisionStyles.later.button} py-3 text-base shadow-neo-sm justify-between px-4`}
                  >
                    <span className="flex items-center gap-2">
                      <span>Review later</span>
                      {aiPick === "later" && (
                        <span className="text-[10px] uppercase px-1.5 py-0.5 bg-black text-sky-200">
                          AI pick
                        </span>
                      )}
                    </span>
                    <kbd className="hidden sm:inline text-xs font-mono px-1.5 py-0.5 bg-white/80 border border-black">
                      L
                    </kbd>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => applyDecision("remove")}
                    className={`${buttonBase} ${decisionStyles.remove.button} py-3 text-base shadow-neo-sm justify-between px-4`}
                  >
                    <span className="flex items-center gap-2">
                      <span>Removal candidate</span>
                      {aiPick === "remove" && (
                        <span className="text-[10px] uppercase px-1.5 py-0.5 bg-black text-rose-200">
                          AI pick
                        </span>
                      )}
                    </span>
                    <kbd className="hidden sm:inline text-xs font-mono px-1.5 py-0.5 bg-white/80 border border-black">
                      R
                    </kbd>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <span className="text-gray-600">
                    Saves to your library only — YouTube is not modified.
                  </span>
                  <div className="flex flex-wrap items-center gap-3">
                    {activeQueue.source === "ai" && (
                      <button
                        type="button"
                        disabled={busy}
                        className="font-bold underline text-gray-700 hover:text-black"
                        onClick={() => applyDecision("dismiss")}
                      >
                        Dismiss AI suggestion
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy || (index === 0 && page === 1)}
                      className="font-bold underline disabled:opacity-40"
                      onClick={stepPrev}
                    >
                      ← Previous
                    </button>
                    <button
                      type="button"
                      disabled={busy || globalPosition >= total}
                      className="font-bold underline disabled:opacity-40"
                      onClick={stepNext}
                    >
                      Skip for now →
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </article>
      )}
    </div>
  );
}

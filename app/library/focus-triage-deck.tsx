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
  buttonPrimary,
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
  onSwitchToGrid: (target?: {
    source?: "library" | "ai";
    aiFilter?: string;
  }) => void;
  onOpenAiSetup: () => void;
}) {
  const run = aiState?.run ?? null;
  const hasUsableAi =
    !!run &&
    !differentCriteria &&
    (run.queues.attention > 0 || run.queues.keep > 0);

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
    } else if (!queues.some((q) => q.id === queueId)) {
      setQueueId("manual:unreviewed");
    }
  }, [hasUsableAi, run?.queues.attention, userPickedQueue, queueId, queues.length]);

  const activeQueue = queues.find((q) => q.id === queueId) || queues[0];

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
  const [sprint, setSprint] = useState({
    keep: 0,
    later: 0,
    remove: 0,
    dismissed: 0,
  });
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
          }).then((r) =>
            readJson<AiReviewState>(r, "Could not load triage queue."),
          );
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
          }).then((r) =>
            readJson<ReviewResults>(r, "Could not load triage queue."),
          );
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
            const res = await postAiReview<{
              changed: number;
              revision: number;
            }>({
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
            const res = await postAiReview<{
              changed: number;
              revision: number;
            }>({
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
        if (activeQueue.source === "manual" && activeQueue.filter === choice) {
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
      setError(
        e instanceof Error ? e.message : "Could not undo last decision.",
      );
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
                className={`min-h-[44px] sm:min-h-[34px] rounded-lg border px-3 py-1.5 text-xs sm:text-sm font-medium flex items-center gap-2 transition-colors duration-150 ${
                  active
                    ? "border-[#3A404D] bg-[#232730] text-[#F5F7FA]"
                    : "border-[#22262E] bg-[#16181D] text-[#9AA3B2] hover:text-[#F5F7FA] hover:border-[#2A2E37]"
                }`}
              >
                {active && (
                  <span
                    className="w-1.5 h-1.5 rounded-full bg-[#FF4F1F] shrink-0"
                    aria-hidden="true"
                  />
                )}
                <span>{q.label}</span>
                <span
                  className={`px-1.5 py-0.5 rounded font-mono text-xs tabular-nums ${
                    active
                      ? "bg-[#111214] text-[#F5F7FA]"
                      : "bg-[#191B1F] text-[#9AA3B2]"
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
            className="text-xs font-medium text-[#9AA3B2] hover:text-[#F5F7FA] underline underline-offset-4 transition-colors duration-150"
            onClick={() => onSwitchToGrid({ source: "ai", aiFilter: "keep" })}
          >
            Batch-approve in Visual Grid →
          </button>
        )}
      </div>

      {/* 10-decision visual sprint bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 py-1">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="flex gap-1.5"
            role="progressbar"
            aria-label="Focus sprint progress"
            aria-valuemin={0}
            aria-valuemax={SPRINT_GOAL}
            aria-valuenow={Math.min(sprintTotal, SPRINT_GOAL)}
          >
            {Array.from({ length: SPRINT_GOAL }, (_, i) => (
              <span
                key={i}
                className={`h-1.5 w-4 sm:w-5 rounded-full transition-colors duration-150 ${
                  i < sprintTotal ? "bg-[#FF4F1F]" : "bg-[#2A2E37]"
                }`}
              />
            ))}
          </div>
          <span className="font-mono text-xs text-[#9AA3B2] tabular-nums shrink-0">
            Sprint {Math.min(sprintTotal, SPRINT_GOAL)} / {SPRINT_GOAL}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs text-[#9AA3B2]">
          {total > 0 && !sprintComplete && (
            <span className="font-mono font-medium text-[#F5F7FA] tabular-nums">
              Card {Math.min(globalPosition, total)} of {total}
            </span>
          )}
          <span className="hidden lg:inline-flex items-center gap-2 font-mono text-[11px] text-[#9AA3B2]">
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-[#1D2027] border border-[#2A2E37] text-[#F5F7FA]">
                K
              </kbd>{" "}
              Keep
            </span>
            <span>·</span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-[#1D2027] border border-[#2A2E37] text-[#F5F7FA]">
                L
              </kbd>{" "}
              Later
            </span>
            <span>·</span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-[#1D2027] border border-[#2A2E37] text-[#F5F7FA]">
                R
              </kbd>{" "}
              Remove
            </span>
            <span>·</span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-[#1D2027] border border-[#2A2E37] text-[#F5F7FA]">
                Space
              </kbd>{" "}
              Play
            </span>
            <span>·</span>
            <span>
              <kbd className="px-1.5 py-0.5 rounded bg-[#1D2027] border border-[#2A2E37] text-[#F5F7FA]">
                Z
              </kbd>{" "}
              Undo
            </span>
          </span>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-[#F43F5E]/45 bg-[#2E131A] p-3.5 text-sm text-[#FDA4AF]"
        >
          {error}
        </div>
      )}

      {/* Undo toast */}
      {undoRecord && (
        <div
          role="status"
          className="rounded-xl border border-[#22C55E]/40 bg-[#0F291E] px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm text-[#F5F7FA]"
        >
          <span className="truncate">
            {undoRecord.savedDecision === "dismissed" ? (
              <>
                Dismissed suggestion for <strong>{undoRecord.title}</strong>
              </>
            ) : (
              <>
                Marked{" "}
                <strong className="text-[#4ADE80]">
                  {decisionLabels[undoRecord.savedDecision]}
                </strong>
                : {undoRecord.title}
              </>
            )}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={performUndo}
            className={`${buttonBase} text-xs px-3 py-1 shrink-0`}
          >
            Undo (Z)
          </button>
        </div>
      )}

      {/* Sprint checkpoint celebration */}
      {sprintComplete ? (
        <div className="rounded-xl border border-[#2A2E37] bg-[#191B1F] p-6 sm:p-8 space-y-5 text-center">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FF4F1F]/40 bg-[#2B1611] px-3 py-1 font-mono text-xs font-medium uppercase tracking-wider text-[#FF7A56]">
            Sprint Complete
          </div>
          <div>
            <h3 className="font-display font-bold text-2xl sm:text-3xl tracking-[-0.02em] text-[#F5F7FA]">
              {SPRINT_GOAL} decisions done — great pace.
            </h3>
            <p className="text-sm text-[#9AA3B2] mt-2 max-w-lg mx-auto">
              Everything is saved to your library (YouTube untouched). Good
              place to pause or roll into the next 10.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-2.5 text-xs font-mono font-medium">
            <span className="px-3 py-1.5 rounded-lg bg-[#0F291E] text-[#4ADE80] border border-[#22C55E]/40">
              {sprint.keep} Keep
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-[#0E2433] text-[#7DD3FC] border border-[#38BDF8]/40">
              {sprint.later} Later
            </span>
            <span className="px-3 py-1.5 rounded-lg bg-[#2E131A] text-[#FDA4AF] border border-[#F43F5E]/40">
              {sprint.remove} Removal
            </span>
            {sprint.dismissed > 0 && (
              <span className="px-3 py-1.5 rounded-lg bg-[#1D2027] text-[#9AA3B2] border border-[#2A2E37]">
                {sprint.dismissed} Dismissed
              </span>
            )}
          </div>
          <div className="flex flex-wrap justify-center gap-3 pt-2">
            <button
              type="button"
              className={`${buttonPrimary} px-5 py-2.5`}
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
        <div className="rounded-xl border border-[#2A2E37] bg-[#191B1F] p-10 text-center">
          <p role="status" className="text-sm text-[#9AA3B2]">
            Loading visual triage deck…
          </p>
        </div>
      ) : !current ? (
        <div className="rounded-xl border border-[#2A2E37] bg-[#191B1F] p-6 sm:p-8 text-center space-y-4">
          <h3 className="font-display font-bold text-xl tracking-[-0.02em] text-[#F5F7FA]">
            {activeQueue.label} queue is clear
          </h3>
          <p className="text-sm text-[#9AA3B2] max-w-md mx-auto">
            {activeQueue.source === "ai" && run?.pending
              ? "AI analysis is still processing remaining entries. Check back in a few seconds."
              : "Pick another queue above, switch to the Visual Grid to scan the whole playlist, or run an AI review."}
          </p>
          <div className="flex flex-wrap justify-center gap-2.5">
            {queues
              .filter((q) => q.id !== activeQueue.id && q.count > 0)
              .slice(0, 2)
              .map((q) => (
                <button
                  key={q.id}
                  type="button"
                  className={buttonPrimary}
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
          className="rounded-xl border border-[#2A2E37] bg-[#191B1F] overflow-hidden"
          aria-label={`Triage card for entry ${current.position + 1}`}
        >
          <div className="grid lg:grid-cols-[minmax(0,1.18fr)_minmax(0,1fr)]">
            {/* Media stage */}
            <div className="bg-[#0B0C0E] flex flex-col p-4 sm:p-5 gap-3">
              <div className="aspect-video w-full relative overflow-hidden rounded-lg bg-[#111214] border border-[#22262E]">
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
                      <div className="w-full h-full flex flex-col items-center justify-center text-[#9AA3B2] p-6 text-center bg-[#16181D]">
                        <span className="font-display font-semibold text-base text-[#F5F7FA]">
                          No thumbnail available
                        </span>
                        <span className="text-xs mt-1 text-[#9AA3B2]">
                          {current.availability !== "available"
                            ? "Video metadata was unavailable during import."
                            : "Preview video or inspect title/metadata."}
                        </span>
                      </div>
                    )}

                    {/* Top-left overlays */}
                    <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-[#111214]/90 text-[#F5F7FA] font-mono text-xs font-medium border border-[#2A2E37]">
                        #{current.position + 1}
                      </span>
                      {current.availability !== "available" && (
                        <span className="px-2 py-0.5 rounded-md bg-[#2B200E]/95 text-[#FBBF24] text-xs font-medium border border-[#F59E0B]/45">
                          Unavailable
                        </span>
                      )}
                      {(current.duplicate_count || 0) > 1 && (
                        <span className="px-2 py-0.5 rounded-md bg-[#1D2027]/95 text-[#F5F7FA] font-mono text-xs font-medium border border-[#3A404D]">
                          {current.duplicate_count}× in playlist
                        </span>
                      )}
                    </div>

                    {/* Bottom-right duration badge */}
                    {durationLabel && (
                      <span className="absolute bottom-3 right-3 px-2 py-0.5 rounded-md bg-[#111214]/90 text-[#F5F7FA] font-mono text-xs font-medium border border-[#2A2E37]">
                        {durationLabel}
                      </span>
                    )}

                    {/* Inline play button */}
                    {current.video_id && (
                      <button
                        type="button"
                        onClick={() => setPlaying(true)}
                        aria-label={`Play preview of ${current.title}`}
                        className="absolute inset-0 flex items-center justify-center bg-black/25 hover:bg-black/40 transition-colors duration-150 group"
                      >
                        <span className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-[#191B1F]/90 group-hover:bg-[#232730] border border-[#3A404D] group-hover:border-[#FF4F1F] text-[#FF4F1F] transition-colors duration-150">
                          <svg
                            viewBox="0 0 24 24"
                            fill="currentColor"
                            className="w-6 h-6 ml-0.5"
                            aria-hidden="true"
                          >
                            <path d="M8 5v14l11-7z" />
                          </svg>
                        </span>
                      </button>
                    )}
                  </>
                )}
              </div>

              {/* Compact meta strip below video */}
              <div className="text-xs text-[#9AA3B2] flex flex-wrap items-center justify-between gap-2 px-1">
                <span>
                  Published{" "}
                  <strong className="text-[#F5F7FA] font-medium">
                    {formatDate(current.published_at)}
                  </strong>{" "}
                  · Added {formatDate(current.added_at)}
                </span>
                <div className="flex items-center gap-3">
                  {playing && (
                    <button
                      type="button"
                      className="underline underline-offset-4 text-[#FF7A56] hover:text-[#FF4F1F] font-medium"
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
                      className="underline underline-offset-4 text-[#9AA3B2] hover:text-[#F5F7FA] font-medium transition-colors duration-150"
                    >
                      YouTube ↗
                    </a>
                  )}
                </div>
              </div>
            </div>

            {/* Right column: title, AI verdict & context */}
            <div className="p-5 sm:p-6 flex flex-col justify-between gap-4 border-t lg:border-t-0 lg:border-l border-[#22262E]">
              <div className="space-y-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-2.5">
                    <span
                      className={`text-xs font-medium px-2 py-0.5 rounded-md ${decisionStyles[current.decision].badge}`}
                    >
                      Saved: {decisionStyles[current.decision].label}
                    </span>
                    {durationLabel && (
                      <span className="text-xs font-mono text-[#9AA3B2]">
                        {durationLabel}
                      </span>
                    )}
                  </div>
                  <h3 className="font-display font-bold text-xl sm:text-2xl tracking-[-0.02em] leading-snug text-[#F5F7FA] break-words">
                    {current.video_id ? (
                      <a
                        href={youtubeWatchUrl(current.video_id)}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:text-[#FF7A56] transition-colors duration-150"
                      >
                        {current.title}
                      </a>
                    ) : (
                      current.title
                    )}
                  </h3>
                  <p className="text-sm text-[#9AA3B2] mt-1.5">
                    {current.uploader || "Creator unknown"}
                  </p>
                </div>

                {/* AI Take box */}
                {current.assessment && (
                  <div className="rounded-lg border border-[#2A2E37] bg-[#16181D] p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span
                        className={`font-medium px-2 py-0.5 rounded-md border ${
                          current.assessment.flag === "relevant"
                            ? "bg-[#0F291E] text-[#4ADE80] border-[#22C55E]/40"
                            : "bg-[#2B200E] text-[#FBBF24] border-[#F59E0B]/45"
                        }`}
                      >
                        {aiFlags[current.assessment.flag]}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#1D2027] border border-[#2A2E37] text-[#F5F7FA] font-medium">
                        AI pick:{" "}
                        {decisionLabels[current.assessment.suggestedDecision]}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#191B1F] text-[#9AA3B2] font-mono text-[11px]">
                        {current.assessment.confidence} confidence
                      </span>
                    </div>
                    <p className="text-sm leading-relaxed text-[#D4DAE4]">
                      {current.assessment.explanation}
                    </p>
                    <details className="text-xs text-[#9AA3B2] pt-1 border-t border-[#22262E]">
                      <summary className="cursor-pointer font-medium text-[#F5F7FA] pt-2">
                        Evidence &amp; notes (
                        {current.assessment.evidence.length})
                      </summary>
                      <div className="mt-2.5 space-y-2">
                        {current.assessment.evidence.map((ev, i) => (
                          <blockquote
                            key={i}
                            className="border-l border-[#3A404D] pl-3 break-words text-[#D4DAE4]"
                          >
                            <span className="font-semibold capitalize text-[#F5F7FA]">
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
                                className="underline underline-offset-4 font-medium text-[#F5F7FA]"
                              >
                                {ref.title}
                              </a>{" "}
                              (checked {ref.checkedAt}) — {ref.summary}
                            </p>
                          ) : null;
                        })}
                        <p className="text-[#9AA3B2]">
                          Based on metadata only; video was not watched. Age
                          alone does not prove obsolescence.
                        </p>
                      </div>
                    </details>
                  </div>
                )}

                {/* Video description snippet */}
                {current.description && (
                  <div className="space-y-1.5">
                    <p
                      className={`text-xs text-[#9AA3B2] leading-relaxed break-words whitespace-pre-line ${
                        showFullDesc ? "max-h-40 overflow-y-auto" : "line-clamp-3"
                      }`}
                    >
                      {current.description}
                    </p>
                    {current.description.length > 160 && (
                      <button
                        type="button"
                        className="text-xs font-medium underline underline-offset-4 text-[#9AA3B2] hover:text-[#F5F7FA] transition-colors duration-150"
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
          <div className="border-t border-[#22262E] bg-[#16181D] p-4 space-y-3">
            {current.decision === "keep" ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                {confirmUnprotect ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 w-full">
                    <span className="text-sm font-medium text-[#FBBF24]">
                      Clear Keep / protect so this entry can be changed?
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[36px] rounded-lg border border-[#F59E0B]/50 bg-[#2B200E] hover:bg-[#3A2B12] px-3.5 py-2 text-sm font-semibold text-[#FBBF24] transition-colors duration-150"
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
                    <p className="text-sm font-medium text-[#4ADE80]">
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
                        className={buttonPrimary}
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
                    className={`${buttonBase} ${decisionStyles.keep.button} min-h-[48px] py-3 text-sm sm:text-base font-semibold justify-between px-4`}
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-[#4ADE80]">Keep / protect</span>
                      {aiPick === "keep" && (
                        <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#22C55E]/20 text-[#4ADE80] border border-[#22C55E]/40">
                          AI pick
                        </span>
                      )}
                    </span>
                    <kbd className="hidden sm:inline text-xs font-mono px-1.5 py-0.5 rounded bg-[#111214]/70 border border-[#22C55E]/40 text-[#4ADE80]">
                      K
                    </kbd>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => applyDecision("later")}
                    className={`${buttonBase} ${decisionStyles.later.button} min-h-[48px] py-3 text-sm sm:text-base font-semibold justify-between px-4`}
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-[#7DD3FC]">Review later</span>
                      {aiPick === "later" && (
                        <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#38BDF8]/20 text-[#7DD3FC] border border-[#38BDF8]/40">
                          AI pick
                        </span>
                      )}
                    </span>
                    <kbd className="hidden sm:inline text-xs font-mono px-1.5 py-0.5 rounded bg-[#111214]/70 border border-[#38BDF8]/40 text-[#7DD3FC]">
                      L
                    </kbd>
                  </button>

                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => applyDecision("remove")}
                    className={`${buttonBase} ${decisionStyles.remove.button} min-h-[48px] py-3 text-sm sm:text-base font-semibold justify-between px-4`}
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-[#FDA4AF]">Removal candidate</span>
                      {aiPick === "remove" && (
                        <span className="font-mono text-[10px] uppercase px-1.5 py-0.5 rounded bg-[#F43F5E]/20 text-[#FDA4AF] border border-[#F43F5E]/40">
                          AI pick
                        </span>
                      )}
                    </span>
                    <kbd className="hidden sm:inline text-xs font-mono px-1.5 py-0.5 rounded bg-[#111214]/70 border border-[#F43F5E]/40 text-[#FDA4AF]">
                      R
                    </kbd>
                  </button>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                  <span className="text-[#9AA3B2]">
                    Saves to your library only — YouTube is not modified.
                  </span>
                  <div className="flex flex-wrap items-center gap-3">
                    {activeQueue.source === "ai" && (
                      <button
                        type="button"
                        disabled={busy}
                        className="font-medium text-[#9AA3B2] hover:text-[#F5F7FA] underline underline-offset-4 min-h-[44px] sm:min-h-0 inline-flex items-center transition-colors duration-150"
                        onClick={() => applyDecision("dismiss")}
                      >
                        Dismiss AI suggestion
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy || (index === 0 && page === 1)}
                      className="font-medium text-[#9AA3B2] hover:text-[#F5F7FA] disabled:opacity-40 min-h-[44px] sm:min-h-0 inline-flex items-center transition-colors duration-150"
                      onClick={stepPrev}
                    >
                      ← Previous
                    </button>
                    <button
                      type="button"
                      disabled={busy || globalPosition >= total}
                      className="font-medium text-[#F5F7FA] hover:text-[#FF7A56] disabled:opacity-40 min-h-[44px] sm:min-h-0 inline-flex items-center transition-colors duration-150"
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

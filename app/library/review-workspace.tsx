"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  defaultReviewPurpose,
  type AiReviewState,
} from "@/lib/ai-review";
import {
  decisionLabels,
  type Decision,
  type ReviewFilters,
  type ReviewResults,
} from "@/lib/library-review";
import AiBatchGrid from "./ai-batch-grid";
import AiCriteriaDrawer from "./ai-criteria-drawer";
import BrowseWorkspace from "./browse-workspace";
import CopyPlanPanel from "./copy-plan-panel";
import FocusTriageDeck from "./focus-triage-deck";
import {
  decisionStyles,
  postAiReview,
  postReview,
  readJson,
  type TriageItem,
} from "./library-utils";
import VideoPreviewModal from "./video-preview-modal";

type Mode = "triage" | "browse" | "ai-grid" | "copy";

export default function ReviewWorkspace({
  playlist,
  playlistTitle,
  snapshot,
  hasWriteScope = false,
  onLibraryRefresh,
}: {
  playlist: string;
  playlistTitle?: string;
  snapshot: string;
  hasWriteScope?: boolean;
  onLibraryRefresh?: () => Promise<void> | void;
}) {
  const [mode, setMode] = useState<Mode>(() => {
    if (typeof window !== "undefined") {
      const requested = new URLSearchParams(window.location.search).get("tab");
      if (requested === "copy" || requested === "browse") return requested;
    }
    return "triage";
  });
  const [summary, setSummary] = useState<ReviewResults["summary"] | null>(null);
  const [revision, setRevision] = useState<number | undefined>(undefined);
  const [version, setVersion] = useState(0);
  const [browseDecisionFilter, setBrowseDecisionFilter] = useState<
    ReviewFilters["decision"] | undefined
  >(undefined);
  const [aiGridFilter, setAiGridFilter] = useState("keep");
  const [selectedBrowseIds, setSelectedBrowseIds] = useState<string[]>([]);
  const [previewItem, setPreviewItem] = useState<TriageItem | null>(null);
  const [modalBusy, setModalBusy] = useState(false);

  // Shared AI state
  const [aiState, setAiState] = useState<AiReviewState | null>(null);
  const [purpose, setPurpose] = useState(defaultReviewPurpose);
  const [purposeRevision, setPurposeRevision] = useState(0);
  const [purposeDirty, setPurposeDirty] = useState(false);
  const [runChoice, setRunChoice] = useState("");
  const [criteriaOpen, setCriteriaOpen] = useState(false);
  const [autoPaused, setAutoPaused] = useState(false);

  const purposeLoaded = useRef(false);
  const purposeDirtyRef = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const loadSummary = useCallback(
    async (signal?: AbortSignal) => {
      const search = new URLSearchParams({
        playlist,
        snapshot,
        q: "",
        page: "1",
        sort: "position",
        availability: "all",
        decision: "all",
        duplicates: "all",
        creator: "",
        duration: "all",
        dateField: "published",
        from: "",
        to: "",
      });
      const data = await fetch(`/api/library/items?${search}`, {
        signal,
        cache: "no-store",
      }).then((r) => readJson<ReviewResults>(r, "Could not load summary."));
      if (signal?.aborted || !mounted.current) return;
      setSummary(data.summary);
      setRevision(data.revision);
    },
    [playlist, snapshot],
  );

  const loadAi = useCallback(
    async (signal?: AbortSignal) => {
      const params = new URLSearchParams({
        playlist,
        page: "1",
        filter: "attention",
        pageSize: "10",
      });
      if (runChoice) params.set("run", runChoice);
      const data = await fetch(`/api/library/ai-review?${params}`, {
        cache: "no-store",
        signal,
      }).then((r) => readJson<AiReviewState>(r, "Could not load AI review."));
      if (signal?.aborted || !mounted.current) return;
      setAiState(data);
      setRevision(data.revision);
      if (!purposeLoaded.current || !purposeDirtyRef.current) {
        setPurpose(data.criteria.purpose);
        setPurposeRevision(data.criteria.revision);
        purposeLoaded.current = true;
      }
    },
    [playlist, runChoice],
  );

  useEffect(() => {
    const controller = new AbortController();
    loadSummary(controller.signal).catch(() => {});
    loadAi(controller.signal).catch(() => {});
    return () => controller.abort();
  }, [loadSummary, loadAi, version]);

  const run = aiState?.run ?? null;
  const activeRun = !!run && ["queued", "running"].includes(run.state);
  const differentCriteria =
    !!run &&
    (run.criteria_changed ||
      run.legacy_scope ||
      purpose.trim() !== run.purpose);

  // Poll queued/running AI review batches cleanly
  useEffect(() => {
    if (!activeRun || !run || autoPaused) return;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        await postAiReview({ action: "step", run: run.id });
        if (!disposed) await loadAi();
      } catch {
        if (!disposed) setAutoPaused(true);
      }
      if (!disposed) timer = setTimeout(tick, 1500);
    };
    timer = setTimeout(tick, 800);
    return () => {
      disposed = true;
      clearTimeout(timer);
    };
  }, [
    activeRun,
    run?.id,
    run?.state,
    run?.pending,
    run?.calls,
    loadAi,
    autoPaused,
  ]);

  const handleDecisionsChanged = useCallback(async () => {
    setVersion((v) => v + 1);
    await Promise.all([loadSummary().catch(() => {}), loadAi().catch(() => {})]);
    await onLibraryRefresh?.();
  }, [loadSummary, loadAi, onLibraryRefresh]);

  const handleBrowseResults = useCallback((results: ReviewResults) => {
    setSummary(results.summary);
    setRevision(results.revision);
  }, []);

  const handleModalDecide = async (item: TriageItem, decision: Decision) => {
    if (revision === undefined) return;
    setModalBusy(true);
    try {
      if (
        item.aiStatus === "ready" &&
        run &&
        decision !== "unreviewed" &&
        item.decision !== "keep"
      ) {
        await postAiReview({
          action: "decide",
          run: run.id,
          ids: [item.playlist_item_id],
          decision,
          revision,
        });
      } else {
        await postReview({
          playlist,
          snapshot,
          revision,
          ids: [item.playlist_item_id],
          decision,
        });
      }
      setPreviewItem((cur) => (cur ? { ...cur, decision } : null));
      await handleDecisionsChanged();
    } finally {
      setModalBusy(false);
    }
  };

  const total = summary?.total ?? 0;
  const reviewedCount = total - (summary?.unreviewed ?? 0);
  const reviewedPct = total > 0 ? Math.round((reviewedCount / total) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Compact Visual Progress Overview */}
      {summary && (
        <div
          className="rounded-xl border border-suite-hairline bg-suite-surface px-4 py-3 space-y-2.5"
          aria-label="Review progress"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-xs sm:text-sm font-medium text-ink-primary tabular-nums">
                {reviewedCount} / {total} triaged ({reviewedPct}%)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(Object.entries(decisionLabels) as [Decision, string][]).map(
                  ([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        setBrowseDecisionFilter(key);
                        setMode("browse");
                      }}
                      className={`inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 rounded-md px-2.5 sm:px-2 py-1 text-xs font-medium hover:brightness-110 transition-colors duration-150 ${decisionStyles[key].badge}`}
                    >
                      <span>{label}</span>
                      <span className="tabular-nums font-mono font-semibold">
                        {summary[key]}
                      </span>
                    </button>
                  ),
                )}
              </div>
            </div>
            <span className="text-xs text-ink-secondary hidden xl:inline">
              Saved locally · YouTube unchanged
            </span>
          </div>

          {/* Segmented progress bar */}
          <div className="h-1.5 w-full rounded-full bg-suite-subtle flex overflow-hidden">
            {total > 0 &&
              (["keep", "later", "remove"] as const).map((key) => {
                const count = summary[key];
                if (!count) return null;
                return (
                  <div
                    key={key}
                    style={{ width: `${(count / total) * 100}%` }}
                    className={`${decisionStyles[key].bar} h-full border-r border-suite-canvas/60 last:border-r-0 transition-[width] duration-200`}
                    title={`${decisionLabels[key]}: ${count}`}
                  />
                );
              })}
          </div>
        </div>
      )}

      {/* Collapsible AI Status & Criteria Drawer */}
      <AiCriteriaDrawer
        playlist={playlist}
        snapshot={snapshot}
        selectedIds={selectedBrowseIds}
        aiState={aiState}
        purpose={purpose}
        purposeRevision={purposeRevision}
        purposeDirty={purposeDirty}
        runChoice={runChoice}
        open={criteriaOpen}
        onToggleOpen={() => setCriteriaOpen((v) => !v)}
        onPurposeChange={(val, rev) => {
          purposeDirtyRef.current = true;
          setPurposeDirty(true);
          setPurpose(val);
          if (rev !== undefined) setPurposeRevision(rev);
        }}
        onPurposeReset={() => {
          if (!aiState) return;
          purposeDirtyRef.current = false;
          setPurposeDirty(false);
          setPurpose(aiState.criteria.purpose);
          setPurposeRevision(aiState.criteria.revision);
        }}
        onPurposeSaved={(saved) => {
          purposeDirtyRef.current = false;
          setPurposeDirty(false);
          setPurpose(saved.purpose);
          setPurposeRevision(saved.revision);
          loadAi().catch(() => {});
        }}
        onRunStarted={(id) => {
          purposeDirtyRef.current = false;
          setPurposeDirty(false);
          setRunChoice(id);
          setAutoPaused(false);
          setCriteriaOpen(false);
          setMode("triage");
          loadAi().catch(() => {});
        }}
        onRunChoiceChange={(id) => {
          setRunChoice(id);
          setAutoPaused(false);
        }}
        onRefresh={async () => {
          setAutoPaused(false);
          await loadAi();
        }}
      />

      {/* Clean Underline Mode Tabs */}
      <div
        className="flex flex-wrap items-center gap-1 sm:gap-2 border-b border-suite-hairline"
        role="tablist"
        aria-label="Review workspace views"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "triage"}
          onClick={() => setMode("triage")}
          className={`min-h-[44px] sm:min-h-[40px] px-3.5 py-2 text-sm border-b-2 -mb-px transition-colors duration-150 ${
            mode === "triage"
              ? "border-signal text-ink-primary font-semibold"
              : "border-transparent text-ink-secondary hover:text-ink-primary hover:border-suite-strong font-medium"
          }`}
        >
          Focus Triage
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === "browse"}
          onClick={() => setMode("browse")}
          className={`min-h-[44px] sm:min-h-[40px] px-3.5 py-2 text-sm border-b-2 -mb-px transition-colors duration-150 ${
            mode === "browse"
              ? "border-signal text-ink-primary font-semibold"
              : "border-transparent text-ink-secondary hover:text-ink-primary hover:border-suite-strong font-medium"
          }`}
        >
          Visual Browse
        </button>

        {run && (
          <button
            type="button"
            role="tab"
            aria-selected={mode === "ai-grid"}
            onClick={() => setMode("ai-grid")}
            className={`min-h-[44px] sm:min-h-[40px] px-3.5 py-2 text-sm border-b-2 -mb-px flex items-center gap-2 transition-colors duration-150 ${
              mode === "ai-grid"
                ? "border-signal text-ink-primary font-semibold"
                : "border-transparent text-ink-secondary hover:text-ink-primary hover:border-suite-strong font-medium"
            }`}
          >
            <span>AI Batch Grid</span>
            {run.ready > 0 && (
              <span className="px-1.5 py-0.5 rounded-md font-mono text-xs bg-suite-raised text-ink-primary border border-suite-strong tabular-nums">
                {run.ready}
              </span>
            )}
          </button>
        )}

        <button
          type="button"
          role="tab"
          aria-selected={mode === "copy"}
          onClick={() => setMode("copy")}
          className={`min-h-[44px] sm:min-h-[40px] px-3.5 py-2 text-sm border-b-2 -mb-px flex items-center gap-2 sm:ml-auto transition-colors duration-150 ${
            mode === "copy"
              ? "border-signal text-ink-primary font-semibold"
              : "border-transparent text-ink-secondary hover:text-ink-primary hover:border-suite-strong font-medium"
          }`}
        >
          <span>Apply / Copy</span>
          {(summary?.keep ?? 0) > 0 && (
            <span className="px-1.5 py-0.5 rounded-md font-mono text-xs tabular-nums bg-triage-keep-tint text-[#4ADE80] border border-triage-keep/40">
              {summary?.keep}
            </span>
          )}
        </button>
      </div>

      {/* Active Mode Panel */}
      {mode === "triage" && (
        <FocusTriageDeck
          playlist={playlist}
          snapshot={snapshot}
          summary={summary}
          revision={revision}
          aiState={aiState}
          differentCriteria={differentCriteria}
          runChoice={runChoice}
          previewModalOpen={!!previewItem}
          onDecisionsChanged={handleDecisionsChanged}
          onSwitchToGrid={(target) => {
            if (target?.source === "ai" && run) {
              if (target.aiFilter) setAiGridFilter(target.aiFilter);
              setMode("ai-grid");
            } else {
              setMode("browse");
            }
          }}
          onOpenAiSetup={() => setCriteriaOpen(true)}
        />
      )}

      {mode === "browse" && (
        <BrowseWorkspace
          playlist={playlist}
          snapshot={snapshot}
          externalDecisionFilter={browseDecisionFilter}
          version={version}
          onResultsLoaded={handleBrowseResults}
          onSelectionChange={setSelectedBrowseIds}
          onDecisionsChanged={handleDecisionsChanged}
          onPreview={(item) => setPreviewItem(item)}
        />
      )}

      {mode === "ai-grid" && run && (
        <AiBatchGrid
          playlist={playlist}
          runChoice={runChoice}
          initialFilter={aiGridFilter}
          differentCriteria={differentCriteria}
          revision={revision}
          onDecisionsChanged={handleDecisionsChanged}
          onPreview={(item) => setPreviewItem(item)}
        />
      )}

      {mode === "copy" && (
        <CopyPlanPanel
          playlist={playlist}
          playlistTitle={playlistTitle || aiState?.criteria.title || "Playlist"}
          snapshot={snapshot}
          summary={summary}
          selectedIds={selectedBrowseIds}
          initialHasWriteScope={hasWriteScope}
        />
      )}

      {/* Shared Video Preview Modal */}
      <VideoPreviewModal
        item={previewItem}
        busy={modalBusy}
        onClose={() => setPreviewItem(null)}
        onDecide={handleModalDecide}
      />
    </div>
  );
}

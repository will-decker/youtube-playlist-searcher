"use client";

import { useEffect, useRef, useState } from "react";
import {
  defaultFilters,
  decisionLabels,
  sortOptions,
  type Decision,
  type ReviewFilters,
  type ReviewItem,
  type ReviewResults,
} from "@/lib/library-review";
import {
  buttonBase,
  controlBase,
  decisionStyles,
  formatDate,
  formatDuration,
  formatYear,
  fromReviewItem,
  postReview,
  readJson,
  youtubeWatchUrl,
  type TriageItem,
} from "./library-utils";

type UndoEntry = {
  id: string;
  title: string;
  saved: Decision;
  previous: Decision;
  revisionAfter: number;
};

export default function BrowseWorkspace({
  playlist,
  snapshot,
  externalDecisionFilter,
  version,
  onResultsLoaded,
  onSelectionChange,
  onDecisionsChanged,
  onPreview,
}: {
  playlist: string;
  snapshot: string;
  externalDecisionFilter?: ReviewFilters["decision"];
  version: number;
  onResultsLoaded: (results: ReviewResults) => void;
  onSelectionChange: (ids: string[]) => void;
  onDecisionsChanged: () => Promise<void> | void;
  onPreview: (item: TriageItem) => void;
}) {
  const [view, setView] = useState<"grid" | "table">("grid");
  const [filters, setFilters] = useState<ReviewFilters>(defaultFilters);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [results, setResults] = useState<ReviewResults | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [selectionRevision, setSelectionRevision] = useState<number | null>(
    null,
  );
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [undoEntry, setUndoEntry] = useState<UndoEntry | null>(null);
  const [localTick, setLocalTick] = useState(0);
  const pageCheckbox = useRef<HTMLInputElement>(null);
  const clearButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (externalDecisionFilter !== undefined) {
      setFilters((cur) =>
        cur.decision === externalDecisionFilter
          ? cur
          : { ...cur, decision: externalDecisionFilter },
      );
      setPage(1);
      setSelected(new Set());
      setSelectionRevision(null);
    }
  }, [externalDecisionFilter]);

  useEffect(() => {
    onSelectionChange([...selected]);
  }, [selected, onSelectionChange]);

  function buildParams() {
    return new URLSearchParams({
      playlist,
      snapshot,
      q: query,
      page: String(page),
      ...filters,
    });
  }

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const search = new URLSearchParams({
          playlist,
          snapshot,
          q: query,
          page: String(page),
          ...filters,
        });
        const data = await fetch(`/api/library/items?${search}`, {
          signal: controller.signal,
          cache: "no-store",
        }).then((r) =>
          readJson<ReviewResults>(r, "Could not load saved entries."),
        );
        if (!controller.signal.aborted) {
          if (page > Math.max(1, Math.ceil(data.total / 50))) {
            setPage(Math.max(1, Math.ceil(data.total / 50)));
            return;
          }
          setResults(data);
          onResultsLoaded(data);
          setError("");
        }
      } catch (e) {
        if (!controller.signal.aborted) {
          setResults(null);
          setError(
            e instanceof Error
              ? e.message
              : "Could not load the saved entries.",
          );
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    playlist,
    snapshot,
    query,
    page,
    filters,
    version,
    localTick,
    onResultsLoaded,
  ]);

  const items = results?.items || [];
  const pageSelected = items.filter((item) =>
    selected.has(item.playlist_item_id),
  ).length;
  const allPageSelected = items.length > 0 && pageSelected === items.length;
  const staleSelection =
    selected.size > 0 && results?.revision !== selectionRevision;

  useEffect(() => {
    if (pageCheckbox.current) {
      pageCheckbox.current.indeterminate = pageSelected > 0 && !allPageSelected;
    }
  }, [pageSelected, allPageSelected]);

  useEffect(() => {
    if (confirmClear) clearButton.current?.focus();
  }, [confirmClear]);

  function clearSelection() {
    setSelected(new Set());
    setSelectionRevision(null);
    setConfirmClear(false);
  }

  function changeFilter<K extends keyof ReviewFilters>(
    key: K,
    value: ReviewFilters[K],
  ) {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
    setLoading(true);
    if (key !== "sort") {
      if (selected.size) setNotice("Selection cleared because filters changed.");
      clearSelection();
    }
  }

  function toggle(id: string) {
    if (!selected.size && results) setSelectionRevision(results.revision);
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function togglePage() {
    if (!selected.size && results) setSelectionRevision(results.revision);
    setSelected((current) => {
      const next = new Set(current);
      for (const item of items) {
        if (allPageSelected) next.delete(item.playlist_item_id);
        else next.add(item.playlist_item_id);
      }
      return next;
    });
  }

  async function selectAll() {
    setBusy(true);
    setError("");
    try {
      const search = buildParams();
      search.set("selection", "all");
      const data = await fetch(`/api/library/items?${search}`, {
        cache: "no-store",
      }).then((r) =>
        readJson<ReviewResults>(r, "Could not select matching entries."),
      );
      setSelected(new Set(data.selectionIds));
      setSelectionRevision(data.revision);
      setNotice(
        `Selected all ${data.total} matching entries across every page.`,
      );
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not select matching entries.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function saveBulk(targetDecision: Decision) {
    if (!selected.size || !results || staleSelection) return;
    setBusy(true);
    setError("");
    setNotice("");
    setConfirmClear(false);
    setUndoEntry(null);
    try {
      const data = await postReview({
        playlist,
        snapshot,
        revision: selectionRevision,
        ids: [...selected],
        decision: targetDecision,
      });
      setNotice(
        `${data.changed} ${data.changed === 1 ? "entry" : "entries"} updated. ${
          data.protected
            ? `${data.protected} protected ${data.protected === 1 ? "entry stayed" : "entries stayed"} kept. `
            : ""
        }Saved to library.`,
      );
      clearSelection();
      setLocalTick((t) => t + 1);
      await onDecisionsChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save decisions.");
    } finally {
      setBusy(false);
    }
  }

  async function saveQuickOne(item: ReviewItem, targetDecision: Decision) {
    if (!results || busy) return;
    if (item.decision === "keep" && targetDecision !== "unreviewed") return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const data = await postReview({
        playlist,
        snapshot,
        revision: results.revision,
        ids: [item.playlist_item_id],
        decision: targetDecision,
      });
      setUndoEntry({
        id: item.playlist_item_id,
        title: item.title,
        saved: targetDecision,
        previous: item.decision,
        revisionAfter: data.revision,
      });
      clearSelection();
      setLocalTick((t) => t + 1);
      await onDecisionsChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save decision.");
    } finally {
      setBusy(false);
    }
  }

  async function undoQuickOne() {
    if (!undoEntry || busy) return;
    setBusy(true);
    setError("");
    try {
      await postReview({
        playlist,
        snapshot,
        revision: undoEntry.revisionAfter,
        ids: [undoEntry.id],
        decision: undoEntry.previous,
      });
      setUndoEntry(null);
      setLocalTick((t) => t + 1);
      await onDecisionsChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not undo.");
      setUndoEntry(null);
    } finally {
      setBusy(false);
    }
  }

  const disabled = busy || loading;

  return (
    <div className="space-y-4">
      {/* Search, Sort & View toggle bar */}
      <div className="grid sm:grid-cols-[minmax(0,1fr)_210px_auto] gap-3 items-end">
        <label className="block text-xs font-medium text-ink-secondary">
          Search all saved entries
          <input
            type="search"
            maxLength={200}
            value={query}
            disabled={busy}
            onChange={(event) => {
              setQuery(event.target.value);
              setPage(1);
              setLoading(true);
              if (selected.size)
                setNotice("Selection cleared because the search changed.");
              clearSelection();
            }}
            placeholder="Title, description, or creator…"
            className={`${controlBase} mt-1.5`}
          />
        </label>

        <label className="block text-xs font-medium text-ink-secondary">
          Sort
          <select
            className={`${controlBase} mt-1.5`}
            value={filters.sort}
            disabled={busy}
            onChange={(e) =>
              changeFilter("sort", e.target.value as ReviewFilters["sort"])
            }
          >
            {Object.entries(sortOptions).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>

        <div
          className="inline-flex rounded-lg border border-suite-hairline bg-suite-sidebar p-0.5 min-h-[44px] sm:min-h-[38px]"
          role="group"
          aria-label="Layout view"
        >
          <button
            type="button"
            aria-pressed={view === "grid"}
            onClick={() => setView("grid")}
            className={`min-h-[44px] sm:min-h-[34px] px-3.5 text-xs font-medium rounded-md transition-colors duration-150 ${
              view === "grid"
                ? "bg-suite-raised text-ink-primary"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            Cards
          </button>
          <button
            type="button"
            aria-pressed={view === "table"}
            onClick={() => setView("table")}
            className={`min-h-[44px] sm:min-h-[34px] px-3.5 text-xs font-medium rounded-md transition-colors duration-150 ${
              view === "table"
                ? "bg-suite-raised text-ink-primary"
                : "text-ink-secondary hover:text-ink-primary"
            }`}
          >
            Table
          </button>
        </div>
      </div>

      {/* Compact filter strip + collapsible advanced filters */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <select
          aria-label="Filter by review decision"
          value={filters.decision}
          disabled={busy}
          className={`${controlBase} w-auto py-1.5 text-xs min-h-[44px] sm:min-h-[34px]`}
          onChange={(e) =>
            changeFilter("decision", e.target.value as ReviewFilters["decision"])
          }
        >
          <option value="all">All decisions</option>
          {Object.entries(decisionLabels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by availability"
          value={filters.availability}
          disabled={busy}
          className={`${controlBase} w-auto py-1.5 text-xs min-h-[44px] sm:min-h-[34px]`}
          onChange={(e) =>
            changeFilter(
              "availability",
              e.target.value as ReviewFilters["availability"],
            )
          }
        >
          <option value="all">All availability</option>
          <option value="available">Available metadata</option>
          <option value="unavailable">
            Unavailable ({results?.summary.unavailable ?? 0})
          </option>
        </select>

        <select
          aria-label="Filter by repeated videos"
          value={filters.duplicates}
          disabled={busy}
          className={`${controlBase} w-auto py-1.5 text-xs min-h-[44px] sm:min-h-[34px]`}
          onChange={(e) =>
            changeFilter(
              "duplicates",
              e.target.value as ReviewFilters["duplicates"],
            )
          }
        >
          <option value="all">All entries</option>
          <option value="duplicates">
            Duplicates ({results?.summary.duplicates ?? 0})
          </option>
        </select>

        <button
          type="button"
          className="text-xs font-medium text-ink-secondary hover:text-ink-primary underline underline-offset-4 ml-auto min-h-[44px] sm:min-h-0 inline-flex items-center transition-colors duration-150"
          disabled={busy}
          onClick={() => {
            setFilters(defaultFilters);
            setQuery("");
            setPage(1);
            setLoading(true);
            clearSelection();
            setNotice("");
          }}
        >
          Reset filters
        </button>
      </div>

      <details className="rounded-xl border border-suite-subtle bg-suite-sidebar px-4 py-2.5">
        <summary className="cursor-pointer text-xs font-medium text-[#D4DAE4]">
          More filters · creator, duration &amp; date range
        </summary>
        <div className="grid sm:grid-cols-2 xl:grid-cols-5 gap-3 mt-3 pb-1">
          <label className="text-xs font-medium text-ink-secondary">
            Creator contains
            <input
              value={filters.creator}
              disabled={busy}
              maxLength={200}
              className={`${controlBase} mt-1.5 py-1.5 text-xs bg-suite-canvas`}
              onChange={(e) => changeFilter("creator", e.target.value)}
              placeholder="Any creator"
            />
          </label>
          <label className="text-xs font-medium text-ink-secondary">
            Duration
            <select
              value={filters.duration}
              disabled={busy}
              className={`${controlBase} mt-1.5 py-1.5 text-xs bg-suite-canvas`}
              onChange={(e) =>
                changeFilter(
                  "duration",
                  e.target.value as ReviewFilters["duration"],
                )
              }
            >
              <option value="all">Any duration</option>
              <option value="short">Under 4 min</option>
              <option value="medium">4–20 min</option>
              <option value="long">Over 20 min</option>
              <option value="unknown">Unknown</option>
            </select>
          </label>
          <label className="text-xs font-medium text-ink-secondary">
            Date field
            <select
              value={filters.dateField}
              disabled={busy}
              className={`${controlBase} mt-1.5 py-1.5 text-xs bg-suite-canvas`}
              onChange={(e) =>
                changeFilter(
                  "dateField",
                  e.target.value as ReviewFilters["dateField"],
                )
              }
            >
              <option value="published">Published</option>
              <option value="added">Added to playlist</option>
            </select>
          </label>
          <label className="text-xs font-medium text-ink-secondary">
            From (UTC)
            <input
              type="date"
              value={filters.from}
              disabled={busy}
              className={`${controlBase} mt-1.5 py-1.5 text-xs bg-suite-canvas`}
              onChange={(e) => changeFilter("from", e.target.value)}
            />
          </label>
          <label className="text-xs font-medium text-ink-secondary">
            Through (UTC)
            <input
              type="date"
              value={filters.to}
              disabled={busy}
              className={`${controlBase} mt-1.5 py-1.5 text-xs bg-suite-canvas`}
              onChange={(e) => changeFilter("to", e.target.value)}
            />
          </label>
        </div>
      </details>

      {/* Alerts / Undo */}
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-triage-remove/45 bg-triage-remove-tint p-3.5 text-sm text-[#FDA4AF]"
        >
          {error}{" "}
          <button
            type="button"
            className="inline-flex items-center min-h-[44px] sm:min-h-0 underline underline-offset-4 font-semibold text-ink-primary ml-1"
            onClick={() => setLocalTick((t) => t + 1)}
          >
            Refresh
          </button>
        </div>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-xl border border-triage-keep/40 bg-triage-keep-tint p-3.5 text-sm text-[#4ADE80]"
        >
          {notice}
        </p>
      )}
      {undoEntry && (
        <div
          role="status"
          className="rounded-xl border border-triage-keep/40 bg-triage-keep-tint px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm text-ink-primary"
        >
          <span className="truncate">
            Saved{" "}
            <strong className="text-[#4ADE80]">
              {decisionLabels[undoEntry.saved]}
            </strong>
            : {undoEntry.title}
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={undoQuickOne}
            className={`${buttonBase} text-xs px-3 py-1 shrink-0`}
          >
            Undo
          </button>
        </div>
      )}
      {staleSelection && (
        <p
          role="alert"
          className="rounded-xl border border-triage-warn/45 bg-triage-warn-tint p-3.5 text-sm text-[#FBBF24]"
        >
          Decisions changed since you selected entries.{" "}
          <button
            type="button"
            onClick={clearSelection}
            className="inline-flex items-center min-h-[44px] sm:min-h-0 font-semibold underline underline-offset-4 text-ink-primary"
          >
            Clear selection and select again
          </button>
          .
        </p>
      )}

      {/* Sticky Selection & Batch Action Bar */}
      <div
        className="sticky top-0 z-20 rounded-xl border border-suite-hairline bg-suite-sidebar/95 backdrop-blur-sm p-3 space-y-2.5"
        aria-label="Bulk review"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex items-center gap-2 min-h-[44px] sm:min-h-0 font-medium text-ink-primary cursor-pointer">
              <input
                ref={pageCheckbox}
                type="checkbox"
                aria-label="Select this page"
                checked={allPageSelected}
                disabled={disabled || !items.length || staleSelection}
                onChange={togglePage}
                className="h-4 w-4 rounded accent-signal"
              />
              <span className="font-mono text-xs tabular-nums">
                {selected.size > 0
                  ? `${selected.size} selected`
                  : `${results?.total ?? 0} matching`}
              </span>
            </label>
            <button
              type="button"
              className="inline-flex items-center min-h-[44px] sm:min-h-0 text-xs font-medium text-ink-secondary hover:text-ink-primary underline underline-offset-4 disabled:opacity-40 transition-colors duration-150"
              disabled={disabled || !results?.total}
              onClick={selectAll}
            >
              Select all {results?.total || 0}
            </button>
            {selected.size > 0 && (
              <button
                type="button"
                className="inline-flex items-center min-h-[44px] sm:min-h-0 text-xs text-ink-secondary hover:text-ink-primary underline underline-offset-4 disabled:opacity-40 transition-colors duration-150"
                disabled={busy}
                onClick={clearSelection}
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {selected.size > 0 ? (
              <>
                <button
                  type="button"
                  disabled={disabled || staleSelection}
                  onClick={() => saveBulk("keep")}
                  className={`${buttonBase} ${decisionStyles.keep.button} py-1 px-2.5 text-xs`}
                >
                  Keep ({selected.size})
                </button>
                <button
                  type="button"
                  disabled={disabled || staleSelection}
                  onClick={() => saveBulk("later")}
                  className={`${buttonBase} ${decisionStyles.later.button} py-1 px-2.5 text-xs`}
                >
                  Later
                </button>
                <button
                  type="button"
                  disabled={disabled || staleSelection}
                  onClick={() => saveBulk("remove")}
                  className={`${buttonBase} ${decisionStyles.remove.button} py-1 px-2.5 text-xs`}
                >
                  Remove
                </button>
                <button
                  type="button"
                  disabled={disabled || staleSelection}
                  onClick={() => setConfirmClear(true)}
                  className={`${buttonBase} py-1 px-2.5 text-xs`}
                >
                  Unprotect / Clear
                </button>
              </>
            ) : (
              <span className="font-mono text-xs text-ink-secondary">
                Page {page} of{" "}
                {Math.max(1, Math.ceil((results?.total || 0) / 50))} · click
                card buttons or check multiple to batch
              </span>
            )}
          </div>
        </div>

        {confirmClear && (
          <section
            role="alertdialog"
            aria-label="Clear saved decisions"
            aria-describedby="clear-review-description"
            className="rounded-lg border border-triage-warn/45 bg-triage-warn-tint p-3.5 flex flex-wrap items-center justify-between gap-3"
          >
            <p
              id="clear-review-description"
              className="text-xs sm:text-sm text-ink-primary"
            >
              Clear decisions for <strong>{selected.size}</strong> selected{" "}
              {selected.size === 1 ? "entry" : "entries"}? This removes Keep /
              protect from any protected items selected.
            </p>
            <div className="flex gap-2">
              <button
                ref={clearButton}
                type="button"
                className="inline-flex items-center justify-center min-h-[44px] sm:min-h-[34px] rounded-lg border border-triage-warn/60 bg-[#3A2B12] hover:bg-[#4B3716] px-3 py-1.5 text-xs font-semibold text-[#FBBF24] transition-colors duration-150"
                onClick={() => saveBulk("unreviewed")}
              >
                Confirm clear &amp; unprotect
              </button>
              <button
                type="button"
                className={`${buttonBase} py-1.5 text-xs`}
                onClick={() => setConfirmClear(false)}
              >
                Cancel
              </button>
            </div>
          </section>
        )}
      </div>

      {/* Main Content: Visual Cards OR Compact Table */}
      <div aria-busy={loading}>
        {!loading && results && items.length === 0 ? (
          <div className="rounded-xl border border-suite-hairline bg-suite-surface p-8 text-center text-sm text-ink-secondary">
            No saved entries match these filters.
          </div>
        ) : view === "grid" ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {items.map((item) => {
              const isSelected = selected.has(item.playlist_item_id);
              const duration = formatDuration(item.duration_seconds);
              const year = formatYear(item.published_at);
              return (
                <article
                  key={item.playlist_item_id}
                  className={`rounded-xl border bg-suite-surface flex flex-col overflow-hidden transition-colors duration-150 ${
                    isSelected
                      ? "border-signal ring-1 ring-signal/50"
                      : "border-suite-hairline hover:border-suite-strong"
                  }`}
                >
                  {/* Decision color hairline top indicator */}
                  <div
                    className={`h-0.5 w-full ${decisionStyles[item.decision].stripe}`}
                  />

                  {/* Thumbnail stage */}
                  <div className="relative aspect-video bg-[#0B0C0E] overflow-hidden border-b border-suite-subtle group">
                    {item.thumbnail ? (
                      <img
                        src={item.thumbnail}
                        alt=""
                        loading="lazy"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-xs text-ink-secondary px-4 text-center bg-suite-sidebar">
                        <span>
                          {item.availability !== "available"
                            ? "Video metadata unavailable"
                            : "No thumbnail"}
                        </span>
                      </div>
                    )}

                    {/* Top-left selection checkbox */}
                    <label className="absolute top-2.5 left-2.5 flex items-center gap-1.5 min-h-[44px] sm:min-h-0 rounded-md bg-suite-canvas/90 border border-suite-hairline px-2.5 sm:px-2 py-1 cursor-pointer">
                      <input
                        type="checkbox"
                        aria-label={`Select entry ${item.position + 1}: ${item.title}`}
                        checked={isSelected}
                        disabled={disabled || staleSelection}
                        onChange={() => toggle(item.playlist_item_id)}
                        className="h-4 w-4 rounded accent-signal"
                      />
                      <span className="font-mono text-[11px] font-medium text-ink-primary">
                        #{item.position + 1}
                      </span>
                    </label>

                    {/* Top-right status badges */}
                    <div className="absolute top-2.5 right-2.5 flex flex-col items-end gap-1">
                      {item.availability !== "available" && (
                        <span className="px-1.5 py-0.5 rounded bg-triage-warn-tint/95 text-[#FBBF24] text-[10px] font-medium border border-triage-warn/45">
                          Unavailable
                        </span>
                      )}
                      {item.duplicate_count > 1 && (
                        <span className="px-1.5 py-0.5 rounded bg-suite-elevated/95 text-ink-primary font-mono text-[10px] font-medium border border-suite-strong">
                          {item.duplicate_count}× dup
                        </span>
                      )}
                    </div>

                    {/* Hover play preview */}
                    {item.video_id && (
                      <button
                        type="button"
                        onClick={() => onPreview(fromReviewItem(item))}
                        aria-label={`Preview ${item.title}`}
                        className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/40 transition-colors duration-150"
                      >
                        <span className="opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity duration-150 rounded-lg bg-suite-surface/95 text-ink-primary border border-suite-strong px-3 py-1.5 text-xs font-semibold">
                          ▶ Preview
                        </span>
                      </button>
                    )}

                    {duration && (
                      <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-suite-canvas/90 text-ink-primary font-mono text-[11px] font-medium border border-suite-hairline">
                        {duration}
                      </span>
                    )}
                  </div>

                  {/* Card details */}
                  <div className="p-3.5 flex flex-col gap-2.5 grow">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="font-semibold text-sm text-ink-primary leading-snug line-clamp-2 break-words">
                        {item.video_id ? (
                          <a
                            href={youtubeWatchUrl(item.video_id)}
                            target="_blank"
                            rel="noreferrer"
                            className="hover:text-[#FF7A56] transition-colors duration-150"
                          >
                            {item.title}
                          </a>
                        ) : (
                          item.title
                        )}
                      </h4>
                    </div>

                    <p className="text-xs text-ink-secondary truncate">
                      {item.uploader || "Creator unknown"}
                      {year ? ` · ${year}` : ""}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                      <span
                        className={`px-2 py-0.5 rounded-md font-medium ${decisionStyles[item.decision].badge}`}
                      >
                        {decisionStyles[item.decision].label}
                      </span>
                      {item.video_id && (
                        <button
                          type="button"
                          onClick={() => onPreview(fromReviewItem(item))}
                          className="inline-flex items-center min-h-[44px] sm:min-h-0 px-1 sm:px-0 font-medium text-ink-secondary hover:text-ink-primary underline underline-offset-4 transition-colors duration-150"
                        >
                          Preview
                        </button>
                      )}
                    </div>

                    {/* Direct 1-click quick decision footer */}
                    <div className="mt-auto pt-2.5 border-t border-suite-subtle">
                      {item.decision === "keep" ? (
                        <p className="text-[11px] font-medium text-[#4ADE80]">
                          Protected · select checkbox to unprotect
                        </p>
                      ) : (
                        <div className="grid grid-cols-3 gap-1.5">
                          {(["keep", "later", "remove"] as const).map((d) => (
                            <button
                              key={d}
                              type="button"
                              disabled={busy}
                              onClick={() => saveQuickOne(item, d)}
                              className={`min-h-[44px] sm:min-h-[32px] rounded-md border px-2 py-1 text-xs font-medium transition-colors duration-150 ${
                                decisionStyles[d].button
                              } ${item.decision === d ? "ring-1 ring-ink-primary/60" : ""}`}
                            >
                              {decisionStyles[d].short}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          /* Compact Table View */
          <div className="overflow-x-auto rounded-xl border border-suite-hairline bg-suite-surface">
            <table className="w-full text-sm text-left">
              <thead className="bg-suite-sidebar border-b border-suite-subtle text-xs font-mono uppercase tracking-wider text-ink-secondary">
                <tr>
                  <th className="p-3 w-10">
                    <span className="sr-only">Select</span>
                  </th>
                  <th className="p-3">Video</th>
                  <th className="p-3 hidden xl:table-cell">Published</th>
                  <th className="p-3 hidden xl:table-cell">Added</th>
                  <th className="p-3 hidden sm:table-cell">Decision</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-suite-subtle">
                {items.map((item) => {
                  const duration = formatDuration(item.duration_seconds);
                  return (
                    <tr
                      key={item.playlist_item_id}
                      className={`align-top transition-colors duration-150 ${
                        selected.has(item.playlist_item_id)
                          ? "bg-signal-tint/45"
                          : "hover:bg-suite-elevated"
                      }`}
                    >
                      <td className="p-3">
                        <label className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0 -m-2 sm:m-0 cursor-pointer">
                          <input
                            type="checkbox"
                            aria-label={`Select entry ${item.position + 1}: ${item.title}`}
                            checked={selected.has(item.playlist_item_id)}
                            disabled={disabled || staleSelection}
                            onChange={() => toggle(item.playlist_item_id)}
                            className="h-4 w-4 rounded accent-signal"
                          />
                        </label>
                      </td>
                      <td className="p-3 min-w-52">
                        <div className="flex gap-3">
                          {item.thumbnail ? (
                            <button
                              type="button"
                              onClick={() => onPreview(fromReviewItem(item))}
                              aria-label={`Preview ${item.title}`}
                              className="relative w-24 aspect-video shrink-0 rounded-md border border-suite-hairline bg-[#0B0C0E] overflow-hidden hidden sm:block"
                            >
                              <img
                                src={item.thumbnail}
                                alt=""
                                loading="lazy"
                                className="w-full h-full object-cover"
                              />
                              {duration && (
                                <span className="absolute bottom-0.5 right-0.5 px-1 rounded bg-suite-canvas/90 text-ink-primary font-mono text-[10px]">
                                  {duration}
                                </span>
                              )}
                            </button>
                          ) : null}
                          <div className="min-w-0">
                            <p className="text-xs text-ink-secondary font-mono">
                              #{item.position + 1}
                            </p>
                            {item.video_id ? (
                              <a
                                className="font-semibold text-ink-primary hover:text-[#FF7A56] break-words transition-colors duration-150"
                                href={youtubeWatchUrl(item.video_id)}
                                target="_blank"
                                rel="noreferrer"
                              >
                                {item.title}
                              </a>
                            ) : (
                              <span className="font-semibold text-ink-primary">
                                {item.title}
                              </span>
                            )}
                            <p className="text-xs text-ink-secondary mt-0.5">
                              {item.uploader || "Creator unknown"}
                              {duration ? ` · ${duration}` : ""}
                            </p>
                            {item.availability !== "available" && (
                              <p className="mt-1 text-xs text-[#FBBF24] font-medium">
                                Video metadata unavailable
                              </p>
                            )}
                            {item.duplicate_count > 1 && (
                              <p className="mt-1 text-xs text-ink-secondary">
                                {item.duplicate_count} occurrences in this
                                playlist
                              </p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="p-3 whitespace-nowrap font-mono text-xs text-ink-secondary hidden xl:table-cell">
                        {formatDate(item.published_at)}
                      </td>
                      <td className="p-3 whitespace-nowrap font-mono text-xs text-ink-secondary hidden xl:table-cell">
                        {formatDate(item.added_at)}
                      </td>
                      <td className="p-3 hidden sm:table-cell">
                        <span
                          className={`inline-block rounded-md px-2 py-0.5 text-xs font-medium ${decisionStyles[item.decision].badge}`}
                        >
                          {decisionStyles[item.decision].label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Pagination footer */}
      <div className="flex items-center justify-between gap-3 text-sm pt-2">
        <button
          type="button"
          className={buttonBase}
          disabled={disabled || page <= 1}
          onClick={() => {
            setPage((v) => v - 1);
            setLoading(true);
          }}
        >
          Previous
        </button>
        <span className="font-mono text-xs text-ink-secondary tabular-nums">
          {results ? `${results.total} entries` : ""} · Page {page} of{" "}
          {Math.max(1, Math.ceil((results?.total || 0) / 50))}
        </span>
        <button
          type="button"
          className={buttonBase}
          disabled={disabled || !results || page * 50 >= results.total}
          onClick={() => {
            setPage((v) => v + 1);
            setLoading(true);
          }}
        >
          Next
        </button>
      </div>
    </div>
  );
}

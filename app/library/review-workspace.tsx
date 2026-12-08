"use client";

import { useEffect, useRef, useState } from "react";
import AiReviewPanel from "./ai-review-panel";
import {
  defaultFilters,
  decisionLabels,
  sortOptions,
  type Decision,
  type ReviewFilters,
  type ReviewResults,
} from "@/lib/library-review";

const control =
  "w-full min-w-0 border-2 border-black bg-white px-3 py-2 text-sm focus:outline-2 focus:outline-offset-2 focus:outline-black disabled:opacity-50";
const button =
  "border-2 border-black px-3 py-2 font-bold text-sm bg-white hover:bg-lime-100 disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-2 focus-visible:outline-offset-2";
const tones: Record<Decision, string> = {
  unreviewed: "bg-gray-100 text-gray-700",
  keep: "bg-lime-100 text-green-900",
  later: "bg-blue-50 text-blue-900",
  remove: "bg-amber-50 text-amber-900",
};
const date = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
        timeZone: "UTC",
      }).format(new Date(value))
    : "Unknown";
function duration(value: number | null) {
  if (value === null || value === undefined) return "Duration unknown";
  const seconds = Math.floor(value);
  return seconds >= 3600
    ? `${Math.floor(seconds / 3600)}:${String(Math.floor(seconds / 60) % 60).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`
    : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
async function read<T>(response: Response): Promise<T> {
  const data = await response.json();
  if (!response.ok)
    throw new Error(
      data.error || "The review request failed. Please try again.",
    );
  return data;
}

export default function ReviewWorkspace({
  playlist,
  snapshot,
}: {
  playlist: string;
  snapshot: string;
}) {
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
  const [decision, setDecision] = useState<Decision | "">("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const [confirmClear, setConfirmClear] = useState(false);
  const pageCheckbox = useRef<HTMLInputElement>(null);
  const clearButton = useRef<HTMLButtonElement>(null);

  function params() {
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
        }).then(read<ReviewResults>);
        if (!controller.signal.aborted) {
          if (page > Math.max(1, Math.ceil(data.total / 50))) {
            setPage(Math.max(1, Math.ceil(data.total / 50)));
            return;
          }
          setResults(data);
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
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [playlist, snapshot, query, page, filters, version]);
  const items = results?.items || [];
  const pageSelected = items.filter((item) =>
    selected.has(item.playlist_item_id),
  ).length;
  const allPageSelected = items.length > 0 && pageSelected === items.length;
  const staleSelection =
    selected.size > 0 && results?.revision !== selectionRevision;
  useEffect(() => {
    if (pageCheckbox.current)
      pageCheckbox.current.indeterminate = pageSelected > 0 && !allPageSelected;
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
      if (selected.size)
        setNotice("Selection cleared because the filters changed.");
      clearSelection();
    }
  }
  function toggle(id: string) {
    if (!selected.size) setSelectionRevision(results!.revision);
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function togglePage() {
    if (!selected.size) setSelectionRevision(results!.revision);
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
      const search = params();
      search.set("selection", "all");
      const data = await fetch(`/api/library/items?${search}`, {
        cache: "no-store",
      }).then(read<ReviewResults>);
      setSelected(new Set(data.selectionIds));
      setSelectionRevision(data.revision);
      if (results?.revision !== data.revision) setVersion((v) => v + 1);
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
  async function save() {
    if (!decision || !selected.size || !results || staleSelection) return;
    setBusy(true);
    setError("");
    setNotice("");
    setConfirmClear(false);
    try {
      const data = await fetch("/api/library/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          playlist,
          snapshot,
          revision: selectionRevision,
          ids: [...selected],
          decision,
        }),
      }).then(read<{ changed: number; protected: number }>);
      setNotice(
        `${data.changed} ${data.changed === 1 ? "entry" : "entries"} updated. ${data.protected ? `${data.protected} protected ${data.protected === 1 ? "entry was" : "entries were"} kept. ` : ""}Decisions saved to your library.`,
      );
      clearSelection();
      setDecision("");
      setLoading(true);
      setVersion((v) => v + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save decisions.");
    } finally {
      setBusy(false);
    }
  }
  const disabled = busy || loading;
  return (
    <div className="space-y-4">
      <AiReviewPanel
        playlist={playlist}
        snapshot={snapshot}
        selectedIds={[...selected]}
        revision={results?.revision}
        onDecisionsChanged={() => {
          clearSelection();
          setVersion((v) => v + 1);
        }}
      />
      <p className="text-sm text-gray-600">
        Review this playlist at your own pace. Decisions are saved here; they do
        not edit YouTube.
      </p>
      {results?.summary && (
        <div
          className="grid grid-cols-2 sm:grid-cols-4 gap-2"
          aria-label="Review progress"
        >
          {(Object.entries(decisionLabels) as [Decision, string][]).map(
            ([key, label]) => (
              <button
                key={key}
                type="button"
                disabled={busy}
                aria-pressed={filters.decision === key}
                onClick={() =>
                  changeFilter(
                    "decision",
                    filters.decision === key ? "all" : key,
                  )
                }
                className={`text-left border-2 p-3 ${filters.decision === key ? "border-black ring-1 ring-black" : "border-gray-300"} ${tones[key]}`}
              >
                <span className="block text-2xl font-bold tabular-nums">
                  {results.summary[key]}
                </span>
                <span className="text-xs font-bold">{label}</span>
              </button>
            ),
          )}
        </div>
      )}
      <div className="grid sm:grid-cols-[minmax(0,1fr)_220px] gap-3">
        <label className="block text-sm font-bold">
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
            placeholder="Title, description, or creator"
            className={`${control} mt-1`}
          />
        </label>
        <label className="block text-sm font-bold">
          Sort entries
          <select
            className={`${control} mt-1`}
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
      </div>
      <div className="grid sm:grid-cols-3 gap-3">
        <label className="text-sm font-bold">
          Availability
          <select
            value={filters.availability}
            disabled={busy}
            className={`${control} mt-1`}
            onChange={(e) =>
              changeFilter(
                "availability",
                e.target.value as ReviewFilters["availability"],
              )
            }
          >
            <option value="all">All entries</option>
            <option value="available">Available metadata</option>
            <option value="unavailable">Metadata unavailable</option>
          </select>
        </label>
        <label className="text-sm font-bold">
          Review decision
          <select
            value={filters.decision}
            disabled={busy}
            className={`${control} mt-1`}
            onChange={(e) =>
              changeFilter(
                "decision",
                e.target.value as ReviewFilters["decision"],
              )
            }
          >
            <option value="all">All decisions</option>
            {Object.entries(decisionLabels).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm font-bold">
          Repeated videos
          <select
            value={filters.duplicates}
            disabled={busy}
            className={`${control} mt-1`}
            onChange={(e) =>
              changeFilter(
                "duplicates",
                e.target.value as ReviewFilters["duplicates"],
              )
            }
          >
            <option value="all">All entries</option>
            <option value="duplicates">Duplicates in this playlist</option>
          </select>
        </label>
      </div>
      <details className="border border-gray-300 p-3">
        <summary className="cursor-pointer text-sm font-bold">
          Creator, duration &amp; date filters
        </summary>
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3 mt-4">
          <label className="text-sm font-bold">
            Creator contains
            <input
              value={filters.creator}
              disabled={busy}
              maxLength={200}
              className={`${control} mt-1`}
              onChange={(e) => changeFilter("creator", e.target.value)}
              placeholder="Any creator"
            />
          </label>
          <label className="text-sm font-bold">
            Duration
            <select
              value={filters.duration}
              disabled={busy}
              className={`${control} mt-1`}
              onChange={(e) =>
                changeFilter(
                  "duration",
                  e.target.value as ReviewFilters["duration"],
                )
              }
            >
              <option value="all">Any duration</option>
              <option value="short">Under 4 minutes</option>
              <option value="medium">4–20 minutes</option>
              <option value="long">Over 20 minutes</option>
              <option value="unknown">Unknown duration</option>
            </select>
          </label>
          <label className="text-sm font-bold">
            Date to filter
            <select
              value={filters.dateField}
              disabled={busy}
              className={`${control} mt-1`}
              onChange={(e) =>
                changeFilter(
                  "dateField",
                  e.target.value as ReviewFilters["dateField"],
                )
              }
            >
              <option value="published">Publication date</option>
              <option value="added">Date added to playlist</option>
            </select>
          </label>
          <label className="text-sm font-bold">
            From date
            <input
              type="date"
              value={filters.from}
              disabled={busy}
              className={`${control} mt-1`}
              onChange={(e) => changeFilter("from", e.target.value)}
            />
          </label>
          <label className="text-sm font-bold">
            Through date
            <input
              type="date"
              value={filters.to}
              disabled={busy}
              className={`${control} mt-1`}
              onChange={(e) => changeFilter("to", e.target.value)}
            />
          </label>
        </div>
        <p className="text-xs text-gray-600 mt-3">
          Dates use UTC. Entries with unknown dates are excluded from a date
          range. Older does not necessarily mean outdated.
        </p>
      </details>
      <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
        <span aria-live="polite">
          {loading
            ? "Loading entries…"
            : results
              ? `${results.total} matching ${results.total === 1 ? "entry" : "entries"} · page ${page} of ${Math.max(1, Math.ceil(results.total / 50))}`
              : "Entries could not be loaded."}
        </span>
        <button
          className="underline font-bold"
          disabled={busy}
          onClick={() => {
            setFilters(defaultFilters);
            setQuery("");
            setPage(1);
            setLoading(true);
            setVersion((v) => v + 1);
            clearSelection();
            setNotice("");
          }}
        >
          Reset filters
        </button>
        <div className="flex gap-2">
          <button
            className={button}
            disabled={disabled || page <= 1}
            onClick={() => {
              setPage((v) => v - 1);
              setLoading(true);
            }}
          >
            Previous page
          </button>
          <button
            className={button}
            disabled={disabled || !results || page * 50 >= results.total}
            onClick={() => {
              setPage((v) => v + 1);
              setLoading(true);
            }}
          >
            Next page
          </button>
        </div>
      </div>
      {error && (
        <div
          role="alert"
          className="border-2 border-red-700 bg-red-50 p-3 text-sm"
        >
          {error}{" "}
          <button
            className="underline font-bold"
            onClick={() => window.location.reload()}
          >
            Reload workspace
          </button>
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
      {staleSelection && (
        <p role="alert" className="text-amber-900 bg-amber-50 p-3 text-sm">
          Decisions changed since you selected entries.{" "}
          <button onClick={clearSelection} className="font-bold underline">
            Clear selection and select again
          </button>
          .
        </p>
      )}
      <div
        className="sticky top-0 z-10 border-2 border-black bg-gray-50 p-3 space-y-3"
        aria-label="Bulk review"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <strong aria-live="polite">
            {selected.size} selected across pages
          </strong>
          <button
            className="underline font-bold disabled:opacity-40"
            disabled={disabled || !results?.total}
            onClick={selectAll}
          >
            Select all {results?.total || 0} matches
          </button>
          <button
            className="underline disabled:opacity-40"
            disabled={busy || !selected.size}
            onClick={clearSelection}
          >
            Clear selection
          </button>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="grow min-w-0">
            <span className="sr-only">Decision for selected entries</span>
            <select
              className={control}
              value={decision}
              disabled={disabled || !selected.size || staleSelection}
              onChange={(e) => {
                setDecision(e.target.value as Decision | "");
                setConfirmClear(false);
              }}
            >
              <option value="">Choose a decision…</option>
              <option value="keep">Keep / protect</option>
              <option value="later">Review later</option>
              <option value="remove">Removal candidate</option>
              <option value="unreviewed">Clear decision / unprotect</option>
            </select>
          </label>
          <button
            className={`${button} bg-lime-300`}
            disabled={disabled || !selected.size || !decision || staleSelection}
            onClick={() =>
              decision === "unreviewed" ? setConfirmClear(true) : save()
            }
          >
            {busy ? "Saving…" : "Save decisions"}
          </button>
        </div>
        <p className="text-xs text-gray-600">
          Protected entries stay kept when applying other decisions. Clear their
          decision explicitly to unprotect. Changing filters clears the
          selection.
        </p>
        <button
          className="text-xs font-bold underline disabled:opacity-40"
          disabled={disabled || !selected.size || staleSelection}
          onClick={() => {
            setDecision("unreviewed");
            setConfirmClear(true);
          }}
        >
          Clear decision / unprotect selected
        </button>
        {confirmClear && (
          <section
            role="alertdialog"
            aria-label="Clear saved decisions"
            aria-describedby="clear-review-description"
            className="border-2 border-amber-700 bg-white p-4"
          >
            <p id="clear-review-description">
              Clear decisions for {selected.size} selected entries? This also
              removes Keep / protect from any selected protected entries.
            </p>
            <div className="flex flex-wrap gap-2 mt-3">
              <button ref={clearButton} className={button} onClick={save}>
                Clear decisions and protection
              </button>
              <button className={button} onClick={() => setConfirmClear(false)}>
                Go back
              </button>
            </div>
          </section>
        )}
      </div>
      <div
        className="overflow-x-auto border-t-2 border-black"
        aria-busy={loading}
      >
        <table className="w-full text-sm text-left">
          <thead className="bg-gray-50">
            <tr>
              <th className="p-3 w-10">
                <input
                  ref={pageCheckbox}
                  type="checkbox"
                  aria-label="Select this page"
                  checked={allPageSelected}
                  disabled={disabled || !items.length || staleSelection}
                  onChange={togglePage}
                  className="h-4 w-4 accent-lime-700"
                />
              </th>
              <th className="p-3">Video</th>
              <th className="p-3 hidden xl:table-cell">Published</th>
              <th className="p-3 hidden xl:table-cell">Added</th>
              <th className="p-3 hidden sm:table-cell">Decision</th>
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr
                key={item.playlist_item_id}
                className={`border-b border-gray-200 align-top ${selected.has(item.playlist_item_id) ? "bg-lime-50" : ""}`}
              >
                <td className="p-3">
                  <input
                    type="checkbox"
                    aria-label={`Select entry ${item.position + 1}: ${item.title}`}
                    checked={selected.has(item.playlist_item_id)}
                    disabled={disabled || staleSelection}
                    onChange={() => toggle(item.playlist_item_id)}
                    className="h-4 w-4 accent-lime-700"
                  />
                </td>
                <td className="p-3 min-w-48">
                  <div className="flex gap-2">
                    <span className="text-gray-400 tabular-nums">
                      {item.position + 1}
                    </span>
                    <div className="min-w-0">
                      {item.video_id ? (
                        <a
                          className="font-bold hover:underline break-words"
                          href={`https://www.youtube.com/watch?v=${encodeURIComponent(item.video_id)}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          {item.title}
                        </a>
                      ) : (
                        <span className="font-bold">{item.title}</span>
                      )}
                      <p className="text-gray-600 mt-1">
                        {item.uploader || "Creator unknown"} ·{" "}
                        {duration(item.duration_seconds)}
                      </p>
                      <p className="xl:hidden text-xs text-gray-600 mt-1">
                        Published {date(item.published_at)} · Added{" "}
                        {date(item.added_at)}
                      </p>
                      {item.availability !== "available" && (
                        <p className="mt-1 text-xs text-amber-800">
                          Video metadata unavailable
                        </p>
                      )}
                      {item.duplicate_count > 1 && (
                        <p className="mt-1 text-xs text-gray-600">
                          {item.duplicate_count} occurrences in this playlist
                        </p>
                      )}
                      <span
                        className={`sm:hidden inline-block mt-2 px-2 py-1 text-xs font-bold ${tones[item.decision]}`}
                      >
                        {decisionLabels[item.decision]}
                      </span>
                    </div>
                  </div>
                </td>
                <td className="p-3 whitespace-nowrap hidden xl:table-cell">
                  {date(item.published_at)}
                </td>
                <td className="p-3 whitespace-nowrap hidden xl:table-cell">
                  {date(item.added_at)}
                </td>
                <td className="p-3 hidden sm:table-cell">
                  <span
                    className={`inline-block px-2 py-1 text-xs font-bold ${tones[item.decision]}`}
                  >
                    {decisionLabels[item.decision]}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!loading && results && !items.length && (
          <p className="py-8 text-gray-600">
            No saved entries match these filters.
          </p>
        )}
      </div>
      <div className="flex justify-between gap-3">
        <button
          className={button}
          disabled={disabled || page <= 1}
          onClick={() => {
            setPage((v) => v - 1);
            setLoading(true);
          }}
        >
          Previous
        </button>
        <button
          className={button}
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

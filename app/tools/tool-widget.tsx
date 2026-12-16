"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import type { SeoToolDefinition, SeoToolMode } from "@/lib/seo-tools";

interface RawYouTubeItem {
  id?: string;
  duration?: string | null;
  durationSeconds?: number | null;
  availability?: string;
  snippet?: {
    title?: string;
    description?: string;
    position?: number;
    publishedAt?: string;
    videoOwnerChannelTitle?: string;
    resourceId?: { videoId?: string };
    thumbnails?: {
      default?: { url?: string };
      medium?: { url?: string };
      high?: { url?: string };
    };
  };
  contentDetails?: {
    videoId?: string;
    videoPublishedAt?: string;
    duration?: string;
  };
  status?: {
    privacyStatus?: string;
  };
}

interface NormalizedVideo {
  membershipId: string;
  videoId: string | null;
  title: string;
  description: string;
  uploader: string;
  addedAt: string | null;
  publishedAt: string | null;
  position: number;
  thumbnail: string | null;
  durationIso: string | null;
  durationSeconds: number | null;
  unavailable: boolean;
  privacyStatus: string | null;
  url: string | null;
}

type FilterMode = "all" | "duplicates" | "unavailable";
type SortMode = "order" | "longest" | "shortest" | "newest" | "oldest";

const MAX_BOUNDED_ITEMS = 250;
const PLAYLIST_ID_PATTERN = /^[A-Za-z0-9_-]{10,}$/;

function parsePlaylistInput(input: string): { playlistId?: string; error?: string } {
  const trimmed = input.trim();
  if (!trimmed) {
    return { error: "Paste a YouTube playlist URL or playlist ID." };
  }

  const validate = (value: string) =>
    PLAYLIST_ID_PATTERN.test(value)
      ? { playlistId: value }
      : {
          error:
            "Playlist IDs can only contain letters, numbers, underscores, and hyphens.",
        };

  try {
    const parsedUrl = new URL(trimmed);
    const listParam = parsedUrl.searchParams.get("list");
    if (listParam) return validate(listParam.trim());
    const pathMatch = parsedUrl.pathname.match(/\/playlist\/([^/?#]+)/);
    if (pathMatch) return validate(decodeURIComponent(pathMatch[1]).trim());
    return { error: "That YouTube URL does not include a playlist ID." };
  } catch {
    if (trimmed.includes("list=")) {
      const params = new URLSearchParams(trimmed.split("?").pop() || "");
      const listParam = params.get("list");
      if (listParam) return validate(listParam.trim());
    }
    return validate(trimmed);
  }
}

function parseIsoDurationToSeconds(iso: string | null | undefined): number | null {
  if (!iso || typeof iso !== "string") return null;
  const match = iso.match(
    /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i,
  );
  if (!match) return null;
  const days = Number(match[1] || 0);
  const hours = Number(match[2] || 0);
  const minutes = Number(match[3] || 0);
  const seconds = Number(match[4] || 0);
  const total = days * 86400 + hours * 3600 + minutes * 60 + seconds;
  return Number.isFinite(total) && total > 0 ? total : null;
}

function formatDurationClock(totalSeconds: number | null): string {
  if (totalSeconds === null || !Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return "--:--";
  }
  const rounded = Math.round(totalSeconds);
  const hours = Math.floor(rounded / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function formatDurationHuman(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return "0m";
  const rounded = Math.round(totalSeconds);
  const days = Math.floor(rounded / 86400);
  const hours = Math.floor((rounded % 86400) / 3600);
  const minutes = Math.floor((rounded % 3600) / 60);
  const seconds = rounded % 60;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);
  if (parts.length === 0) parts.push(`${seconds}s`);
  return parts.join(" ");
}

function normalizeItem(item: RawYouTubeItem, index: number): NormalizedVideo {
  const snippet = item.snippet || {};
  const videoId =
    item.contentDetails?.videoId || snippet.resourceId?.videoId || null;
  const title = snippet.title || "Unavailable video";
  const privacyStatus = item.status?.privacyStatus || null;
  const lowerTitle = title.trim().toLowerCase();
  const isCanonicalDeleted =
    (lowerTitle === "deleted video" || lowerTitle === "private video") &&
    !snippet.videoOwnerChannelTitle;
  const unavailable =
    !videoId ||
    isCanonicalDeleted ||
    privacyStatus === "private" ||
    privacyStatus === "privacyStatusUnspecified" ||
    item.availability === "metadata_unavailable" ||
    item.availability === "unavailable";

  const durationIso = item.contentDetails?.duration || item.duration || null;
  const durationSeconds =
    typeof item.durationSeconds === "number" &&
    Number.isFinite(item.durationSeconds) &&
    item.durationSeconds > 0
      ? Math.floor(item.durationSeconds)
      : parseIsoDurationToSeconds(durationIso);

  const thumbCandidate =
    snippet.thumbnails?.medium?.url ||
    snippet.thumbnails?.high?.url ||
    snippet.thumbnails?.default?.url ||
    null;

  return {
    membershipId: item.id || `${videoId || "slot"}-${index}`,
    videoId,
    title,
    description: snippet.description || "",
    uploader: snippet.videoOwnerChannelTitle || "",
    addedAt: snippet.publishedAt || null,
    publishedAt: item.contentDetails?.videoPublishedAt || null,
    position: typeof snippet.position === "number" ? snippet.position : index,
    thumbnail: thumbCandidate && thumbCandidate.trim() ? thumbCandidate : null,
    durationIso,
    durationSeconds,
    unavailable,
    privacyStatus,
    url: videoId ? `https://www.youtube.com/watch?v=${videoId}` : null,
  };
}

function escapeCsvCell(value: string | number | null | undefined): string {
  const str = value === null || value === undefined ? "" : String(value);
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function defaultFilterForMode(mode: SeoToolMode): FilterMode {
  if (mode === "duplicates") return "duplicates";
  if (mode === "unavailable") return "unavailable";
  return "all";
}

function defaultSortForMode(mode: SeoToolMode): SortMode {
  if (mode === "sort-duration") return "longest";
  return "order";
}

function primaryButtonLabel(mode: SeoToolMode): string {
  switch (mode) {
    case "length":
      return "Calculate Length";
    case "duplicates":
      return "Scan Duplicates";
    case "unavailable":
      return "Find Deleted Videos";
    case "sort-duration":
      return "Load & Sort";
    case "export-csv":
      return "Load for Export";
    case "search":
      return "Load & Search";
    case "compare":
      return "Audit Playlist";
  }
}

function highlightMatch(text: string, query: string): React.ReactNode {
  const trimmed = query.trim();
  if (!trimmed || !text) return text;
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const regex = new RegExp(`(${escaped})`, "gi");
  const parts = text.split(regex);
  return parts.map((part, idx) =>
    part.toLowerCase() === trimmed.toLowerCase() ? (
      <mark
        key={idx}
        className="rounded-sm bg-signal/25 px-0.5 text-ink-primary"
      >
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

export default function ToolWidget({ tool }: { tool: SeoToolDefinition }) {
  const [playlistInput, setPlaylistInput] = useState("");
  const [loadedPlaylistId, setLoadedPlaylistId] = useState("");
  const [videos, setVideos] = useState<NormalizedVideo[]>([]);
  const [nextPageToken, setNextPageToken] = useState("");
  const [totalResults, setTotalResults] = useState<number | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [loadingStatus, setLoadingStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isRateLimited, setIsRateLimited] = useState(false);

  const [filterMode, setFilterMode] = useState<FilterMode>(() =>
    defaultFilterForMode(tool.mode),
  );
  const [sortMode, setSortMode] = useState<SortMode>(() =>
    defaultSortForMode(tool.mode),
  );
  const [keyword, setKeyword] = useState("");

  const requestRef = useRef<{ version: number; controller: AbortController | null }>({
    version: 0,
    controller: null,
  });

  useEffect(() => {
    return () => {
      requestRef.current.controller?.abort();
    };
  }, []);

  const beginRequest = () => {
    requestRef.current.controller?.abort();
    const controller = new AbortController();
    const version = requestRef.current.version + 1;
    requestRef.current = { version, controller };
    return { version, controller };
  };

  const fetchPage = async (
    playlistId: string,
    pageToken: string,
    signal: AbortSignal,
  ) => {
    const params = new URLSearchParams({ playlistId });
    if (pageToken) params.set("pageToken", pageToken);
    const response = await fetch(`/api/playlist?${params.toString()}`, { signal });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const baseMessage =
        data?.error?.message ||
        (typeof data?.error === "string" ? data.error : null) ||
        (response.status === 429
          ? "Too many playlist requests. Please wait a moment and try again."
          : "Could not load this playlist. Make sure it is public or unlisted.");
      if (response.status === 429) {
        const retryAfter = Number.parseInt(
          response.headers.get("Retry-After") || "",
          10,
        );
        const rateLimitError = new Error(
          Number.isFinite(retryAfter) && retryAfter > 0
            ? `${baseMessage} Try again in ${retryAfter}s.`
            : baseMessage,
        );
        rateLimitError.name = "RateLimitError";
        throw rateLimitError;
      }
      throw new Error(baseMessage);
    }
    return data as {
      items?: RawYouTubeItem[];
      nextPageToken?: string;
      pageInfo?: { totalResults?: number };
    };
  };

  const handleAnalyze = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const parsed = parsePlaylistInput(playlistInput);
    if (parsed.error || !parsed.playlistId) {
      setIsRateLimited(false);
      setError(parsed.error || "Paste a valid YouTube playlist URL or ID.");
      return;
    }

    const { version, controller } = beginRequest();
    setError(null);
    setIsRateLimited(false);
    setVideos([]);
    setNextPageToken("");
    setTotalResults(null);
    setLoadedPlaylistId("");
    setIsLoading(true);
    setLoadingStatus("Loading first 50 videos...");

    try {
      const data = await fetchPage(parsed.playlistId, "", controller.signal);
      if (version !== requestRef.current.version) return;
      const normalized = (data.items || []).map((item, idx) =>
        normalizeItem(item, idx),
      );
      setVideos(normalized);
      setLoadedPlaylistId(parsed.playlistId);
      setNextPageToken(data.nextPageToken || "");
      setTotalResults(
        typeof data.pageInfo?.totalResults === "number"
          ? data.pageInfo.totalResults
          : null,
      );

      // Reset to mode's primary view when a fresh playlist loads, falling back to "all" if empty on duplicate/unavailable.
      const preferred = defaultFilterForMode(tool.mode);
      if (preferred === "duplicates") {
        const counts = new Map<string, number>();
        for (const v of normalized) {
          if (v.videoId) counts.set(v.videoId, (counts.get(v.videoId) || 0) + 1);
        }
        const hasDupes = Array.from(counts.values()).some((c) => c > 1);
        setFilterMode(hasDupes ? "duplicates" : "all");
      } else if (preferred === "unavailable") {
        const hasUnavail = normalized.some((v) => v.unavailable);
        setFilterMode(hasUnavail ? "unavailable" : "all");
      } else {
        setFilterMode(preferred);
      }
      setSortMode(defaultSortForMode(tool.mode));
    } catch (err) {
      if (controller.signal.aborted || version !== requestRef.current.version) return;
      setIsRateLimited(err instanceof Error && err.name === "RateLimitError");
      setError(err instanceof Error ? err.message : "Failed to load playlist.");
    } finally {
      if (version === requestRef.current.version) {
        setIsLoading(false);
        setLoadingStatus("");
      }
    }
  };

  const handleLoadPages = async (maxAdditionalPages: number) => {
    if (isLoading || !loadedPlaylistId || !nextPageToken) return;
    if (videos.length >= MAX_BOUNDED_ITEMS) return;

    const { version, controller } = beginRequest();
    setError(null);
    setIsRateLimited(false);
    setIsLoading(true);

    let token = nextPageToken;
    const byId = new Map(videos.map((v) => [v.membershipId, v]));

    try {
      for (let step = 0; step < maxAdditionalPages; step += 1) {
        if (!token || byId.size >= MAX_BOUNDED_ITEMS) break;
        setLoadingStatus(`Loading up to ${MAX_BOUNDED_ITEMS} (${byId.size} loaded)...`);
        const data = await fetchPage(loadedPlaylistId, token, controller.signal);
        if (version !== requestRef.current.version) return;

        const batch = (data.items || []).map((item, idx) =>
          normalizeItem(item, byId.size + idx),
        );
        for (const item of batch) {
          if (byId.size >= MAX_BOUNDED_ITEMS) break;
          byId.set(item.membershipId, item);
        }
        token = data.nextPageToken || "";
        setVideos(Array.from(byId.values()));
        setNextPageToken(token);
      }
    } catch (err) {
      if (controller.signal.aborted || version !== requestRef.current.version) return;
      setIsRateLimited(err instanceof Error && err.name === "RateLimitError");
      setError(err instanceof Error ? err.message : "Failed to load additional videos.");
    } finally {
      if (version === requestRef.current.version) {
        setIsLoading(false);
        setLoadingStatus("");
      }
    }
  };

  const handleCancel = () => {
    requestRef.current.controller?.abort();
    setIsLoading(false);
    setLoadingStatus("");
  };

  const stats = useMemo(() => {
    const idPositions = new Map<string, number[]>();
    const channelCounts = new Map<string, number>();
    let totalSeconds = 0;
    let knownDurationCount = 0;
    let unavailableCount = 0;
    let longest: NormalizedVideo | null = null;
    let shortest: NormalizedVideo | null = null;

    for (const v of videos) {
      if (v.unavailable) unavailableCount += 1;
      if (v.videoId) {
        const list = idPositions.get(v.videoId) || [];
        list.push(v.position + 1);
        idPositions.set(v.videoId, list);
      }
      if (v.uploader) {
        channelCounts.set(v.uploader, (channelCounts.get(v.uploader) || 0) + 1);
      }
      if (v.durationSeconds !== null) {
        totalSeconds += v.durationSeconds;
        knownDurationCount += 1;
        if (!longest || v.durationSeconds > (longest.durationSeconds ?? 0)) {
          longest = v;
        }
        if (!shortest || v.durationSeconds < (shortest.durationSeconds ?? Infinity)) {
          shortest = v;
        }
      }
    }

    const duplicateIds = new Set<string>();
    let duplicateExtraCount = 0;
    const duplicateGroups: Array<{ videoId: string; title: string; positions: number[] }> = [];

    for (const [vid, positions] of idPositions.entries()) {
      if (positions.length > 1) {
        duplicateIds.add(vid);
        duplicateExtraCount += positions.length - 1;
        const sample = videos.find((v) => v.videoId === vid);
        duplicateGroups.push({
          videoId: vid,
          title: sample?.title || vid,
          positions,
        });
      }
    }

    const topChannels = Array.from(channelCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);

    return {
      totalCount: videos.length,
      unavailableCount,
      duplicateIds,
      duplicateGroups,
      duplicateExtraCount,
      totalSeconds,
      knownDurationCount,
      avgSeconds: knownDurationCount > 0 ? totalSeconds / knownDurationCount : 0,
      longest,
      shortest,
      topChannels,
    };
  }, [videos]);

  const visibleVideos = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const filtered = videos.filter((v) => {
      if (filterMode === "duplicates") {
        if (!v.videoId || !stats.duplicateIds.has(v.videoId)) return false;
      } else if (filterMode === "unavailable") {
        if (!v.unavailable) return false;
      }

      if (q) {
        const hay = `${v.title} ${v.uploader} ${v.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const sorted = [...filtered];
    sorted.sort((a, b) => {
      if (sortMode === "longest") {
        const da = a.durationSeconds ?? -1;
        const db = b.durationSeconds ?? -1;
        if (db !== da) return db - da;
      } else if (sortMode === "shortest") {
        const da = a.durationSeconds ?? Number.MAX_SAFE_INTEGER;
        const db = b.durationSeconds ?? Number.MAX_SAFE_INTEGER;
        if (da !== db) return da - db;
      } else if (sortMode === "newest") {
        const ta = a.publishedAt ? Date.parse(a.publishedAt) : 0;
        const tb = b.publishedAt ? Date.parse(b.publishedAt) : 0;
        if (tb !== ta) return tb - ta;
      } else if (sortMode === "oldest") {
        const ta = a.publishedAt ? Date.parse(a.publishedAt) : Number.MAX_SAFE_INTEGER;
        const tb = b.publishedAt ? Date.parse(b.publishedAt) : Number.MAX_SAFE_INTEGER;
        if (ta !== tb) return ta - tb;
      }
      return a.position - b.position;
    });

    return sorted;
  }, [videos, filterMode, sortMode, keyword, stats.duplicateIds]);

  const handleExportCsv = () => {
    const headers = [
      "Position",
      "Title",
      "Channel",
      "Video ID",
      "URL",
      "Duration",
      "Added At",
      "Published At",
      "Status",
    ];
    const rows = visibleVideos.map((v) => [
      v.position + 1,
      v.title,
      v.uploader,
      v.videoId || "",
      v.url || "",
      v.durationSeconds ? formatDurationClock(v.durationSeconds) : "",
      v.addedAt || "",
      v.publishedAt || "",
      v.unavailable
        ? "Unavailable"
        : v.videoId && stats.duplicateIds.has(v.videoId)
          ? "Duplicate"
          : "Available",
    ]);
    const csv = [
      headers.map(escapeCsvCell).join(","),
      ...rows.map((r) => r.map(escapeCsvCell).join(",")),
    ].join("\n");
    triggerDownload(
      csv,
      `vidlistpro-${loadedPlaylistId || "playlist"}.csv`,
      "text/csv;charset=utf-8",
    );
  };

  const handleExportMarkdown = () => {
    const lines = [
      `# YouTube Playlist Export (${loadedPlaylistId || "playlist"})`,
      "",
      `- Exported items: ${visibleVideos.length}`,
      stats.knownDurationCount > 0
        ? `- Measured runtime: ${formatDurationHuman(stats.totalSeconds)}`
        : null,
      "",
      ...visibleVideos.map((v) => {
        const dur = v.durationSeconds ? ` \`${formatDurationClock(v.durationSeconds)}\`` : "";
        const chan = v.uploader ? ` — ${v.uploader}` : "";
        const flag = v.unavailable
          ? " *(Unavailable)*"
          : v.videoId && stats.duplicateIds.has(v.videoId)
            ? " *(Duplicate)*"
            : "";
        const link = v.url ? `[${v.title}](${v.url})` : v.title;
        return `- [ ] **#${v.position + 1}** ${link}${chan}${dur}${flag}`;
      }),
    ].filter((line): line is string => line !== null);

    triggerDownload(
      lines.join("\n"),
      `vidlistpro-${loadedPlaylistId || "playlist"}.md`,
      "text/markdown;charset=utf-8",
    );
  };

  const showLargePlaylistNotice =
    (totalResults !== null && totalResults > 50) || videos.length >= 50;

  return (
    <section
      aria-label={tool.widgetHeading}
      className="rounded-lg border border-suite-hairline bg-suite-surface p-5 sm:p-6"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-ink-secondary">
            {tool.badge}
          </p>
          <h2 className="mt-1 text-lg font-semibold text-ink-primary sm:text-xl">
            {tool.widgetHeading}
          </h2>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded border border-suite-hairline bg-suite-sidebar px-2.5 py-1 font-mono text-xs text-ink-secondary">
          <span
            className="h-1.5 w-1.5 rounded-full bg-triage-keep"
            aria-hidden="true"
          />
          READ-ONLY · NO SIGN-IN
        </span>
      </div>

      <p className="mt-2 text-sm leading-relaxed text-ink-secondary">{tool.widgetHint}</p>

      <form onSubmit={handleAnalyze} className="mt-4 flex flex-col gap-3 sm:flex-row">
        <div className="min-w-0 flex-1">
          <label
            htmlFor="tool-playlist-input"
            className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-ink-secondary"
          >
            Public YouTube Playlist URL or ID
          </label>
          <input
            id="tool-playlist-input"
            name="playlistId"
            type="text"
            value={playlistInput}
            onChange={(e) => setPlaylistInput(e.target.value)}
            placeholder="https://www.youtube.com/playlist?list=PL..."
            autoComplete="off"
            spellCheck={false}
            aria-describedby={error ? "tool-playlist-error" : undefined}
            aria-invalid={error ? true : undefined}
            className="min-h-[44px] w-full rounded-md border border-suite-hairline bg-suite-sidebar px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-secondary/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-2 focus-visible:ring-offset-suite-surface"
          />
        </div>
        <div className="flex items-end gap-2">
          <button
            type="submit"
            disabled={isLoading}
            className="min-h-[44px] w-full cursor-pointer rounded-md bg-signal px-5 py-2.5 text-sm font-semibold text-suite-canvas transition-colors hover:bg-signal-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-2 focus-visible:ring-offset-suite-surface sm:w-auto"
          >
            {isLoading ? "Loading..." : primaryButtonLabel(tool.mode)}
          </button>
          {isLoading ? (
            <button
              type="button"
              onClick={handleCancel}
              className="min-h-[44px] cursor-pointer rounded-md border border-suite-hairline bg-suite-sidebar px-3.5 py-2.5 text-sm font-medium text-ink-primary hover:bg-suite-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
            >
              Cancel
            </button>
          ) : null}
        </div>
      </form>

      {loadingStatus ? (
        <p
          role="status"
          aria-live="polite"
          className="mt-3 font-mono text-xs text-ink-secondary"
        >
          {loadingStatus}
        </p>
      ) : null}

      {error ? (
        <div
          id="tool-playlist-error"
          role="alert"
          className="mt-4 rounded-md border border-triage-warn/40 bg-triage-warn-tint/40 p-4 text-sm text-ink-primary"
        >
          <p className="font-medium text-triage-warn">{error}</p>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
            {isRateLimited ? (
              <>
                Public playlist lookups are rate-limited to protect shared YouTube API
                quota. Wait a moment before retrying, or{" "}
                <Link
                  href="/#waitlist"
                  className="font-medium text-ink-primary underline decoration-signal underline-offset-4 hover:text-signal"
                >
                  Join Early Access
                </Link>{" "}
                for full saved snapshots in{" "}
                <Link
                  href="/library"
                  className="font-medium text-ink-primary underline decoration-suite-hairline underline-offset-4 hover:text-signal"
                >
                  VidList Pro Library
                </Link>
                .
              </>
            ) : (
              <>
                Trying to inspect a private playlist? Private playlists require a
                signed-in read-only OAuth session.{" "}
                <Link
                  href="/#waitlist"
                  className="font-medium text-ink-primary underline decoration-signal underline-offset-4 hover:text-signal"
                >
                  Join Early Access
                </Link>{" "}
                or open{" "}
                <Link
                  href="/library"
                  className="font-medium text-ink-primary underline decoration-suite-hairline underline-offset-4 hover:text-signal"
                >
                  VidList Pro Library
                </Link>
                .
              </>
            )}
          </p>
        </div>
      ) : null}

      {videos.length > 0 ? (
        <div className="mt-6 space-y-5">
          {/* Core Stats Strip */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-md border border-suite-hairline bg-suite-sidebar p-3">
              <p className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                Loaded Videos
              </p>
              <p className="mt-1 font-mono text-xl font-semibold text-ink-primary">
                {stats.totalCount}
                {totalResults !== null && totalResults > stats.totalCount ? (
                  <span className="ml-1 text-xs font-normal text-ink-secondary">
                    / {totalResults}
                  </span>
                ) : null}
              </p>
            </div>
            <div className="rounded-md border border-suite-hairline bg-suite-sidebar p-3">
              <p className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                Total Runtime
              </p>
              <p className="mt-1 font-mono text-xl font-semibold text-ink-primary">
                {stats.knownDurationCount > 0
                  ? formatDurationHuman(stats.totalSeconds)
                  : "N/A"}
              </p>
            </div>
            <div className="rounded-md border border-suite-hairline bg-suite-sidebar p-3">
              <p className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                Duplicates
              </p>
              <p
                className={`mt-1 font-mono text-xl font-semibold ${
                  stats.duplicateExtraCount > 0 ? "text-triage-warn" : "text-triage-keep"
                }`}
              >
                {stats.duplicateExtraCount}
              </p>
            </div>
            <div className="rounded-md border border-suite-hairline bg-suite-sidebar p-3">
              <p className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                Unavailable
              </p>
              <p
                className={`mt-1 font-mono text-xl font-semibold ${
                  stats.unavailableCount > 0 ? "text-triage-warn" : "text-triage-keep"
                }`}
              >
                {stats.unavailableCount}
              </p>
            </div>
          </div>

          {/* Mode-Specific Highlight Panel */}
          {tool.mode === "length" && (
            <div className="rounded-md border border-suite-hairline bg-suite-sidebar p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink-primary">
                  Playback Speed Breakdown
                </h3>
                <span className="font-mono text-xs text-ink-secondary">
                  {stats.knownDurationCount > 0
                    ? `Avg ${formatDurationClock(stats.avgSeconds)} across ${stats.knownDurationCount} videos`
                    : "Duration metadata unavailable for this response"}
                </span>
              </div>
              {stats.knownDurationCount > 0 ? (
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  {[1, 1.25, 1.5, 1.75, 2].map((speed) => (
                    <div
                      key={speed}
                      className="rounded border border-suite-hairline bg-suite-surface px-3 py-2"
                    >
                      <p className="font-mono text-xs text-ink-secondary">{speed}x speed</p>
                      <p className="mt-0.5 font-mono text-base font-semibold text-ink-primary">
                        {formatDurationHuman(stats.totalSeconds / speed)}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-2 text-xs text-ink-secondary">
                  Durations appear automatically when YouTube video duration metadata is
                  returned for this playlist.
                </p>
              )}
            </div>
          )}

          {tool.mode === "duplicates" && (
            <div className="rounded-md border border-suite-hairline bg-suite-sidebar p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink-primary">
                  Duplicate Video Audit
                </h3>
                <span className="font-mono text-xs text-ink-secondary">
                  {stats.duplicateGroups.length} repeated video ID
                  {stats.duplicateGroups.length === 1 ? "" : "s"}
                </span>
              </div>
              {stats.duplicateGroups.length === 0 ? (
                <p className="mt-2 text-sm text-triage-keep">
                  No duplicate video IDs found in the {stats.totalCount} loaded items.
                </p>
              ) : (
                <ul className="mt-3 space-y-2">
                  {stats.duplicateGroups.slice(0, 8).map((group) => (
                    <li
                      key={group.videoId}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border border-suite-hairline bg-suite-surface px-3 py-2 text-xs"
                    >
                      <span className="min-w-0 truncate font-medium text-ink-primary">
                        {group.title}
                      </span>
                      <span className="font-mono text-triage-warn">
                        Positions {group.positions.map((p) => `#${p}`).join(", ")}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          {tool.mode === "unavailable" && (
            <div className="rounded-md border border-suite-hairline bg-suite-sidebar p-4">
              <h3 className="text-sm font-semibold text-ink-primary">
                Deleted &amp; Private Slot Summary
              </h3>
              {stats.unavailableCount === 0 ? (
                <p className="mt-2 text-sm text-triage-keep">
                  Every loaded entry ({stats.totalCount}) appears available.
                </p>
              ) : (
                <p className="mt-2 text-sm text-triage-warn">
                  Found {stats.unavailableCount} unavailable or private slot
                  {stats.unavailableCount === 1 ? "" : "s"} across the {stats.totalCount}{" "}
                  loaded items. Use the table below or export to CSV to track every dead
                  position.
                </p>
              )}
            </div>
          )}

          {tool.mode === "sort-duration" && stats.knownDurationCount > 0 && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border border-suite-hairline bg-suite-sidebar p-3.5">
                <p className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                  Longest Video
                </p>
                <p className="mt-1 truncate text-sm font-medium text-ink-primary">
                  {stats.longest?.title}
                </p>
                <p className="mt-0.5 font-mono text-xs text-signal">
                  {formatDurationClock(stats.longest?.durationSeconds ?? null)}
                </p>
              </div>
              <div className="rounded-md border border-suite-hairline bg-suite-sidebar p-3.5">
                <p className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                  Shortest Video
                </p>
                <p className="mt-1 truncate text-sm font-medium text-ink-primary">
                  {stats.shortest?.title}
                </p>
                <p className="mt-0.5 font-mono text-xs text-triage-keep">
                  {formatDurationClock(stats.shortest?.durationSeconds ?? null)}
                </p>
              </div>
            </div>
          )}

          {tool.mode === "export-csv" && (
            <div className="flex flex-col gap-3 rounded-md border border-suite-hairline bg-suite-sidebar p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-semibold text-ink-primary">
                  Ready to export {visibleVideos.length} row
                  {visibleVideos.length === 1 ? "" : "s"}
                </h3>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  Columns: Position, Title, Channel, Video ID, URL, Duration, Dates, Status.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="min-h-[44px] cursor-pointer rounded-md bg-signal px-4 py-2 text-sm font-semibold text-suite-canvas hover:bg-signal-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                >
                  Download CSV
                </button>
                <button
                  type="button"
                  onClick={handleExportMarkdown}
                  className="min-h-[44px] cursor-pointer rounded-md border border-suite-hairline bg-suite-surface px-4 py-2 text-sm font-medium text-ink-primary hover:bg-suite-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                >
                  Download Markdown
                </button>
              </div>
            </div>
          )}

          {/* Bounded Pagination Bar */}
          {nextPageToken && videos.length < MAX_BOUNDED_ITEMS ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-suite-hairline bg-suite-sidebar px-4 py-3">
              <p className="text-xs text-ink-secondary">
                Showing {videos.length}
                {totalResults ? ` of ~${totalResults}` : ""} items. Load more pages in
                bounded steps (up to {MAX_BOUNDED_ITEMS}).
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleLoadPages(1)}
                  className="min-h-[44px] cursor-pointer rounded-md border border-suite-hairline bg-suite-surface px-3.5 py-2 text-xs font-medium text-ink-primary hover:bg-suite-raised disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                >
                  Load +50 more
                </button>
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => handleLoadPages(4)}
                  className="min-h-[44px] cursor-pointer rounded-md border border-signal/50 bg-signal/15 px-3.5 py-2 text-xs font-semibold text-ink-primary hover:bg-signal/25 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                >
                  Load up to {MAX_BOUNDED_ITEMS}
                </button>
              </div>
            </div>
          ) : null}

          {/* Controls: Keyword Filter + Filter Pills + Sort + Export */}
          <div className="flex flex-col gap-3 border-t border-suite-hairline pt-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <label htmlFor="tool-keyword-filter" className="sr-only">
                  Filter loaded videos by keyword
                </label>
                <input
                  id="tool-keyword-filter"
                  type="search"
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="Filter by title, channel, or description..."
                  className="min-h-[44px] w-full rounded-md border border-suite-hairline bg-suite-sidebar px-3.5 py-2 text-sm text-ink-primary placeholder:text-ink-secondary/75 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="tool-sort-select" className="sr-only">
                  Sort videos
                </label>
                <select
                  id="tool-sort-select"
                  value={sortMode}
                  onChange={(e) => setSortMode(e.target.value as SortMode)}
                  className="min-h-[44px] rounded-md border border-suite-hairline bg-suite-sidebar px-3 py-2 text-xs font-medium text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                >
                  <option value="order">Sort: Playlist order</option>
                  <option value="longest">Sort: Longest first</option>
                  <option value="shortest">Sort: Shortest first</option>
                  <option value="newest">Sort: Newest uploaded</option>
                  <option value="oldest">Sort: Oldest uploaded</option>
                </select>

                {tool.mode !== "export-csv" && (
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="min-h-[44px] cursor-pointer rounded-md border border-suite-hairline bg-suite-sidebar px-3.5 py-2 text-xs font-medium text-ink-primary hover:bg-suite-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                  >
                    Export CSV
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter items">
              {(
                [
                  { id: "all", label: `All (${stats.totalCount})` },
                  {
                    id: "duplicates",
                    label: `Duplicates (${stats.duplicateExtraCount})`,
                  },
                  {
                    id: "unavailable",
                    label: `Unavailable (${stats.unavailableCount})`,
                  },
                ] as const
              ).map((pill) => {
                const active = filterMode === pill.id;
                return (
                  <button
                    key={pill.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setFilterMode(pill.id)}
                    className={`min-h-[44px] cursor-pointer rounded-md border px-3.5 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal ${
                      active
                        ? "border-signal bg-signal/15 text-ink-primary"
                        : "border-suite-hairline bg-suite-sidebar text-ink-secondary hover:text-ink-primary"
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}

              {stats.topChannels.length > 0 ? (
                <span className="ml-auto hidden font-mono text-[11px] text-ink-secondary md:inline">
                  Top:{" "}
                  {stats.topChannels
                    .map(([name, count]) => `${name} (${count})`)
                    .join(" · ")}
                </span>
              ) : null}
            </div>
          </div>

          {/* Results List */}
          {visibleVideos.length === 0 ? (
            <div className="rounded-md border border-suite-hairline bg-suite-sidebar p-6 text-center text-sm text-ink-secondary">
              No videos match the active filter.
            </div>
          ) : (
            <ul className="divide-y divide-suite-hairline overflow-hidden rounded-md border border-suite-hairline bg-suite-sidebar">
              {visibleVideos.map((video) => {
                const isDup = Boolean(
                  video.videoId && stats.duplicateIds.has(video.videoId),
                );
                return (
                  <li
                    key={video.membershipId}
                    className="flex flex-col gap-3 p-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span className="w-8 shrink-0 pt-0.5 font-mono text-xs text-ink-secondary">
                        #{video.position + 1}
                      </span>

                      {video.thumbnail ? (
                        <img
                          src={video.thumbnail}
                          alt=""
                          loading="lazy"
                          width={96}
                          height={54}
                          className="h-[54px] w-24 shrink-0 rounded border border-suite-hairline object-cover"
                        />
                      ) : (
                        <div
                          aria-hidden="true"
                          className="flex h-[54px] w-24 shrink-0 items-center justify-center rounded border border-suite-hairline bg-suite-surface font-mono text-[10px] text-ink-secondary"
                        >
                          NO THUMB
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        {video.url ? (
                          <a
                            href={video.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block truncate text-sm font-medium text-ink-primary hover:text-signal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                          >
                            {highlightMatch(video.title, keyword)}
                          </a>
                        ) : (
                          <p className="truncate text-sm font-medium text-ink-secondary">
                            {highlightMatch(video.title, keyword)}
                          </p>
                        )}
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-secondary">
                          <span>
                            {video.uploader
                              ? highlightMatch(video.uploader, keyword)
                              : "Unknown uploader"}
                          </span>
                          {video.publishedAt ? (
                            <span className="font-mono text-[11px]">
                              {video.publishedAt.slice(0, 10)}
                            </span>
                          ) : null}
                          {video.unavailable ? (
                            <span className="rounded border border-triage-warn/40 bg-triage-warn-tint/60 px-1.5 py-0.5 font-mono text-[10px] uppercase text-triage-warn">
                              Unavailable
                            </span>
                          ) : null}
                          {isDup ? (
                            <span className="rounded border border-triage-warn/40 bg-triage-warn-tint/60 px-1.5 py-0.5 font-mono text-[10px] uppercase text-triage-warn">
                              Duplicate
                            </span>
                          ) : null}
                        </div>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center justify-between gap-3 pl-11 sm:justify-end sm:pl-0">
                      <span className="font-mono text-xs text-ink-primary">
                        {formatDurationClock(video.durationSeconds)}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      ) : null}

      {/* Contextual Waitlist & Private Library CTA */}
      <div
        className={`mt-6 flex flex-col gap-3 rounded-md border p-4 sm:flex-row sm:items-center sm:justify-between ${
          showLargePlaylistNotice
            ? "border-signal/40 bg-suite-sidebar"
            : "border-suite-hairline bg-suite-sidebar"
        }`}
      >
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink-primary">
            {tool.waitlistPitch.heading}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
            {tool.waitlistPitch.body}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <Link
            href="/#waitlist"
            className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-signal px-4 py-2 text-xs font-semibold text-suite-canvas hover:bg-signal-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
          >
            Join Early Access
          </Link>
          <Link
            href="/search"
            className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-suite-hairline bg-suite-surface px-4 py-2 text-xs font-medium text-ink-primary hover:bg-suite-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
          >
            Full Search Tool
          </Link>
        </div>
      </div>
    </section>
  );
}

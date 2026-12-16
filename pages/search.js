import { useEffect, useId, useMemo, useRef, useState } from 'react';
import Head from 'next/head';
import Layout from '../components/Layout';
import VideoModal from '../components/VideoModal';
import escapeRegExp from '../lib/escapeRegExp';
const { parsePlaylistId } = require('../lib/playlistId');
const { getPlaylistMetadata } = require('../lib/playlistMetadata');
const {
  computePlaylistStats,
  exportItemsToCsv,
  exportItemsToMarkdown,
  filterAndSortPlaylistItems,
  formatVideoDuration,
  getDuplicateVideoIds,
  getVideoDurationSeconds,
  isVideoUnavailable,
} = require('../lib/playlistStats');

const MAX_BOUNDED_ITEMS = 250;

const FILTER_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'duplicates', label: 'Duplicates' },
  { id: 'unavailable', label: 'Unavailable' },
];

const SORT_OPTIONS = [
  { id: 'playlist', label: 'Playlist order' },
  { id: 'newest', label: 'Newest' },
  { id: 'oldest', label: 'Oldest' },
  { id: 'shortest', label: 'Shortest' },
  { id: 'longest', label: 'Longest' },
];

function isPrivateOrNotFoundError(message) {
  if (!message) return false;
  return /private|not found|cannot be found|404|403|forbidden|inaccessible|permission/i.test(
    String(message)
  );
}

function mergePlaylistItems(previous, incoming) {
  const byMembership = new Map(previous.map((item) => [item.id, item]));
  incoming.forEach((item) => byMembership.set(item.id, item));
  return [...byMembership.values()];
}

function triggerClientDownload(content, filename, mimeType) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function Search() {
  const playlistInputId = useId();
  const filterInputId = useId();

  const [playlistId, setPlaylistId] = useState('');
  const [loadedPlaylistId, setLoadedPlaylistId] = useState('');
  const request = useRef({ version: 0, controller: null });
  const [videos, setVideos] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [sortBy, setSortBy] = useState('playlist');
  const [nextPageToken, setNextPageToken] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [batchProgress, setBatchProgress] = useState(null);
  const [error, setError] = useState(null);
  const [selectedVideo, setSelectedVideo] = useState(null);
  const [exportNotice, setExportNotice] = useState('');

  useEffect(() => () => request.current.controller?.abort(), []);

  useEffect(() => {
    if (!exportNotice) return undefined;
    const timer = setTimeout(() => setExportNotice(''), 2500);
    return () => clearTimeout(timer);
  }, [exportNotice]);

  const beginRequest = () => {
    request.current.controller?.abort();
    const controller = new AbortController();
    const version = request.current.version + 1;
    request.current = { controller, version };
    return { controller, version };
  };

  const handleCancelLoading = () => {
    request.current.controller?.abort();
    request.current = { version: request.current.version + 1, controller: null };
    setIsLoading(false);
    setBatchProgress(null);
  };

  const withMetadata = (item) => {
    const metadata = getPlaylistMetadata(item);
    return {
      ...item,
      snippet: {
        ...item.snippet,
        title: metadata.title,
        description: metadata.description,
      },
      url: metadata.videoId
        ? `https://www.youtube.com/watch?v=${metadata.videoId}`
        : null,
    };
  };

  const fetchPlaylistPage = async ({ targetPlaylistId, pageToken, signal }) => {
    const query = new URLSearchParams({ playlistId: targetPlaylistId });
    if (pageToken) query.set('pageToken', pageToken);

    const response = await fetch(`/api/playlist?${query.toString()}`, { signal });
    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(
        errData.error?.message || errData.error || 'Failed to fetch playlist items'
      );
    }
    return response.json();
  };

  const handleSearch = async (event) => {
    event.preventDefault();
    const { controller, version } = beginRequest();
    setError(null);
    setVideos([]);
    setNextPageToken('');
    setLoadedPlaylistId('');
    setSelectedVideo(null);
    setSearchTerm('');
    setStatusFilter('all');
    setSortBy('playlist');
    setBatchProgress(null);

    const parsedPlaylist = parsePlaylistId(playlistId);
    if (parsedPlaylist.error) {
      setError(parsedPlaylist.error);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      const data = await fetchPlaylistPage({
        targetPlaylistId: parsedPlaylist.playlistId,
        signal: controller.signal,
      });
      if (version !== request.current.version) return;
      const videosWithUrl = data.items.map(withMetadata);
      setVideos(videosWithUrl);
      setLoadedPlaylistId(parsedPlaylist.playlistId);
      setNextPageToken(data.nextPageToken || '');
    } catch (fetchError) {
      if (controller.signal.aborted || version !== request.current.version) return;
      setError(fetchError.message);
      setVideos([]);
    } finally {
      if (version === request.current.version) setIsLoading(false);
    }
  };

  const handleLoadMore = async () => {
    if (isLoading || !loadedPlaylistId || !nextPageToken) return;
    const { controller, version } = beginRequest();
    try {
      setError(null);
      setIsLoading(true);
      const data = await fetchPlaylistPage({
        targetPlaylistId: loadedPlaylistId,
        pageToken: nextPageToken,
        signal: controller.signal,
      });
      if (version !== request.current.version) return;
      const videosWithUrl = data.items.map(withMetadata);
      setVideos((previous) => mergePlaylistItems(previous, videosWithUrl));
      setNextPageToken(data.nextPageToken || '');
    } catch (fetchError) {
      if (controller.signal.aborted || version !== request.current.version) return;
      setError(fetchError.message);
    } finally {
      if (version === request.current.version) setIsLoading(false);
    }
  };

  const handleLoadUpTo250 = async () => {
    if (
      isLoading ||
      !loadedPlaylistId ||
      !nextPageToken ||
      videos.length >= MAX_BOUNDED_ITEMS
    ) {
      return;
    }

    const { controller, version } = beginRequest();
    let accumulated = [...videos];
    let currentToken = nextPageToken;
    let pagesFetched = 0;

    try {
      setError(null);
      setIsLoading(true);
      setBatchProgress({
        loaded: accumulated.length,
        target: MAX_BOUNDED_ITEMS,
        pagesFetched: 0,
      });

      while (currentToken && accumulated.length < MAX_BOUNDED_ITEMS) {
        const data = await fetchPlaylistPage({
          targetPlaylistId: loadedPlaylistId,
          pageToken: currentToken,
          signal: controller.signal,
        });
        if (controller.signal.aborted || version !== request.current.version) {
          return;
        }

        const incoming = data.items.map(withMetadata);
        accumulated = mergePlaylistItems(accumulated, incoming);
        currentToken = data.nextPageToken || '';
        pagesFetched += 1;

        setVideos(accumulated);
        setNextPageToken(currentToken);
        setBatchProgress({
          loaded: Math.min(accumulated.length, MAX_BOUNDED_ITEMS),
          target: MAX_BOUNDED_ITEMS,
          pagesFetched,
        });
      }
    } catch (fetchError) {
      if (controller.signal.aborted || version !== request.current.version) return;
      setError(fetchError.message);
    } finally {
      if (version === request.current.version) {
        setIsLoading(false);
        setBatchProgress(null);
      }
    }
  };

  const stats = useMemo(() => computePlaylistStats(videos), [videos]);
  const duplicateVideoIds = useMemo(() => getDuplicateVideoIds(videos), [videos]);
  const displayedVideos = useMemo(
    () =>
      filterAndSortPlaylistItems(videos, {
        searchTerm,
        filter: statusFilter,
        sort: sortBy,
      }),
    [videos, searchTerm, statusFilter, sortBy]
  );

  const trimmedSearch = searchTerm.trim();
  const normalizedSearch = trimmedSearch.toLowerCase();
  const highlightRegex = useMemo(() => {
    if (!trimmedSearch) return null;
    return new RegExp(`(${escapeRegExp(trimmedSearch)})`, 'gi');
  }, [trimmedSearch]);

  const renderHighlightedText = (text) => {
    if (!highlightRegex || !text) return text;
    return text.split(highlightRegex).map((part, index) =>
      part.toLowerCase() === normalizedSearch ? (
        <mark
          key={index}
          className="rounded bg-signal/25 px-0.5 font-medium text-ink-primary"
        >
          {part}
        </mark>
      ) : (
        part
      )
    );
  };

  const handleExportCsv = () => {
    if (displayedVideos.length === 0) return;
    const csv = exportItemsToCsv(displayedVideos);
    triggerClientDownload(
      csv,
      `vidlist-${loadedPlaylistId || 'playlist'}.csv`,
      'text/csv;charset=utf-8'
    );
    setExportNotice('CSV downloaded');
  };

  const handleExportMarkdown = () => {
    if (displayedVideos.length === 0) return;
    const markdown = exportItemsToMarkdown(displayedVideos, {
      playlistId: loadedPlaylistId,
      stats: computePlaylistStats(displayedVideos),
    });
    triggerClientDownload(
      markdown,
      `vidlist-${loadedPlaylistId || 'playlist'}.md`,
      'text/markdown;charset=utf-8'
    );
    setExportNotice('Markdown downloaded');
  };

  const showLargePlaylistCta =
    videos.length > 50 || (videos.length >= 50 && Boolean(nextPageToken));
  const showPrivateErrorCta = Boolean(error && isPrivateOrNotFoundError(error));
  const reachedBoundedCap =
    videos.length >= MAX_BOUNDED_ITEMS && Boolean(nextPageToken);

  return (
    <Layout>
      <Head>
        <title>Free Public YouTube Playlist Search &amp; Stats — VidList Pro</title>
        <meta
          name="description"
          content="Search any public YouTube playlist by title, channel, or transcript. Inspect total duration, duplicates, unavailable videos, and export to CSV or Markdown."
        />
      </Head>

      <div className="rounded-xl border border-suite-hairline bg-suite-canvas px-4 py-8 text-ink-primary sm:px-8 sm:py-10">
        {/* Hero / Search Header */}
        <section className="mx-auto mb-10 max-w-3xl text-center">
          <p className="mb-3 inline-flex items-center gap-2 rounded-full border border-suite-hairline bg-suite-surface px-3 py-1 font-mono text-xs uppercase tracking-wider text-ink-secondary">
            <span className="h-1.5 w-1.5 rounded-full bg-signal" aria-hidden="true" />
            Free Public Playlist Inspector · Zero Sign-In
          </p>

          <h1 className="mb-4 font-display text-3xl font-bold tracking-tight text-ink-primary sm:text-5xl">
            Search, Audit &amp; Export Any{' '}
            <span className="text-signal">YouTube Playlist</span>
          </h1>

          <p className="mx-auto mb-8 max-w-2xl text-base leading-relaxed text-ink-secondary">
            Load up to 250 public videos, check total watch time, spot duplicates and
            unavailable entries, search video transcripts, and export to CSV or Markdown.
          </p>

          <form
            onSubmit={handleSearch}
            className="mx-auto flex w-full max-w-2xl flex-col gap-3 sm:flex-row"
          >
            <div className="flex-1 text-left">
              <label htmlFor={playlistInputId} className="sr-only">
                YouTube playlist URL or ID
              </label>
              <input
                id={playlistInputId}
                type="text"
                value={playlistId}
                onChange={(e) => setPlaylistId(e.target.value)}
                placeholder="Paste YouTube Playlist URL or ID..."
                className="min-h-[48px] w-full rounded-lg border border-suite-hairline bg-suite-surface px-4 py-3 text-base text-ink-primary placeholder:text-ink-secondary transition-colors focus:border-signal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="min-h-[48px] shrink-0 rounded-lg bg-signal px-6 py-3 font-display text-sm font-semibold uppercase tracking-wide text-suite-canvas transition-colors hover:bg-signal-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-2 focus-visible:ring-offset-suite-canvas"
            >
              {isLoading && !batchProgress ? 'LOADING...' : 'SEARCH NOW'}
            </button>
          </form>

          {error && (
            <div
              role="alert"
              className="mx-auto mt-5 max-w-2xl rounded-lg border border-triage-remove/40 bg-triage-remove/10 px-4 py-3 text-left text-sm text-ink-primary"
            >
              <span className="font-mono text-xs font-semibold uppercase text-triage-remove">
                Error:{' '}
              </span>
              {error}
            </div>
          )}
        </section>

        {/* Contextual Waitlist CTA for Private / Not-Found Error */}
        {showPrivateErrorCta && (
          <section
            aria-label="Private playlist early access"
            className="mx-auto mb-8 max-w-2xl rounded-xl border border-suite-hairline bg-suite-surface p-5"
          >
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="mb-1 font-mono text-xs uppercase tracking-wider text-triage-warn">
                  Private or unlisted playlist?
                </p>
                <h2 className="mb-1 font-display text-lg font-semibold text-ink-primary">
                  Connect your account with VidList Pro
                </h2>
                <p className="text-sm leading-relaxed text-ink-secondary">
                  Public search only reads public playlists. Join Early Access for private
                  playlist imports, Focus Triage, AI cleanup, and verified private playlist
                  copy.
                </p>
              </div>
              <a
                href="/#waitlist"
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-lg bg-signal px-4 py-2.5 text-sm font-semibold text-suite-canvas transition-colors hover:bg-signal-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-2 focus-visible:ring-offset-suite-surface"
              >
                Join Early Access →
              </a>
            </div>
          </section>
        )}

        {/* Active Multi-Page Progress Indicator */}
        {batchProgress && (
          <div
            role="status"
            aria-live="polite"
            className="mb-6 rounded-xl border border-suite-hairline bg-suite-surface p-4"
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
              <p className="font-mono text-xs uppercase tracking-wider text-ink-primary">
                Loading playlist batch · {batchProgress.loaded} / {batchProgress.target}{' '}
                videos
              </p>
              <button
                type="button"
                onClick={handleCancelLoading}
                className="min-h-[44px] rounded-md border border-triage-remove/50 bg-triage-remove/15 px-3 py-1.5 text-xs font-medium text-triage-remove transition-colors hover:bg-triage-remove/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
              >
                Cancel loading
              </button>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-suite-subtle">
              <div
                className="h-full rounded-full bg-signal transition-transform duration-300"
                style={{
                  width: `${Math.min(
                    100,
                    Math.round((batchProgress.loaded / batchProgress.target) * 100)
                  )}%`,
                }}
              />
            </div>
          </div>
        )}

        {videos.length > 0 && (
          <div>
            {/* Playlist Stats Strip */}
            <section
              aria-label="Playlist statistics"
              className="mb-6 rounded-xl border border-suite-hairline bg-suite-surface p-4 sm:p-5"
            >
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-suite-hairline bg-suite-canvas p-3.5">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                    Loaded Videos
                  </p>
                  <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink-primary">
                    {stats.totalCount}
                    {nextPageToken ? '+' : ''}
                  </p>
                </div>

                <div className="rounded-lg border border-suite-hairline bg-suite-canvas p-3.5">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                    Total Duration
                  </p>
                  <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-ink-primary">
                    {stats.formattedDuration}
                  </p>
                </div>

                <div className="rounded-lg border border-suite-hairline bg-suite-canvas p-3.5">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                    Duplicates
                  </p>
                  <p
                    className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                      stats.duplicateCount > 0 ? 'text-triage-warn' : 'text-triage-keep'
                    }`}
                  >
                    {stats.duplicateCount}
                  </p>
                </div>

                <div className="rounded-lg border border-suite-hairline bg-suite-canvas p-3.5">
                  <p className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                    Unavailable
                  </p>
                  <p
                    className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                      stats.unavailableCount > 0 ? 'text-triage-remove' : 'text-triage-keep'
                    }`}
                  >
                    {stats.unavailableCount}
                  </p>
                </div>
              </div>

              {stats.topCreators.length > 0 && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-suite-hairline pt-3.5">
                  <span className="font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                    Top creators:
                  </span>
                  {stats.topCreators.map((creator) => (
                    <span
                      key={creator.name}
                      className="rounded-md border border-suite-hairline bg-suite-subtle px-2.5 py-1 text-xs text-ink-primary"
                    >
                      {creator.name} ({creator.count})
                    </span>
                  ))}
                </div>
              )}
            </section>

            {/* Contextual Waitlist CTA for >50 item playlists */}
            {showLargePlaylistCta && (
              <section
                aria-label="Large playlist upgrade"
                className="mb-6 rounded-xl border border-signal/35 bg-suite-surface p-5"
              >
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="mb-1 font-mono text-xs uppercase tracking-wider text-signal">
                      Large playlist detected
                    </p>
                    <h2 className="mb-1 font-display text-lg font-semibold text-ink-primary">
                      Clean up 50+ video playlists in minutes without losing order
                    </h2>
                    <p className="text-sm leading-relaxed text-ink-secondary">
                      Get Focus Triage keyboard review, AI criteria cleanup with quoted
                      evidence, and verified private playlist copy—without editing your
                      original playlist.
                    </p>
                  </div>
                  <a
                    href="/#waitlist"
                    className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-lg bg-signal px-4 py-2.5 text-sm font-semibold text-suite-canvas transition-colors hover:bg-signal-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-2 focus-visible:ring-offset-suite-surface"
                  >
                    Join Early Access →
                  </a>
                </div>
              </section>
            )}

            {/* Filter, Sort & Export Toolbar */}
            <section
              aria-label="Filter, sort, and export controls"
              className="mb-6 space-y-4 rounded-xl border border-suite-hairline bg-suite-surface p-4 sm:p-5"
            >
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <div className="relative flex-1">
                  <label htmlFor={filterInputId} className="sr-only">
                    Filter videos by title, description, or channel
                  </label>
                  <input
                    id={filterInputId}
                    type="search"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Filter videos by title, description, or channel..."
                    className="min-h-[44px] w-full rounded-lg border border-suite-hairline bg-suite-canvas px-4 py-2.5 text-sm text-ink-primary placeholder:text-ink-secondary transition-colors focus:border-signal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    disabled={displayedVideos.length === 0}
                    className="min-h-[44px] rounded-lg border border-suite-hairline bg-suite-subtle px-3.5 py-2 text-xs font-medium text-ink-primary transition-colors hover:border-ink-secondary hover:bg-suite-hairline disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                  >
                    Export CSV
                  </button>
                  <button
                    type="button"
                    onClick={handleExportMarkdown}
                    disabled={displayedVideos.length === 0}
                    className="min-h-[44px] rounded-lg border border-suite-hairline bg-suite-subtle px-3.5 py-2 text-xs font-medium text-ink-primary transition-colors hover:border-ink-secondary hover:bg-suite-hairline disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                  >
                    Export Markdown
                  </button>
                  {exportNotice && (
                    <span
                      role="status"
                      className="font-mono text-xs text-triage-keep"
                    >
                      {exportNotice}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex flex-col gap-3 border-t border-suite-hairline pt-4 lg:flex-row lg:items-center lg:justify-between">
                {/* Filter Pills */}
                <div
                  role="group"
                  aria-label="Filter playlist entries"
                  className="flex flex-wrap items-center gap-2"
                >
                  <span className="mr-1 font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                    Filter:
                  </span>
                  {FILTER_OPTIONS.map((option) => {
                    const active = statusFilter === option.id;
                    const count =
                      option.id === 'all'
                        ? stats.totalCount
                        : option.id === 'duplicates'
                          ? stats.duplicateCount
                          : stats.unavailableCount;

                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setStatusFilter(option.id)}
                        className={`min-h-[44px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal ${
                          active
                            ? 'border-signal bg-signal font-semibold text-suite-canvas'
                            : 'border-suite-hairline bg-suite-canvas text-ink-secondary hover:border-ink-secondary hover:text-ink-primary'
                        }`}
                      >
                        {option.label}{' '}
                        <span className="ml-1 font-mono opacity-85">({count})</span>
                      </button>
                    );
                  })}
                </div>

                {/* Sort Pills */}
                <div
                  role="group"
                  aria-label="Sort playlist entries"
                  className="flex flex-wrap items-center gap-2"
                >
                  <span className="mr-1 font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                    Sort:
                  </span>
                  {SORT_OPTIONS.map((option) => {
                    const active = sortBy === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={active}
                        onClick={() => setSortBy(option.id)}
                        className={`min-h-[44px] rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal ${
                          active
                            ? 'border-signal/70 bg-suite-subtle text-ink-primary'
                            : 'border-suite-hairline bg-suite-canvas text-ink-secondary hover:border-ink-secondary hover:text-ink-primary'
                        }`}
                      >
                        {option.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-suite-hairline pt-3 text-xs text-ink-secondary">
                <p className="font-mono">
                  Showing{' '}
                  <span className="font-semibold text-ink-primary">
                    {displayedVideos.length}
                  </span>{' '}
                  of{' '}
                  <span className="font-semibold text-ink-primary">{videos.length}</span>{' '}
                  loaded videos
                </p>
                <p className="font-mono">
                  {trimmedSearch
                    ? `Matching "${trimmedSearch}"`
                    : statusFilter !== 'all'
                      ? `Filtered by ${statusFilter}`
                      : 'Ready to filter'}
                </p>
              </div>
            </section>

            {/* Video Grid */}
            {displayedVideos.length > 0 ? (
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
                {displayedVideos.map((video, index) => {
                  const metadata = getPlaylistMetadata(video);
                  const thumbnailUrl =
                    video.snippet?.thumbnails?.medium?.url ||
                    video.snippet?.thumbnails?.default?.url ||
                    '';
                  const durationSeconds = getVideoDurationSeconds(video);
                  const durationLabel = formatVideoDuration(durationSeconds);
                  const unavailable = isVideoUnavailable(video);
                  const duplicate = Boolean(
                    metadata.videoId && duplicateVideoIds.has(metadata.videoId)
                  );

                  return (
                    <article
                      key={`${video.id || metadata.videoId || 'item'}-${index}`}
                      className="flex h-full flex-col overflow-hidden rounded-xl border border-suite-hairline bg-suite-surface transition-colors hover:border-suite-strong"
                    >
                      <button
                        type="button"
                        onClick={() => setSelectedVideo(video)}
                        aria-label={`Open video details and transcript for ${metadata.title}`}
                        className="group relative block aspect-video w-full overflow-hidden border-b border-suite-hairline bg-suite-canvas text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-signal"
                      >
                        {thumbnailUrl ? (
                          <img
                            src={thumbnailUrl}
                            alt=""
                            loading="lazy"
                            decoding="async"
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-suite-canvas p-4 text-center">
                            <svg
                              className="h-8 w-8 text-ink-secondary/50"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="1.5"
                              aria-hidden="true"
                            >
                              <rect x="3" y="5" width="18" height="14" rx="2" />
                              <path d="M10 9l5 3-5 3V9z" />
                            </svg>
                            <span className="font-mono text-xs uppercase tracking-wider text-ink-secondary">
                              {unavailable ? 'Unavailable video' : 'No preview'}
                            </span>
                          </div>
                        )}

                        <div className="pointer-events-none absolute inset-0 bg-suite-canvas/0 transition-colors group-hover:bg-suite-canvas/45" />

                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover:opacity-100">
                          <span className="rounded-lg bg-signal px-3.5 py-1.5 font-display text-xs font-semibold uppercase tracking-wide text-suite-canvas">
                            Open Inspector
                          </span>
                        </div>

                        {durationLabel && (
                          <span className="pointer-events-none absolute bottom-2 right-2 rounded bg-suite-canvas/90 px-1.5 py-0.5 font-mono text-xs font-medium tabular-nums text-ink-primary">
                            {durationLabel}
                          </span>
                        )}

                        <div className="pointer-events-none absolute left-2 top-2 flex gap-1.5">
                          {duplicate && (
                            <span className="rounded border border-triage-warn/50 bg-suite-canvas/90 px-2 py-0.5 font-mono text-[11px] font-medium uppercase text-triage-warn">
                              Duplicate
                            </span>
                          )}
                          {unavailable && (
                            <span className="rounded border border-triage-remove/50 bg-suite-canvas/90 px-2 py-0.5 font-mono text-[11px] font-medium uppercase text-triage-remove">
                              Unavailable
                            </span>
                          )}
                        </div>
                      </button>

                      <div className="flex flex-1 flex-col justify-between p-4">
                        <div>
                          <h2
                            className="mb-1.5 font-display text-base font-semibold leading-snug text-ink-primary"
                            title={metadata.title}
                          >
                            <button
                              type="button"
                              onClick={() => setSelectedVideo(video)}
                              className="line-clamp-2 w-full rounded text-left transition-colors hover:text-signal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                            >
                              {renderHighlightedText(metadata.title)}
                            </button>
                          </h2>

                          <p className="mb-2.5 text-sm font-medium text-ink-secondary">
                            {metadata.uploader || 'Uploader unknown'}
                          </p>

                          {metadata.description && (
                            <p className="mb-4 line-clamp-3 text-xs leading-relaxed text-ink-secondary/90">
                              {renderHighlightedText(metadata.description)}
                            </p>
                          )}
                        </div>

                        <div className="mt-auto flex items-center justify-between gap-2 border-t border-suite-hairline pt-3">
                          <span className="truncate rounded border border-suite-hairline bg-suite-canvas px-2 py-1 font-mono text-[11px] text-ink-secondary">
                            {metadata.videoId || 'Unavailable entry'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setSelectedVideo(video)}
                            className="min-h-[44px] shrink-0 rounded-md px-2.5 py-1.5 text-xs font-semibold uppercase tracking-wide text-signal transition-colors hover:bg-suite-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                          >
                            Transcript →
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            ) : (
              <div className="rounded-xl border border-suite-hairline bg-suite-surface p-10 text-center">
                <p className="font-display text-xl font-semibold text-ink-primary">
                  No loaded videos match{' '}
                  {trimmedSearch ? `"${trimmedSearch}"` : 'your current filter'}.
                </p>
                <p className="mt-2 text-sm text-ink-secondary">
                  Try clearing your search term or switching back to the All filter.
                </p>
                {(trimmedSearch || statusFilter !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      setStatusFilter('all');
                    }}
                    className="mt-4 min-h-[44px] rounded-lg border border-suite-hairline bg-suite-subtle px-4 py-2 text-sm font-medium text-ink-primary transition-colors hover:border-signal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                  >
                    Reset filters
                  </button>
                )}
              </div>
            )}

            {/* Pagination & Bounded Batch Loading Controls */}
            <div className="mt-10 flex flex-col items-center justify-center gap-3 sm:flex-row">
              {!reachedBoundedCap && (
                <button
                  type="button"
                  onClick={handleLoadMore}
                  disabled={isLoading || !nextPageToken}
                  className="min-h-[44px] w-full rounded-lg border border-suite-hairline bg-suite-subtle px-6 py-2.5 font-display text-sm font-semibold uppercase tracking-wide text-ink-primary transition-colors hover:border-ink-secondary hover:bg-suite-hairline disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal sm:w-auto"
                >
                  {isLoading
                    ? 'LOADING...'
                    : nextPageToken
                      ? 'LOAD MORE VIDEOS'
                      : 'END OF LIST'}
                </button>
              )}

              {nextPageToken && !reachedBoundedCap && (
                <button
                  type="button"
                  onClick={handleLoadUpTo250}
                  disabled={isLoading}
                  className="min-h-[44px] w-full rounded-lg border border-signal/50 bg-signal/15 px-6 py-2.5 font-display text-sm font-semibold uppercase tracking-wide text-signal transition-colors hover:bg-signal hover:text-suite-canvas disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal sm:w-auto"
                >
                  Load up to {MAX_BOUNDED_ITEMS}
                </button>
              )}

              {isLoading && (
                <button
                  type="button"
                  onClick={handleCancelLoading}
                  className="min-h-[44px] w-full rounded-lg border border-triage-remove/50 bg-triage-remove/15 px-5 py-2.5 text-sm font-medium text-triage-remove transition-colors hover:bg-triage-remove/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal sm:w-auto"
                >
                  Cancel
                </button>
              )}

              {reachedBoundedCap && (
                <div className="flex flex-col items-center gap-2 text-center sm:flex-row sm:gap-4">
                  <span className="rounded-lg border border-suite-hairline bg-suite-surface px-4 py-2.5 font-mono text-xs text-ink-secondary">
                    Free public search capped at {MAX_BOUNDED_ITEMS} videos
                  </span>
                  <a
                    href="/#waitlist"
                    className="inline-flex min-h-[44px] items-center rounded-lg bg-signal px-4 py-2.5 text-sm font-semibold text-suite-canvas transition-colors hover:bg-signal-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                  >
                    Import full playlist →
                  </a>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {selectedVideo && (
        <VideoModal video={selectedVideo} onClose={() => setSelectedVideo(null)} />
      )}
    </Layout>
  );
}

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import escapeRegExp from '../lib/escapeRegExp';
import { getPlaylistMetadata } from '../lib/playlistMetadata';
import { formatVideoDuration, getVideoDurationSeconds } from '../lib/playlistStats';

function getFocusableElements(container) {
  if (!container) return [];
  return Array.from(
    container.querySelectorAll(
      'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])'
    )
  ).filter((el) => !el.hasAttribute('aria-hidden'));
}

export default function VideoModal({ video, onClose }) {
  const metadata = getPlaylistMetadata(video);
  const durationSeconds = getVideoDurationSeconds(video);
  const formattedDuration = formatVideoDuration(durationSeconds);
  const titleId = useId();
  const searchInputId = useId();
  const dialogRef = useRef(null);
  const closeButtonRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [transcript, setTranscript] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [transcriptStatus, setTranscriptStatus] = useState(null);
  const [search, setSearch] = useState('');
  const [seekSeconds, setSeekSeconds] = useState(null);
  const [seekCount, setSeekCount] = useState(0);

  // Body scroll lock, Escape to close, focus trap, and focus restoration.
  useEffect(() => {
    if (!video) return undefined;

    const previouslyFocused =
      typeof document !== 'undefined' ? document.activeElement : null;
    const previousOverflow =
      typeof document !== 'undefined' ? document.body.style.overflow : '';

    if (typeof document !== 'undefined') {
      document.body.style.overflow = 'hidden';
    }

    closeButtonRef.current?.focus();

    const handleKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onCloseRef.current?.();
        return;
      }

      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = getFocusableElements(dialogRef.current);
        if (focusable.length === 0) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];

        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      if (typeof document !== 'undefined') {
        document.body.style.overflow = previousOverflow;
      }
      if (
        previouslyFocused &&
        typeof previouslyFocused.focus === 'function' &&
        previouslyFocused.isConnected !== false
      ) {
        previouslyFocused.focus();
      }
    };
  }, [video]);

  // Fetch transcript with AbortController cancellation on video change or unmount.
  useEffect(() => {
    if (!video) return undefined;

    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setTranscript([]);
    setTranscriptStatus(null);
    setSearch('');
    setSeekSeconds(null);
    setSeekCount(0);

    if (!metadata.videoId) {
      setLoading(false);
      setTranscriptStatus({
        status: 'unavailable',
        message: 'No video ID is available for this entry.',
      });
      return () => controller.abort();
    }

    (async () => {
      try {
        const res = await fetch(
          `/api/transcript?videoId=${encodeURIComponent(metadata.videoId)}`,
          { signal: controller.signal }
        );
        const data = await res.json().catch(() => ({}));
        if (controller.signal.aborted) return;

        if (!res.ok) {
          throw new Error(data.message || data.error || 'Transcript lookup failed');
        }

        if (Array.isArray(data)) {
          setTranscript(data);
          setTranscriptStatus({
            status: data.length > 0 ? 'ready' : 'unavailable',
            source: 'youtube-transcript',
            message:
              data.length > 0
                ? 'Public captions loaded. Click any line to seek.'
                : 'No transcript lines were returned.',
          });
          return;
        }

        setTranscript(data.transcript || []);
        setTranscriptStatus({
          status: data.status,
          source: data.source,
          message:
            data.status === 'ready'
              ? `${data.message || 'Public captions loaded.'} Click any line to seek.`
              : data.message,
        });
      } catch (fetchError) {
        if (controller.signal.aborted) return;
        setError(fetchError.message);
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    })();

    return () => controller.abort();
  }, [video, metadata.videoId]);

  const trimmedSearch = search.trim();
  const normalizedSearch = trimmedSearch.toLowerCase();

  const highlightRegex = useMemo(() => {
    if (!trimmedSearch) return null;
    return new RegExp(`(${escapeRegExp(trimmedSearch)})`, 'gi');
  }, [trimmedSearch]);

  const filteredTranscript = useMemo(() => {
    if (!normalizedSearch) return transcript;
    return transcript.filter((line) =>
      line.text.toLowerCase().includes(normalizedSearch)
    );
  }, [transcript, normalizedSearch]);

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

  if (!video) return null;

  const iframeSrc = metadata.videoId
    ? seekSeconds !== null
      ? `https://www.youtube.com/embed/${encodeURIComponent(metadata.videoId)}?rel=0&start=${seekSeconds}&autoplay=1`
      : `https://www.youtube.com/embed/${encodeURIComponent(metadata.videoId)}?rel=0`
    : null;

  const handleSeek = (offset) => {
    const seconds = Math.max(0, Math.floor(Number(offset) || 0));
    setSeekSeconds(seconds);
    setSeekCount((prev) => prev + 1);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-suite-canvas/85 p-3 sm:p-6 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose?.();
        }
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative flex h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-suite-hairline bg-suite-surface text-ink-primary shadow-2xl"
      >
        {/* Top bar */}
        <div className="flex shrink-0 items-center justify-between gap-4 border-b border-suite-hairline bg-suite-surface px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-signal" aria-hidden="true" />
            <span className="truncate font-mono text-xs uppercase tracking-wider text-ink-secondary">
              Video Inspector {metadata.videoId ? `· ${metadata.videoId}` : '· Unavailable'}
            </span>
            {formattedDuration && (
              <span className="rounded border border-suite-hairline bg-suite-subtle px-2 py-0.5 font-mono text-xs text-ink-primary">
                {formattedDuration}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            {metadata.videoId && (
              <a
                href={`https://www.youtube.com/watch?v=${encodeURIComponent(metadata.videoId)}${seekSeconds !== null ? `&t=${seekSeconds}s` : ''}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center rounded-lg border border-suite-hairline bg-suite-subtle px-3 text-xs font-medium text-ink-primary transition-colors hover:border-ink-secondary hover:bg-suite-hairline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
              >
                YouTube ↗
              </a>
            )}
            <button
              ref={closeButtonRef}
              type="button"
              onClick={onClose}
              aria-label="Close video modal"
              className="inline-flex h-11 w-11 min-h-[44px] min-w-[44px] items-center justify-center rounded-lg border border-suite-hairline bg-suite-subtle text-ink-primary transition-colors hover:border-signal hover:bg-signal hover:text-suite-canvas focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal focus-visible:ring-offset-2 focus-visible:ring-offset-suite-surface"
            >
              <svg
                className="h-5 w-5"
                viewBox="0 0 20 20"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                aria-hidden="true"
              >
                <path strokeLinecap="round" d="M5 5l10 10M15 5L5 15" />
              </svg>
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Left: Video Player & Metadata */}
          <div className="h-[44%] w-full shrink-0 overflow-y-auto border-b border-suite-hairline bg-suite-canvas p-4 sm:p-6 md:h-auto md:w-1/2 md:min-h-0 md:shrink md:border-b-0 md:border-r">
            <div className="mb-4 aspect-video overflow-hidden rounded-lg border border-suite-hairline bg-suite-surface">
              {iframeSrc ? (
                <iframe
                  key={`${metadata.videoId}-${seekCount}`}
                  width="100%"
                  height="100%"
                  src={iframeSrc}
                  title={metadata.title || 'YouTube video player'}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="h-full w-full"
                />
              ) : (
                <div className="flex h-full w-full flex-col items-center justify-center gap-2 p-6 text-center">
                  <span className="rounded-full border border-triage-remove/40 bg-triage-remove/15 px-3 py-1 font-mono text-xs uppercase text-triage-remove">
                    Unavailable
                  </span>
                  <p className="text-sm text-ink-secondary">
                    This video is private or has been removed from YouTube.
                  </p>
                </div>
              )}
            </div>

            <h2
              id={titleId}
              className="mb-2 font-display text-xl font-bold leading-snug tracking-tight text-ink-primary sm:text-2xl"
            >
              {metadata.title}
            </h2>

            {metadata.uploader && (
              <p className="mb-3 text-sm font-medium text-ink-primary/90">
                {metadata.uploader}
              </p>
            )}

            <div className="mb-4 flex flex-wrap gap-2 font-mono text-xs text-ink-secondary">
              <span className="rounded-md border border-suite-hairline bg-suite-surface px-2.5 py-1">
                Published:{' '}
                {metadata.publishedAt
                  ? new Date(metadata.publishedAt).toLocaleDateString()
                  : 'Unknown'}
              </span>
              <span className="rounded-md border border-suite-hairline bg-suite-surface px-2.5 py-1">
                Added:{' '}
                {metadata.addedAt
                  ? new Date(metadata.addedAt).toLocaleDateString()
                  : 'Unknown'}
              </span>
              {seekSeconds !== null && (
                <span className="rounded-md border border-signal/50 bg-signal/15 px-2.5 py-1 text-signal">
                  Playing from {formatVideoDuration(seekSeconds) || '0:00'}
                </span>
              )}
            </div>

            {metadata.description ? (
              <div className="rounded-lg border border-suite-hairline bg-suite-surface p-4">
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-ink-secondary">
                  {metadata.description}
                </p>
              </div>
            ) : (
              <p className="text-sm italic text-ink-secondary">No description available.</p>
            )}
          </div>

          {/* Right: Transcript Search & Click-to-Seek */}
          <div className="flex min-h-0 flex-1 flex-col bg-suite-surface md:w-1/2">
            <div className="shrink-0 border-b border-suite-hairline p-4 sm:p-6">
              <div className="mb-3 flex items-center justify-between gap-2">
                <h3 className="font-display text-lg font-semibold tracking-tight text-ink-primary">
                  Transcript Search
                </h3>
                <span
                  className={`rounded-md border px-2 py-0.5 font-mono text-[11px] uppercase tracking-wide ${
                    transcriptStatus?.source === 'openai'
                      ? 'border-triage-warn/40 bg-triage-warn/15 text-triage-warn'
                      : transcriptStatus?.status === 'ready'
                        ? 'border-triage-keep/40 bg-triage-keep/15 text-triage-keep'
                        : 'border-suite-hairline bg-suite-subtle text-ink-secondary'
                  }`}
                >
                  {transcriptStatus?.source === 'openai'
                    ? 'AI Fallback'
                    : transcriptStatus?.status === 'ready'
                      ? `${transcript.length} lines`
                      : 'Captions'}
                </span>
              </div>

              {!loading && transcriptStatus?.message && (
                <p className="mb-3 text-xs text-ink-secondary">
                  {transcriptStatus.message}
                </p>
              )}

              <div>
                <label htmlFor={searchInputId} className="sr-only">
                  Search inside video transcript
                </label>
                <input
                  id={searchInputId}
                  type="search"
                  placeholder="Search inside video transcript..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="min-h-[44px] w-full rounded-lg border border-suite-hairline bg-suite-canvas px-3.5 py-2.5 text-sm text-ink-primary placeholder:text-ink-secondary transition-colors focus:border-signal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
                />
              </div>
            </div>

            <div className="min-h-0 flex-1 space-y-1.5 overflow-y-auto p-4 sm:p-6">
              {loading && (
                <div
                  role="status"
                  className="flex items-center justify-center gap-2 py-10 font-mono text-xs uppercase tracking-wider text-ink-secondary"
                >
                  <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-signal" />
                  Fetching transcript...
                </div>
              )}

              {error && (
                <div
                  role="alert"
                  className="rounded-lg border border-triage-remove/40 bg-triage-remove/10 p-5 text-center"
                >
                  <p className="mb-1 text-sm font-semibold text-triage-remove">
                    Transcript Unavailable
                  </p>
                  <p className="text-xs text-ink-secondary">{error}</p>
                </div>
              )}

              {!loading && !error && transcript.length === 0 && transcriptStatus && (
                <div className="rounded-lg border border-suite-hairline bg-suite-canvas p-6 text-center">
                  <p className="mb-1.5 text-sm font-semibold text-ink-primary">
                    {transcriptStatus.status === 'fallback_unconfigured'
                      ? 'No Public Captions Available'
                      : 'Transcript Unavailable'}
                  </p>
                  <p className="text-xs leading-relaxed text-ink-secondary">
                    {transcriptStatus.message ||
                      'No searchable transcript could be loaded for this video.'}
                  </p>
                </div>
              )}

              {!loading &&
                !error &&
                transcript.length > 0 &&
                (filteredTranscript.length > 0 ? (
                  filteredTranscript.map((line, index) => {
                    const timestamp = formatVideoDuration(line.offset) || '0:00';
                    const isActive = seekSeconds !== null && seekSeconds === line.offset;

                    return (
                      <button
                        key={`${line.offset}-${index}`}
                        type="button"
                        onClick={() => handleSeek(line.offset)}
                        aria-label={`Seek to ${timestamp}: ${line.text}`}
                        className={`group flex w-full items-start gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal ${
                          isActive
                            ? 'border-signal/60 bg-suite-subtle'
                            : 'border-transparent hover:border-suite-hairline hover:bg-suite-subtle'
                        }`}
                      >
                        <span
                          className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 font-mono text-xs tabular-nums transition-colors ${
                            isActive
                              ? 'bg-signal font-semibold text-suite-canvas'
                              : 'bg-suite-canvas text-ink-secondary group-hover:text-signal'
                          }`}
                        >
                          {timestamp}
                        </span>
                        <span className="text-sm leading-relaxed text-ink-primary/95">
                          {renderHighlightedText(line.text)}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <div className="rounded-lg border border-suite-hairline bg-suite-canvas p-6 text-center text-sm text-ink-secondary">
                    No transcript lines match &ldquo;{trimmedSearch}&rdquo;.
                  </div>
                ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

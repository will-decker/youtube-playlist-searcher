import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import HeroBroadcastBackdrop from './HeroBroadcastBackdrop';
import HeroPvmMonitor from './HeroPvmMonitor';

const PREVIEW_ITEMS = [
  {
    index: 14,
    total: 612,
    progressPct: 18,
    title: 'Design Systems 101',
    subtitle: 'Component Tokens & Multi-Theme Architecture',
    duration: '14:20',
    thumbnail: '/images/hero/design-systems.jpg',
    evidenceTone: 'warning',
    evidenceText: 'Possibly outdated — Check current docs',
    channel: 'PixelCraft',
    saved: 'Saved 2 years ago',
    views: '234K views',
    defaultDecision: 'keep',
  },
  {
    index: 15,
    total: 612,
    progressPct: 36,
    title: 'Postgres Indexing',
    subtitle: 'Composite B-Trees & Query Plans Explained',
    duration: '22:08',
    thumbnail: '/images/hero/postgres-indexing.jpg',
    evidenceTone: 'keep',
    evidenceText: 'Evergreen fundamentals — Matches criteria',
    channel: 'QueryLab',
    saved: 'Saved 8 months ago',
    views: '118K views',
    defaultDecision: 'keep',
  },
  {
    index: 16,
    total: 612,
    progressPct: 54,
    title: 'Color Grading Timeline',
    subtitle: 'Duplicate video ID already saved at position #4',
    duration: '09:45',
    thumbnail: '/images/hero/timeline-workflow.jpg',
    evidenceTone: 'remove',
    evidenceText: 'Duplicate entry — Already kept earlier',
    channel: 'FrameCraft',
    saved: 'Saved 2 years ago',
    views: '92K views',
    defaultDecision: 'remove',
  },
];

export default function Hero() {
  const [itemIndex, setItemIndex] = useState(0);
  const [decisions, setDecisions] = useState({ 0: 'keep' });
  const [pulseSignal, setPulseSignal] = useState({ seq: 0, tone: 'vermilion' });

  const sectionRef = useRef(null);
  const deckStageRef = useRef(null);
  const cardFrontRef = useRef(null);
  const cardBack1Ref = useRef(null);
  const cardBack2Ref = useRef(null);
  const sheenRef = useRef(null);

  const heroPointerRef = useRef({ x: 0.74, y: 0.48 });
  const monitorPointerRef = useRef({ x: 0.5, y: 0.5, active: false });
  const tiltTargetRef = useRef({ rx: 0, ry: 0, sx: 50, active: false });
  const advanceTimerRef = useRef(null);

  const current = PREVIEW_ITEMS[itemIndex];
  const activeDecision = decisions[itemIndex] || current.defaultDecision;

  useEffect(() => {
    return () => {
      if (advanceTimerRef.current) {
        window.clearTimeout(advanceTimerRef.current);
      }
    };
  }, []);

  // Smooth spring-damped 3D tilt for the stacked Focus Triage deck (desktop fine pointer only)
  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const finePointerQuery = window.matchMedia('(pointer: fine)');
    if (motionQuery.matches || !finePointerQuery.matches) return undefined;

    let rafId = 0;
    const currentTilt = { rx: 0, ry: 0, sx: 50 };

    const tick = () => {
      rafId = 0;
      const target = tiltTargetRef.current;
      const ease = 0.14;
      currentTilt.rx += (target.rx - currentTilt.rx) * ease;
      currentTilt.ry += (target.ry - currentTilt.ry) * ease;
      currentTilt.sx += (target.sx - currentTilt.sx) * ease;

      const front = cardFrontRef.current;
      if (front) {
        front.style.transform = `perspective(1100px) rotateX(${currentTilt.rx.toFixed(3)}deg) rotateY(${currentTilt.ry.toFixed(3)}deg)`;
      }
      const back1 = cardBack1Ref.current;
      if (back1) {
        back1.style.transform = `translate3d(${(-currentTilt.ry * 1.15).toFixed(2)}px, ${(currentTilt.rx * 0.9).toFixed(2)}px, 0)`;
      }
      const back2 = cardBack2Ref.current;
      if (back2) {
        back2.style.transform = `translate3d(${(-currentTilt.ry * 2.1).toFixed(2)}px, ${(currentTilt.rx * 1.65).toFixed(2)}px, 0)`;
      }
      const sheen = sheenRef.current;
      if (sheen) {
        sheen.style.opacity = target.active ? '1' : '0';
        sheen.style.background = `linear-gradient(90deg, transparent ${Math.max(0, currentTilt.sx - 28).toFixed(1)}%, rgba(255, 255, 255, 0.24) ${currentTilt.sx.toFixed(1)}%, transparent ${Math.min(100, currentTilt.sx + 28).toFixed(1)}%)`;
      }

      const settled =
        !target.active &&
        Math.abs(currentTilt.rx) < 0.02 &&
        Math.abs(currentTilt.ry) < 0.02;

      if (!settled) {
        rafId = window.requestAnimationFrame(tick);
      } else if (front) {
        front.style.transform = '';
        if (back1) back1.style.transform = '';
        if (back2) back2.style.transform = '';
      }
    };

    const wakeTilt = () => {
      if (!rafId) rafId = window.requestAnimationFrame(tick);
    };

    const stage = deckStageRef.current;
    if (!stage) return undefined;

    const handleMove = (event) => {
      const rect = stage.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const nx = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width));
      const ny = Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height));
      tiltTargetRef.current = {
        rx: (0.5 - ny) * 6.5,
        ry: (nx - 0.5) * 7.5,
        sx: nx * 100,
        active: true,
      };
      monitorPointerRef.current = { x: nx, y: ny, active: true };
      wakeTilt();
    };

    const handleLeave = () => {
      tiltTargetRef.current = { rx: 0, ry: 0, sx: 50, active: false };
      monitorPointerRef.current = { x: 0.5, y: 0.5, active: false };
      wakeTilt();
    };

    stage.addEventListener('pointermove', handleMove, { passive: true });
    stage.addEventListener('pointerleave', handleLeave, { passive: true });

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      stage.removeEventListener('pointermove', handleMove);
      stage.removeEventListener('pointerleave', handleLeave);
    };
  }, []);

  const handleHeroPointerMove = useCallback((event) => {
    const section = sectionRef.current;
    if (!section) return;
    const rect = section.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    heroPointerRef.current = {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  }, []);

  const handleHeroPointerLeave = useCallback(() => {
    heroPointerRef.current = { x: 0.74, y: 0.48 };
  }, []);

  const triggerPulse = useCallback((tone) => {
    setPulseSignal((prev) => ({ seq: prev.seq + 1, tone }));
  }, []);

  const handleSelectIndex = useCallback(
    (nextIndex) => {
      if (advanceTimerRef.current) {
        window.clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = null;
      }
      setItemIndex(nextIndex);
      triggerPulse('vermilion');
    },
    [triggerPulse],
  );

  const handleCycleItem = useCallback(() => {
    handleSelectIndex((itemIndex + 1) % PREVIEW_ITEMS.length);
  }, [handleSelectIndex, itemIndex]);

  const handleDecision = useCallback(
    (decision) => {
      if (advanceTimerRef.current) {
        window.clearTimeout(advanceTimerRef.current);
        advanceTimerRef.current = null;
      }
      setDecisions((prev) => ({ ...prev, [itemIndex]: decision }));
      triggerPulse(decision);

      // Advance smoothly to the next card like the live Focus Triage workflow
      advanceTimerRef.current = window.setTimeout(() => {
        setItemIndex((prev) => (prev + 1) % PREVIEW_ITEMS.length);
        advanceTimerRef.current = null;
      }, 360);
    },
    [itemIndex, triggerPulse],
  );

  const handleDeckKeyDown = useCallback(
    (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const key = event.key.toLowerCase();
      if (key === 'k') {
        event.preventDefault();
        handleDecision('keep');
      } else if (key === 'l') {
        event.preventDefault();
        handleDecision('later');
      } else if (key === 'r') {
        event.preventDefault();
        handleDecision('remove');
      } else if (key === 'arrowright') {
        event.preventDefault();
        handleCycleItem();
      }
    },
    [handleCycleItem, handleDecision],
  );

  return (
    <section
      ref={sectionRef}
      onPointerMove={handleHeroPointerMove}
      onPointerLeave={handleHeroPointerLeave}
      className="relative overflow-hidden border-b border-[#2A2E37] bg-[#111214]"
    >
      <HeroBroadcastBackdrop
        pointerRef={heroPointerRef}
        pulseSignal={pulseSignal}
      />

      <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left editorial column */}
          <div className="lg:col-span-6 flex flex-col items-start text-left">
            <h1 className="font-display font-bold text-4xl sm:text-5xl lg:text-[3.5rem] leading-[1.05] tracking-[-0.03em] text-[#F5F7FA] mb-6">
              Tame 600-video YouTube playlists in minutes.
            </h1>

            <p className="text-base sm:text-lg text-[#B4BCCB] leading-relaxed max-w-[46ch] mb-9">
              Search every saved video, visually triage what stays with quoted
              AI evidence, and copy your clean list to a new private YouTube
              playlist.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 w-full sm:w-auto">
              <Link
                href="/search"
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-lg bg-[#FF4F1F] hover:bg-[#E64519] text-[#111214] font-sans font-semibold text-sm sm:text-base transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] focus-visible:ring-offset-2 focus-visible:ring-offset-[#111214]"
              >
                <span>Try Free Playlist Search</span>
                <svg
                  viewBox="0 0 16 16"
                  fill="none"
                  className="w-4 h-4"
                  aria-hidden="true"
                >
                  <path
                    d="M3.5 8h9m0 0-3.5-3.5M12.5 8 9 11.5"
                    stroke="currentColor"
                    strokeWidth="1.75"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </Link>

              <a
                href="#waitlist"
                className="inline-flex items-center justify-center min-h-[48px] px-6 py-3 rounded-lg bg-[#191B1F]/90 hover:bg-[#232730] text-[#F5F7FA] font-sans font-semibold text-sm sm:text-base border border-[#2A2E37] hover:border-[#3A404D] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] focus-visible:ring-offset-2 focus-visible:ring-offset-[#111214]"
              >
                Join Early Access
              </a>
            </div>

            <div className="mt-9 pt-6 border-t border-[#22262E] w-full max-w-lg flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#9AA3B2]">
              <span className="inline-flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#22C55E]" aria-hidden="true" />
                Read-only by default
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#38BDF8]" aria-hidden="true" />
                Source never edited
              </span>
              <span className="inline-flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#9AA3B2]" aria-hidden="true" />
                One-click data delete
              </span>
            </div>
          </div>

          {/* Right 3D stacked Focus Triage preview monitor */}
          <div className="lg:col-span-6">
            <div
              ref={deckStageRef}
              onKeyDown={handleDeckKeyDown}
              className="relative pb-5"
            >
              {/* Receding stacked deck depth cards (representing remaining queued videos) */}
              <div
                ref={cardBack2Ref}
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-7 bottom-0 h-10 rounded-xl bg-[#13151A] border border-[#22262E] will-change-transform"
              />
              <div
                ref={cardBack1Ref}
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-3.5 bottom-2.5 h-10 rounded-xl bg-[#16181D] border border-[#2A2E37] will-change-transform"
              />

              {/* Active Focus Triage broadcast monitor card */}
              <div
                ref={cardFrontRef}
                aria-label="Focus Triage interactive preview"
                className="relative bg-[#191B1F] border border-[#2A2E37] rounded-xl overflow-hidden will-change-transform"
              >
                {/* Specular pointer-tracking top edge glint */}
                <div
                  ref={sheenRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 h-px z-20 opacity-0 transition-opacity duration-200"
                />

                {/* Monitor telemetry top bar */}
                <div className="px-4 pt-3.5 pb-3 border-b border-[#22262E] bg-[#16181D]">
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full bg-[#FF4F1F] shrink-0"
                        aria-hidden="true"
                      />
                      <span className="font-mono text-[11px] uppercase tracking-[0.08em] tabular-nums text-[#B4BCCB] whitespace-nowrap">
                        <span className="sm:hidden">
                          TRIAGE {current.index}/{current.total}
                        </span>
                        <span className="hidden sm:inline">
                          FOCUS TRIAGE // {current.index} OF {current.total}
                        </span>
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      {PREVIEW_ITEMS.map((item, idx) => (
                        <button
                          key={item.index}
                          type="button"
                          onClick={() => handleSelectIndex(idx)}
                          aria-label={`Preview video ${item.index}: ${item.title}`}
                          aria-current={idx === itemIndex ? 'true' : undefined}
                          className={`inline-flex items-center justify-center min-w-[32px] min-h-[36px] sm:min-h-[32px] px-1.5 rounded font-mono text-[11px] tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] ${
                            idx === itemIndex
                              ? 'bg-[#2B1611] text-[#FF784F] border border-[#FF4F1F]/40'
                              : 'text-[#9AA3B2] hover:text-[#F5F7FA] hover:bg-[#232730]'
                          }`}
                        >
                          #{item.index}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={handleCycleItem}
                        className="inline-flex items-center gap-1 min-h-[44px] sm:min-h-[32px] -my-1.5 sm:my-0 px-2.5 rounded text-[11px] font-mono text-[#B4BCCB] hover:text-[#F5F7FA] hover:bg-[#232730] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
                        aria-label="Preview next video in Focus Triage demo"
                      >
                        <span>Next</span>
                        <svg
                          viewBox="0 0 12 12"
                          className="w-2.5 h-2.5 fill-current"
                          aria-hidden="true"
                        >
                          <polygon points="2.5,1.5 10,6 2.5,10.5" />
                        </svg>
                      </button>
                    </div>
                  </div>

                  {/* Interactive playhead scrubber */}
                  <div className="relative h-1.5 w-full rounded-full bg-[#22262E]">
                    <div
                      className="h-full rounded-full bg-[#FF4F1F] transition-[width] duration-300 ease-out"
                      style={{ width: `${current.progressPct}%` }}
                    />
                    <span
                      className="absolute top-1/2 -translate-y-1/2 w-1 h-3 rounded-sm bg-[#FF4F1F] transition-[left] duration-300 ease-out"
                      style={{ left: `calc(${current.progressPct}% - 2px)` }}
                      aria-hidden="true"
                    />
                  </div>
                </div>

                {/* Deck body */}
                <div className="p-4 sm:p-5 space-y-4">
                  {/* 16:9 WebGL2 PVM Broadcast Monitor with NB3 Generated Thumbnails */}
                  <HeroPvmMonitor
                    items={PREVIEW_ITEMS}
                    activeIndex={itemIndex}
                    flashSignal={pulseSignal}
                    pointerLocalRef={monitorPointerRef}
                  />

                  {/* Quoted AI evidence callout */}
                  <div
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium border ${
                      current.evidenceTone === 'warning'
                        ? 'bg-[#2B200E] border-[#F59E0B]/40 text-[#FCD34D]'
                        : current.evidenceTone === 'keep'
                          ? 'bg-[#0F291E] border-[#22C55E]/40 text-[#86EFAC]'
                          : 'bg-[#2E131A] border-[#F43F5E]/40 text-[#FDA4AF]'
                    }`}
                  >
                    {current.evidenceTone === 'keep' ? (
                      <svg
                        viewBox="0 0 16 16"
                        fill="none"
                        className="w-3.5 h-3.5 shrink-0"
                        aria-hidden="true"
                      >
                        <path
                          d="M3.25 8.5 6.5 11.75 12.75 4.75"
                          stroke="currentColor"
                          strokeWidth="1.6"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    ) : (
                      <svg
                        viewBox="0 0 16 16"
                        fill="none"
                        className="w-3.5 h-3.5 shrink-0"
                        aria-hidden="true"
                      >
                        <path
                          d="M8 2.25 14 13H2L8 2.25Z"
                          stroke="currentColor"
                          strokeWidth="1.4"
                          strokeLinejoin="round"
                        />
                        <path
                          d="M8 6.5v3"
                          stroke="currentColor"
                          strokeWidth="1.4"
                          strokeLinecap="round"
                        />
                        <circle cx="8" cy="11.2" r="0.7" fill="currentColor" />
                      </svg>
                    )}
                    <span>{current.evidenceText}</span>
                  </div>

                  {/* Triage shortcut action dock */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      aria-pressed={activeDecision === 'keep'}
                      onClick={() => handleDecision('keep')}
                      className={`min-h-[44px] px-2.5 py-2 rounded-lg border text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] ${
                        activeDecision === 'keep'
                          ? 'bg-[#0F291E] border-[#22C55E]/70 text-[#86EFAC]'
                          : 'bg-[#16181D] border-[#2A2E37] text-[#B4BCCB] hover:border-[#22C55E]/50 hover:text-[#F5F7FA]'
                      }`}
                    >
                      <span>Keep</span>
                      <kbd className="font-mono text-[11px] opacity-80">[K]</kbd>
                    </button>

                    <button
                      type="button"
                      aria-pressed={activeDecision === 'later'}
                      onClick={() => handleDecision('later')}
                      className={`min-h-[44px] px-2.5 py-2 rounded-lg border text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] ${
                        activeDecision === 'later'
                          ? 'bg-[#0E2433] border-[#38BDF8]/70 text-[#7DD3FC]'
                          : 'bg-[#16181D] border-[#2A2E37] text-[#B4BCCB] hover:border-[#38BDF8]/50 hover:text-[#F5F7FA]'
                      }`}
                    >
                      <span>Later</span>
                      <kbd className="font-mono text-[11px] opacity-80">[L]</kbd>
                    </button>

                    <button
                      type="button"
                      aria-pressed={activeDecision === 'remove'}
                      onClick={() => handleDecision('remove')}
                      className={`min-h-[44px] px-2.5 py-2 rounded-lg border text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] ${
                        activeDecision === 'remove'
                          ? 'bg-[#2E131A] border-[#F43F5E]/70 text-[#FDA4AF]'
                          : 'bg-[#16181D] border-[#2A2E37] text-[#B4BCCB] hover:border-[#F43F5E]/50 hover:text-[#F5F7FA]'
                      }`}
                    >
                      <span>Remove</span>
                      <kbd className="font-mono text-[11px] opacity-80">[R]</kbd>
                    </button>
                  </div>
                </div>

                {/* Flush hairline telemetry footer (no nested card) */}
                <div
                  aria-live="polite"
                  className="px-4 sm:px-5 py-3 border-t border-[#22262E] bg-[#16181D] font-mono text-[11px] tabular-nums text-[#9AA3B2] flex flex-wrap items-center justify-between gap-2"
                >
                  <span>
                    {current.channel} &middot; {current.saved} &middot;{' '}
                    {current.views}
                  </span>
                  <span className="text-[#F5F7FA] uppercase">
                    Status: {activeDecision}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

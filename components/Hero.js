import { useState } from 'react';
import Link from 'next/link';

const PREVIEW_ITEMS = [
  {
    index: 14,
    total: 612,
    progressPct: 14,
    title: 'DESIGN SYSTEMS 101',
    subtitle: 'Component Tokens & Multi-Theme Architecture',
    duration: '14:20',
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
    progressPct: 16,
    title: 'POSTGRES INDEXING',
    subtitle: 'Composite B-Trees & Query Plans Explained',
    duration: '22:08',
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
    progressPct: 18,
    title: 'DUPLICATE UPLOAD',
    subtitle: 'Same video ID already saved at position #4',
    duration: '09:45',
    evidenceTone: 'remove',
    evidenceText: 'Duplicate entry — Already kept earlier',
    channel: 'PixelCraft',
    saved: 'Saved 2 years ago',
    views: '234K views',
    defaultDecision: 'remove',
  },
];

export default function Hero() {
  const [itemIndex, setItemIndex] = useState(0);
  const [decisions, setDecisions] = useState({ 0: 'keep' });

  const current = PREVIEW_ITEMS[itemIndex];
  const activeDecision = decisions[itemIndex] || current.defaultDecision;

  const handleDecision = (decision) => {
    setDecisions((prev) => ({ ...prev, [itemIndex]: decision }));
  };

  const handleCycleItem = () => {
    setItemIndex((prev) => (prev + 1) % PREVIEW_ITEMS.length);
  };

  return (
    <section className="relative border-b border-[#2A2E37] bg-[#111214]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 lg:py-24">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
          {/* Left editorial column */}
          <div className="lg:col-span-7 flex flex-col items-start text-left">
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#9AA3B2] mb-5">
              Playlist Management &amp; Curation
            </p>

            <h1 className="font-display font-bold text-4xl sm:text-5xl lg:text-[3.5rem] leading-[1.06] tracking-[-0.03em] text-[#F5F7FA] mb-6">
              Tame 600-video YouTube playlists in minutes.
            </h1>

            <p className="text-base sm:text-lg text-[#9AA3B2] leading-relaxed max-w-xl mb-9">
              Search every saved video, visually triage what stays with AI
              evidence, and copy your clean list to a new private YouTube
              playlist.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5 w-full sm:w-auto">
              <Link
                href="/search"
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-lg bg-[#FF4F1F] hover:bg-[#E64519] text-[#111214] font-sans font-semibold text-sm sm:text-base border border-[#FF6B42]/40 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] focus-visible:ring-offset-2 focus-visible:ring-offset-[#111214]"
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
                className="inline-flex items-center justify-center min-h-[48px] px-6 py-3 rounded-lg bg-[#191B1F] hover:bg-[#22262E] text-[#F5F7FA] font-sans font-semibold text-sm sm:text-base border border-[#2A2E37] hover:border-[#3A404D] transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] focus-visible:ring-offset-2 focus-visible:ring-offset-[#111214]"
              >
                Join Early Access
              </a>
            </div>

            <div className="mt-8 pt-6 border-t border-[#22262E] w-full max-w-xl">
              <p className="font-mono text-[11px] sm:text-xs uppercase tracking-[0.12em] text-[#9AA3B2]">
                READ-ONLY BY DEFAULT &middot; SOURCE NEVER EDITED &middot; ONE-CLICK DELETE
              </p>
            </div>
          </div>

          {/* Right inlaid Focus Triage preview */}
          <div className="lg:col-span-5">
            <div
              aria-label="Focus Triage workspace preview"
              className="bg-[#191B1F] border border-[#2A2E37] rounded-xl overflow-hidden"
            >
              {/* Monitor telemetry top bar */}
              <div className="px-4 pt-3.5 pb-3 border-b border-[#2A2E37] bg-[#16181D]">
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="font-mono text-[11px] uppercase tracking-[0.1em] text-[#9AA3B2]">
                    FOCUS TRIAGE // VIDEO {current.index} OF {current.total}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCycleItem}
                      className="inline-flex items-center gap-1 min-h-[44px] -my-2 px-2.5 rounded text-[11px] font-mono text-[#9AA3B2] hover:text-[#F5F7FA] hover:bg-[#22262E] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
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
                    <span
                      className="w-2 h-2 rounded-full bg-[#FF4F1F]"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                {/* Scrubber playhead */}
                <div className="relative h-1.5 w-full rounded-full bg-[#22262E]">
                  <div
                    className="h-full rounded-full bg-[#FF4F1F]"
                    style={{ width: `${current.progressPct}%` }}
                  />
                  <span
                    className="absolute top-1/2 -translate-y-1/2 w-1 h-3 rounded-sm bg-[#FF4F1F]"
                    style={{ left: `calc(${current.progressPct}% - 2px)` }}
                    aria-hidden="true"
                  />
                </div>
              </div>

              {/* Deck body */}
              <div className="p-4 sm:p-5 space-y-4">
                {/* 16:9 Editorial Video Monitor Frame */}
                <div className="relative aspect-video w-full rounded-lg overflow-hidden border border-[#2A2E37] bg-[#111214]">
                  <svg
                    viewBox="0 0 640 360"
                    className="w-full h-full block"
                    role="img"
                    aria-label={`${current.title} thumbnail preview`}
                  >
                    <defs>
                      <linearGradient id="studioBg" x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor="#1D2230" />
                        <stop offset="50%" stopColor="#171A22" />
                        <stop offset="100%" stopColor="#12141A" />
                      </linearGradient>
                    </defs>
                    <rect width="640" height="360" fill="url(#studioBg)" />
                    {/* Subtle editorial grid */}
                    <path
                      d="M0 90H640M0 180H640M0 270H640M160 0V360M320 0V360M480 0V360"
                      stroke="#2A2E37"
                      strokeOpacity="0.45"
                      strokeWidth="1"
                    />
                    {/* Decorative UI blocks representing design-system tutorial frame */}
                    <rect x="28" y="28" width="124" height="86" rx="8" fill="#191B1F" stroke="#2A2E37" />
                    <rect x="42" y="42" width="44" height="24" rx="4" fill="#FF4F1F" fillOpacity="0.9" />
                    <rect x="94" y="42" width="44" height="24" rx="4" fill="#38BDF8" fillOpacity="0.85" />
                    <rect x="42" y="76" width="96" height="10" rx="3" fill="#2A2E37" />
                    <rect x="42" y="92" width="64" height="8" rx="3" fill="#22262E" />

                    <rect x="488" y="34" width="124" height="96" rx="8" fill="#191B1F" stroke="#2A2E37" />
                    <circle cx="520" cy="68" r="14" fill="#22C55E" fillOpacity="0.85" />
                    <rect x="544" y="56" width="54" height="8" rx="3" fill="#9AA3B2" fillOpacity="0.5" />
                    <rect x="544" y="72" width="38" height="8" rx="3" fill="#2A2E37" />
                    <rect x="504" y="98" width="92" height="16" rx="4" fill="#22262E" />

                    <rect x="34" y="246" width="144" height="84" rx="8" fill="#191B1F" stroke="#2A2E37" />
                    <rect x="48" y="262" width="24" height="52" rx="3" fill="#2A2E37" />
                    <rect x="80" y="276" width="24" height="38" rx="3" fill="#38BDF8" fillOpacity="0.7" />
                    <rect x="112" y="268" width="24" height="46" rx="3" fill="#FF4F1F" fillOpacity="0.8" />
                    <rect x="144" y="284" width="20" height="30" rx="3" fill="#22C55E" fillOpacity="0.75" />

                    {/* Center video title card */}
                    <rect x="128" y="106" width="384" height="148" rx="10" fill="#111214" fillOpacity="0.88" stroke="#3A404D" />
                    <text
                      x="320"
                      y="172"
                      textAnchor="middle"
                      fill="#F5F7FA"
                      fontFamily="system-ui, -apple-system, sans-serif"
                      fontSize="30"
                      fontWeight="800"
                      letterSpacing="-0.5"
                    >
                      {current.title}
                    </text>
                    <text
                      x="320"
                      y="206"
                      textAnchor="middle"
                      fill="#9AA3B2"
                      fontFamily="system-ui, -apple-system, sans-serif"
                      fontSize="14"
                      fontWeight="500"
                    >
                      {current.subtitle}
                    </text>
                  </svg>

                  <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-[#111214]/90 border border-[#2A2E37] font-mono text-xs text-[#F5F7FA]">
                    {current.duration}
                  </span>
                </div>

                {/* Quoted AI evidence badge */}
                <div
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium border ${
                    current.evidenceTone === 'warning'
                      ? 'bg-[#2B200E] border-[#F59E0B]/40 text-[#FCD34D]'
                      : current.evidenceTone === 'keep'
                        ? 'bg-[#0F291E] border-[#22C55E]/40 text-[#86EFAC]'
                        : 'bg-[#2E131A] border-[#F43F5E]/40 text-[#FDA4AF]'
                  }`}
                >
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
                  <span>{current.evidenceText}</span>
                </div>

                {/* Triage shortcut buttons */}
                <div className="grid grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    aria-pressed={activeDecision === 'keep'}
                    onClick={() => handleDecision('keep')}
                    className={`min-h-[44px] px-2.5 py-2 rounded-lg border text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] ${
                      activeDecision === 'keep'
                        ? 'bg-[#0F291E] border-[#22C55E]/70 text-[#86EFAC]'
                        : 'bg-[#16181D] border-[#2A2E37] text-[#9AA3B2] hover:border-[#22C55E]/45 hover:text-[#F5F7FA]'
                    }`}
                  >
                    <span>Keep</span>
                    <kbd className="font-mono text-[11px] opacity-80">[K]</kbd>
                  </button>

                  <button
                    type="button"
                    aria-pressed={activeDecision === 'later'}
                    onClick={() => handleDecision('later')}
                    className={`min-h-[44px] px-2.5 py-2 rounded-lg border text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] ${
                      activeDecision === 'later'
                        ? 'bg-[#0E2433] border-[#38BDF8]/70 text-[#7DD3FC]'
                        : 'bg-[#16181D] border-[#2A2E37] text-[#9AA3B2] hover:border-[#38BDF8]/45 hover:text-[#F5F7FA]'
                    }`}
                  >
                    <span>Later</span>
                    <kbd className="font-mono text-[11px] opacity-80">[L]</kbd>
                  </button>

                  <button
                    type="button"
                    aria-pressed={activeDecision === 'remove'}
                    onClick={() => handleDecision('remove')}
                    className={`min-h-[44px] px-2.5 py-2 rounded-lg border text-xs sm:text-sm font-medium flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] ${
                      activeDecision === 'remove'
                        ? 'bg-[#2E131A] border-[#F43F5E]/70 text-[#FDA4AF]'
                        : 'bg-[#16181D] border-[#2A2E37] text-[#9AA3B2] hover:border-[#F43F5E]/45 hover:text-[#F5F7FA]'
                    }`}
                  >
                    <span>Remove</span>
                    <kbd className="font-mono text-[11px] opacity-80">[R]</kbd>
                  </button>
                </div>

                {/* Metadata footer */}
                <div className="px-3 py-2.5 rounded-lg bg-[#16181D] border border-[#22262E] font-mono text-[11px] text-[#9AA3B2] flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Channel: {current.channel} &middot; {current.saved} &middot;{' '}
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

import Link from 'next/link';

export default function FeatureGrid() {
  return (
    <section
      id="features"
      className="border-b border-[#2A2E37] bg-[#111214] py-16 sm:py-20 lg:py-24"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-12">
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#FF784F] mb-3">
            Built For Real Playlists
          </p>
          <h2 className="font-display font-bold text-3xl sm:text-4xl tracking-[-0.025em] text-[#F5F7FA] mb-4">
            Every tool you need to audit, triage, and preserve a curated library.
          </h2>
          <p className="text-base text-[#9AA3B2] leading-relaxed">
            No gimmicks or unsupported YouTube hacks. Every workflow below is
            designed around real YouTube API boundaries and reversible steps.
          </p>
        </div>

        {/* Asymmetric editorial bento layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* 1. Focus Triage + Keyboard Shortcuts (7 cols) */}
          <article className="lg:col-span-7 bg-[#191B1F] border border-[#2A2E37] rounded-xl p-6 sm:p-7 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center justify-between gap-3 mb-4">
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#9AA3B2]">
                  Focus Triage Deck
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-[#22262E] border border-[#2A2E37] font-mono text-[11px] text-[#F5F7FA]">
                  Keyboard-First
                </span>
              </div>
              <h3 className="font-display font-bold text-xl sm:text-2xl text-[#F5F7FA] tracking-[-0.02em] mb-2.5">
                Visual Focus Triage with Keyboard Shortcuts
              </h3>
              <p className="text-sm sm:text-base text-[#9AA3B2] leading-relaxed">
                Step through hundreds of saved videos one frame at a time instead
                of wrestling with endless YouTube scrollbars. Decisions save
                immediately to your snapshot so you can pause and resume any time.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-4 border-t border-[#22262E]">
              <div className="rounded-lg bg-[#0F291E] border border-[#22C55E]/35 px-3 py-2.5 flex items-center justify-between">
                <span className="text-xs font-medium text-[#86EFAC]">Keep</span>
                <kbd className="font-mono text-xs text-[#86EFAC]">K</kbd>
              </div>
              <div className="rounded-lg bg-[#0E2433] border border-[#38BDF8]/35 px-3 py-2.5 flex items-center justify-between">
                <span className="text-xs font-medium text-[#7DD3FC]">Later</span>
                <kbd className="font-mono text-xs text-[#7DD3FC]">L</kbd>
              </div>
              <div className="rounded-lg bg-[#2E131A] border border-[#F43F5E]/35 px-3 py-2.5 flex items-center justify-between">
                <span className="text-xs font-medium text-[#FDA4AF]">Remove</span>
                <kbd className="font-mono text-xs text-[#FDA4AF]">R</kbd>
              </div>
            </div>
          </article>

          {/* 2. Free Public Search & Stats (5 cols) */}
          <article className="lg:col-span-5 bg-[#191B1F] border border-[#2A2E37] rounded-xl p-6 sm:p-7 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center justify-between gap-3 mb-4">
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#9AA3B2]">
                  No Sign-In Needed
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-[#0F291E] border border-[#22C55E]/35 font-mono text-[11px] text-[#86EFAC]">
                  Free Now
                </span>
              </div>
              <h3 className="font-display font-bold text-xl sm:text-2xl text-[#F5F7FA] tracking-[-0.02em] mb-2.5">
                Free Public Search &amp; Playlist Stats
              </h3>
              <p className="text-sm sm:text-base text-[#9AA3B2] leading-relaxed">
                Paste any public YouTube playlist URL to search titles,
                descriptions, uploaders, and transcripts. Inspect total runtime,
                sort by duration, and export filtered results to CSV or Markdown.
              </p>
            </div>

            <div className="pt-4 border-t border-[#22262E]">
              <Link
                href="/search"
                className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-semibold text-[#FF784F] hover:text-[#FF4F1F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] rounded px-1 -ml-1"
              >
                <span>Open Free Playlist Search</span>
                <span aria-hidden="true">&rarr;</span>
              </Link>
            </div>
          </article>

          {/* 3. Duplicate & Unavailable Detection (5 cols) */}
          <article className="lg:col-span-5 bg-[#191B1F] border border-[#2A2E37] rounded-xl p-6 sm:p-7 flex flex-col justify-between gap-6">
            <div>
              <span className="inline-block font-mono text-[11px] uppercase tracking-[0.12em] text-[#9AA3B2] mb-4">
                Playlist Hygiene
              </span>
              <h3 className="font-display font-bold text-xl sm:text-2xl text-[#F5F7FA] tracking-[-0.02em] mb-2.5">
                Duplicate &amp; Unavailable Detection
              </h3>
              <p className="text-sm sm:text-base text-[#9AA3B2] leading-relaxed">
                Long playlists quietly accumulate repeated saves and deleted or
                private videos. VidList Pro surfaces duplicate video IDs and
                unavailable entries automatically across your full list.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 pt-4 border-t border-[#22262E] font-mono text-[11px]">
              <span className="px-2.5 py-1 rounded bg-[#2B200E] border border-[#F59E0B]/35 text-[#FCD34D]">
                Duplicate video IDs
              </span>
              <span className="px-2.5 py-1 rounded bg-[#2E131A] border border-[#F43F5E]/35 text-[#FDA4AF]">
                Deleted / private rows
              </span>
            </div>
          </article>

          {/* 4. AI Criteria & Quoted Evidence (7 cols) */}
          <article className="lg:col-span-7 bg-[#191B1F] border border-[#2A2E37] rounded-xl p-6 sm:p-7 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center justify-between gap-3 mb-4">
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#9AA3B2]">
                  Human-In-The-Loop AI
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-[#22262E] border border-[#2A2E37] font-mono text-[11px] text-[#9AA3B2]">
                  Quoted Evidence
                </span>
              </div>
              <h3 className="font-display font-bold text-xl sm:text-2xl text-[#F5F7FA] tracking-[-0.02em] mb-2.5">
                AI Criteria Review with Quoted Evidence
              </h3>
              <p className="text-sm sm:text-base text-[#9AA3B2] leading-relaxed">
                Define plain-English criteria for what belongs in your playlist.
                AI scans batches and pairs every suggestion with exact quoted
                evidence from the video&apos;s title, channel, and metadata—never
                silently deleting anything on its own.
              </p>
            </div>

            <div className="rounded-lg bg-[#16181D] border border-[#22262E] px-4 py-3 font-mono text-xs text-[#9AA3B2]">
              <span className="text-[#F5F7FA]">Criteria:</span> &ldquo;Keep
              current design-system tutorials; flag outdated tool versions or
              duplicate intros.&rdquo;
            </div>
          </article>

          {/* 5. Safe Verified Copy to New Private Playlist (7 cols) */}
          <article className="lg:col-span-7 bg-[#191B1F] border border-[#2A2E37] rounded-xl p-6 sm:p-7 flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-center justify-between gap-3 mb-4">
                <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#9AA3B2]">
                  Non-Destructive Apply
                </span>
                <span className="px-2.5 py-0.5 rounded-md bg-[#0E2433] border border-[#38BDF8]/35 font-mono text-[11px] text-[#7DD3FC]">
                  Verified Copy
                </span>
              </div>
              <h3 className="font-display font-bold text-xl sm:text-2xl text-[#F5F7FA] tracking-[-0.02em] mb-2.5">
                Safe Verified Copy to a New Private Playlist
              </h3>
              <p className="text-sm sm:text-base text-[#9AA3B2] leading-relaxed">
                Before writing anything to YouTube, review an exact change plan
                with quota estimates. VidList Pro creates a brand-new private
                destination playlist, copies your kept videos in order, and
                verifies every entry—your source playlist is never edited.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-4 border-t border-[#22262E] font-mono text-[11px] text-[#9AA3B2]">
              <span>1. Preview plan &amp; quota</span>
              <span className="text-[#4B5363]">&rarr;</span>
              <span>2. Create private destination</span>
              <span className="text-[#4B5363]">&rarr;</span>
              <span className="text-[#86EFAC]">3. Verify copied items</span>
            </div>
          </article>

          {/* 6. Honest Privacy & One-Click Delete (5 cols) */}
          <article className="lg:col-span-5 bg-[#191B1F] border border-[#2A2E37] rounded-xl p-6 sm:p-7 flex flex-col justify-between gap-6">
            <div>
              <span className="inline-block font-mono text-[11px] uppercase tracking-[0.12em] text-[#9AA3B2] mb-4">
                Security &amp; Control
              </span>
              <h3 className="font-display font-bold text-xl sm:text-2xl text-[#F5F7FA] tracking-[-0.02em] mb-2.5">
                Honest Privacy &amp; One-Click Delete
              </h3>
              <p className="text-sm sm:text-base text-[#9AA3B2] leading-relaxed">
                Library sync uses read-only YouTube permissions by default and
                stores your snapshots in an isolated database so large imports
                can resume safely. Write scope is opt-in only when copying, and
                you can delete all saved data in one click.
              </p>
            </div>

            <div className="pt-4 border-t border-[#22262E] font-mono text-[11px] text-[#9AA3B2]">
              Read-only default &middot; Opt-in write scope &middot; Instant data wipe
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

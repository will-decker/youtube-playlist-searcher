import Link from 'next/link';

export default function FeatureGrid() {
  return (
    <section
      id="features"
      className="border-b border-suite-hairline bg-suite-canvas py-20 sm:py-24"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-12">
          <h2 className="font-display font-bold text-3xl sm:text-4xl tracking-[-0.025em] text-ink-primary mb-4">
            Every tool you need to audit, triage, and preserve a curated library.
          </h2>
          <p className="text-base text-ink-secondary leading-relaxed">
            No gimmicks or unsupported YouTube hacks. Every workflow below is
            built around real YouTube API boundaries and reversible steps.
          </p>
        </div>

        {/* Asymmetric editorial bento layout — zero eyebrow clutter, zero nested bordered boxes */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* 1. Focus Triage + Keyboard Shortcuts (7 cols) */}
          <article className="lg:col-span-7 bg-suite-surface border border-suite-hairline rounded-xl overflow-hidden flex flex-col justify-between">
            <div className="p-6 sm:p-7">
              <div className="flex items-start justify-between gap-3 mb-3">
                <h3 className="font-display font-bold text-xl sm:text-2xl text-ink-primary tracking-[-0.02em]">
                  Visual Focus Triage with Keyboard Shortcuts
                </h3>
                <span className="shrink-0 px-2.5 py-1 rounded-md bg-suite-elevated border border-suite-hairline font-mono text-[11px] text-[#D1D7E2]">
                  Keyboard-First
                </span>
              </div>
              <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                Step through hundreds of saved videos one frame at a time instead
                of wrestling with endless YouTube scrollbars. Decisions save
                immediately to your snapshot so you can pause and resume any time.
              </p>
            </div>

            <div className="grid grid-cols-3 gap-2.5 px-6 sm:px-7 py-4 border-t border-suite-subtle bg-suite-sidebar">
              <div className="rounded-lg bg-triage-keep-tint border border-triage-keep/35 px-3 py-2 flex items-center justify-between">
                <span className="text-xs font-medium text-[#86EFAC]">Keep</span>
                <kbd className="font-mono text-xs text-[#86EFAC]">K</kbd>
              </div>
              <div className="rounded-lg bg-triage-later-tint border border-triage-later/35 px-3 py-2 flex items-center justify-between">
                <span className="text-xs font-medium text-[#7DD3FC]">Later</span>
                <kbd className="font-mono text-xs text-[#7DD3FC]">L</kbd>
              </div>
              <div className="rounded-lg bg-triage-remove-tint border border-triage-remove/35 px-3 py-2 flex items-center justify-between">
                <span className="text-xs font-medium text-[#FDA4AF]">Remove</span>
                <kbd className="font-mono text-xs text-[#FDA4AF]">R</kbd>
              </div>
            </div>
          </article>

          {/* 2. Free Public Search & Stats (5 cols) */}
          <article className="lg:col-span-5 bg-suite-surface border border-suite-hairline rounded-xl overflow-hidden flex flex-col justify-between">
            <div className="p-6 sm:p-7">
              <div className="flex items-start justify-between gap-3 mb-3">
                <h3 className="font-display font-bold text-xl sm:text-2xl text-ink-primary tracking-[-0.02em]">
                  Free Public Search &amp; Stats
                </h3>
                <span className="shrink-0 px-2.5 py-1 rounded-md bg-triage-keep-tint border border-triage-keep/35 font-mono text-[11px] text-[#86EFAC]">
                  Free Now
                </span>
              </div>
              <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                Paste any public YouTube playlist URL to search titles,
                descriptions, uploaders, and transcripts. Inspect total runtime,
                sort by duration, and export filtered results to CSV or Markdown.
              </p>
            </div>

            <div className="px-6 sm:px-7 py-3 border-t border-suite-subtle bg-suite-sidebar">
              <Link
                href="/search"
                className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-semibold text-[#FF784F] hover:text-signal transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal rounded px-1 -ml-1"
              >
                <span>Open Free Playlist Search</span>
                <span aria-hidden="true">&rarr;</span>
              </Link>
            </div>
          </article>

          {/* 3. Duplicate & Unavailable Detection (5 cols) */}
          <article className="lg:col-span-5 bg-suite-surface border border-suite-hairline rounded-xl overflow-hidden flex flex-col justify-between">
            <div className="p-6 sm:p-7">
              <h3 className="font-display font-bold text-xl sm:text-2xl text-ink-primary tracking-[-0.02em] mb-3">
                Duplicate &amp; Unavailable Detection
              </h3>
              <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                Long playlists quietly accumulate repeated saves and deleted or
                private videos. VidList Pro surfaces duplicate video IDs and
                unavailable entries automatically across your full list.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 px-6 sm:px-7 py-4 border-t border-suite-subtle bg-suite-sidebar font-mono text-[11px]">
              <span className="px-2.5 py-1 rounded bg-triage-warn-tint border border-triage-warn/35 text-[#FCD34D]">
                Duplicate video IDs
              </span>
              <span className="px-2.5 py-1 rounded bg-triage-remove-tint border border-triage-remove/35 text-[#FDA4AF]">
                Deleted / private rows
              </span>
            </div>
          </article>

          {/* 4. AI Criteria & Quoted Evidence (7 cols) */}
          <article className="lg:col-span-7 bg-suite-surface border border-suite-hairline rounded-xl overflow-hidden flex flex-col justify-between">
            <div className="p-6 sm:p-7">
              <div className="flex items-start justify-between gap-3 mb-3">
                <h3 className="font-display font-bold text-xl sm:text-2xl text-ink-primary tracking-[-0.02em]">
                  AI Criteria Review with Quoted Evidence
                </h3>
                <span className="shrink-0 px-2.5 py-1 rounded-md bg-suite-elevated border border-suite-hairline font-mono text-[11px] text-[#D1D7E2]">
                  Human-In-The-Loop
                </span>
              </div>
              <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                Define plain-English criteria for what belongs in your playlist.
                AI scans batches and pairs every suggestion with exact quoted
                evidence from the video&apos;s title, channel, and metadata—never
                silently deleting anything on its own.
              </p>
            </div>

            <div className="px-6 sm:px-7 py-4 border-t border-suite-subtle bg-suite-sidebar font-mono text-xs text-ink-secondary">
              <span className="text-ink-primary">Criteria:</span> &ldquo;Keep
              current design-system tutorials; flag outdated tool versions or
              duplicate intros.&rdquo;
            </div>
          </article>

          {/* 5. Safe Verified Copy to New Private Playlist (7 cols) */}
          <article className="lg:col-span-7 bg-suite-surface border border-suite-hairline rounded-xl overflow-hidden flex flex-col justify-between">
            <div className="p-6 sm:p-7">
              <div className="flex items-start justify-between gap-3 mb-3">
                <h3 className="font-display font-bold text-xl sm:text-2xl text-ink-primary tracking-[-0.02em]">
                  Safe Verified Copy to a New Private Playlist
                </h3>
                <span className="shrink-0 px-2.5 py-1 rounded-md bg-triage-later-tint border border-triage-later/35 font-mono text-[11px] text-[#7DD3FC]">
                  Verified Copy
                </span>
              </div>
              <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                Before writing anything to YouTube, review an exact change plan
                with quota estimates. VidList Pro creates a brand-new private
                destination playlist, copies your kept videos in order, and
                verifies every entry—your source playlist is never edited.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-6 sm:px-7 py-4 border-t border-suite-subtle bg-suite-sidebar font-mono text-[11px] text-ink-secondary">
              <span>1. Preview plan &amp; quota</span>
              <span className="text-[#4B5363]">&rarr;</span>
              <span>2. Create private destination</span>
              <span className="text-[#4B5363]">&rarr;</span>
              <span className="text-[#86EFAC]">3. Verify copied items</span>
            </div>
          </article>

          {/* 6. Honest Privacy & One-Click Delete (5 cols) */}
          <article className="lg:col-span-5 bg-suite-surface border border-suite-hairline rounded-xl overflow-hidden flex flex-col justify-between">
            <div className="p-6 sm:p-7">
              <h3 className="font-display font-bold text-xl sm:text-2xl text-ink-primary tracking-[-0.02em] mb-3">
                Honest Privacy &amp; One-Click Delete
              </h3>
              <p className="text-sm sm:text-base text-ink-secondary leading-relaxed">
                Library sync uses read-only YouTube permissions by default and
                stores your snapshots in an isolated database so large imports
                can resume safely. Write scope is opt-in only when copying, and
                you can delete all saved data in one click.
              </p>
            </div>

            <div className="px-6 sm:px-7 py-4 border-t border-suite-subtle bg-suite-sidebar font-mono text-[11px] text-ink-secondary">
              Read-only default &middot; Opt-in write scope &middot; Instant data wipe
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}

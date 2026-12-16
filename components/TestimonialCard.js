import Link from 'next/link';

const WORKFLOW_STEPS = [
  {
    number: '01',
    title: 'Import Complete Playlist',
    description:
      'Paste any public playlist URL into Free Search, or connect read-only in Library to snapshot private playlists with hundreds of videos.',
  },
  {
    number: '02',
    title: 'Visual & AI Triage',
    description:
      'Surface dead videos, duplicates, and outdated tutorials. Review fast with keyboard shortcuts and quoted AI evidence.',
  },
  {
    number: '03',
    title: 'Verified Private Copy',
    description:
      'Approve a clear copy plan and export your curated list to a brand-new private YouTube playlist while leaving the original untouched.',
  },
];

const FREE_TOOLS = [
  {
    href: '/tools/youtube-playlist-length-calculator',
    tag: 'Duration',
    title: 'Playlist Length Calculator',
    description:
      'Calculate total runtime, average video length, and watch time at 1.25x, 1.5x, or 2x speed.',
  },
  {
    href: '/tools/find-duplicate-youtube-playlist-videos',
    tag: 'Duplicates',
    title: 'Find Duplicate Videos',
    description:
      'Detect repeated video IDs hidden across long playlists before you share or clean them up.',
  },
  {
    href: '/tools/find-deleted-youtube-playlist-videos',
    tag: 'Health Check',
    title: 'Find Deleted & Private Videos',
    description:
      'Spot unavailable and removed rows in seconds so you know what went missing.',
  },
  {
    href: '/guides',
    tag: 'Playbooks',
    title: 'Playlist Curation Guides',
    description:
      'Practical guides for auditing, sorting, exporting, and rescuing overgrown YouTube libraries.',
  },
];

export default function TestimonialCard() {
  return (
    <section
      id="how-it-works"
      className="border-b border-suite-hairline bg-suite-canvas"
    >
      {/* 3-step sequential pipeline strip */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-suite-subtle">
          {WORKFLOW_STEPS.map((step) => (
            <div
              key={step.number}
              className="py-10 md:py-12 md:px-8 first:md:pl-0 last:md:pr-0"
            >
              <div className="inline-flex items-center gap-2 font-mono text-xs tabular-nums tracking-[0.1em] text-[#FF784F] mb-3.5">
                <span className="w-1.5 h-1.5 rounded-full bg-signal" aria-hidden="true" />
                <span>Step {step.number}</span>
              </div>
              <h2 className="font-display font-bold text-lg sm:text-xl text-ink-primary tracking-[-0.02em] mb-2.5">
                {step.title}
              </h2>
              <p className="text-sm text-ink-secondary leading-relaxed">
                {step.description}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Free Utilities & Guides showcase */}
      <div className="border-t border-suite-subtle bg-suite-sidebar py-16 sm:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-[-0.025em] text-ink-primary mb-2">
                Start with a free public playlist tool.
              </h2>
              <p className="text-sm sm:text-base text-ink-secondary">
                Instant utilities for any public YouTube playlist — no sign-in required.
              </p>
            </div>
            <Link
              href="/tools"
              className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-semibold text-[#FF784F] hover:text-signal transition-colors shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal rounded px-2 -mx-2 sm:mx-0"
            >
              <span>Explore all free tools</span>
              <span aria-hidden="true">&rarr;</span>
            </Link>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {FREE_TOOLS.map((tool) => (
              <Link
                key={tool.href}
                href={tool.href}
                className="group bg-suite-surface hover:bg-suite-elevated border border-suite-hairline hover:border-suite-strong rounded-xl p-5 flex flex-col justify-between gap-5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
              >
                <div>
                  <h3 className="font-display font-bold text-base text-ink-primary group-hover:text-white tracking-[-0.015em] mb-2">
                    {tool.title}
                  </h3>
                  <p className="text-sm text-ink-secondary leading-relaxed">
                    {tool.description}
                  </p>
                </div>
                <div className="pt-3.5 border-t border-suite-subtle flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-ink-secondary">
                    {tool.tag}
                  </span>
                  <span className="font-mono text-xs text-[#FF784F] group-hover:text-signal transition-colors">
                    Open &rarr;
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

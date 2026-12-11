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
    tag: 'Guides',
    title: 'Playlist Curation Playbooks',
    description:
      'Practical guides for auditing, sorting, exporting, and rescuing overgrown YouTube libraries.',
  },
];

export default function TestimonialCard() {
  return (
    <section
      id="how-it-works"
      className="border-b border-[#2A2E37] bg-[#111214]"
    >
      {/* 3-step numbered workflow strip matching the broadcast deck */}
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#2A2E37]">
          {WORKFLOW_STEPS.map((step) => (
            <div key={step.number} className="py-10 md:px-8 first:md:pl-0 last:md:pr-0">
              <div className="font-mono text-xs tracking-[0.12em] text-[#9AA3B2] mb-3">
                {step.number}
              </div>
              <h2 className="font-display font-bold text-lg sm:text-xl text-[#F5F7FA] tracking-[-0.02em] mb-2.5">
                {step.title}
              </h2>
              <p className="text-sm text-[#9AA3B2] leading-relaxed">
                {step.description}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Free Tools & Guides showcase */}
      <div className="border-t border-[#2A2E37] bg-[#16181D] py-14 sm:py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#9AA3B2] mb-2">
                Free Utilities &amp; Guides
              </p>
              <h2 className="font-display font-bold text-2xl sm:text-3xl tracking-[-0.025em] text-[#F5F7FA]">
                Start with a free public playlist tool.
              </h2>
            </div>
            <Link
              href="/tools"
              className="inline-flex items-center gap-1.5 min-h-[44px] text-sm font-semibold text-[#FF784F] hover:text-[#FF4F1F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] rounded px-2 -mx-2 sm:mx-0"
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
                className="group bg-[#191B1F] hover:bg-[#22262E] border border-[#2A2E37] hover:border-[#3A404D] rounded-lg p-5 flex flex-col justify-between gap-4 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
              >
                <div>
                  <span className="inline-block font-mono text-[11px] uppercase tracking-[0.12em] text-[#9AA3B2] mb-2.5">
                    {tool.tag}
                  </span>
                  <h3 className="font-display font-bold text-base text-[#F5F7FA] group-hover:text-white mb-2">
                    {tool.title}
                  </h3>
                  <p className="text-sm text-[#9AA3B2] leading-relaxed">
                    {tool.description}
                  </p>
                </div>
                <span className="font-mono text-xs text-[#FF784F] group-hover:text-[#FF4F1F] transition-colors">
                  Open &rarr;
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

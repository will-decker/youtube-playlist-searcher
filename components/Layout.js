import Link from 'next/link';

const NAV_LINKS = [
  { href: '/library', label: 'Library' },
  { href: '/search', label: 'Search' },
  { href: '/tools', label: 'Tools' },
  { href: '/guides', label: 'Guides' },
  { href: '/', label: 'Home' },
];

export default function Layout({ children }) {
  return (
    <div className="min-h-screen bg-[#111214] text-[#F5F7FA] font-sans flex flex-col selection:bg-[#FF4F1F]/30 selection:text-[#F5F7FA]">
      <header className="sticky top-0 z-40 bg-[#111214]/95 backdrop-blur border-b border-[#2A2E37]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 min-h-[64px] py-2 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 min-h-[44px] rounded-md px-1 text-[#F5F7FA] hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
          >
            <span
              aria-hidden="true"
              className="inline-flex items-center justify-center w-6 h-6 rounded bg-[#FF4F1F]/15 border border-[#FF4F1F]/40"
            >
              <svg
                viewBox="0 0 12 12"
                className="w-3 h-3 fill-[#FF4F1F] ml-0.5"
                focusable="false"
              >
                <polygon points="2,1.5 10.5,6 2,10.5" />
              </svg>
            </span>
            <span className="font-display font-bold text-lg tracking-[-0.02em]">
              VidList Pro
            </span>
          </Link>

          <nav
            aria-label="Primary"
            className="flex flex-wrap items-center gap-1 sm:gap-2"
          >
            {NAV_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex items-center min-h-[44px] px-3 rounded-md text-sm font-medium text-[#9AA3B2] hover:text-[#F5F7FA] hover:bg-[#191B1F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {children}
      </main>

      <footer className="border-t border-[#2A2E37] bg-[#111214]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#9AA3B2]">
          <div className="flex items-center gap-2 font-mono uppercase tracking-[0.08em]">
            <span className="w-1.5 h-1.5 rounded-full bg-[#FF4F1F]" aria-hidden="true" />
            <span>VidList Pro</span>
            <span className="text-[#4B5363]">/</span>
            <span>Read-only by default</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/search"
              className="inline-flex items-center min-h-[44px] px-2 hover:text-[#F5F7FA] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] rounded"
            >
              Free Search
            </Link>
            <Link
              href="/tools"
              className="inline-flex items-center min-h-[44px] px-2 hover:text-[#F5F7FA] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] rounded"
            >
              Tools
            </Link>
            <Link
              href="/guides"
              className="inline-flex items-center min-h-[44px] px-2 hover:text-[#F5F7FA] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] rounded"
            >
              Guides
            </Link>
            <Link
              href="/#waitlist"
              className="inline-flex items-center min-h-[44px] px-2 text-[#FF784F] hover:text-[#FF4F1F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] rounded"
            >
              Early Access
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

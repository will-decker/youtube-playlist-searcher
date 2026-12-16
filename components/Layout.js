import Link from 'next/link';
import SiteHeader, { BrandMark } from './SiteHeader';

export default function Layout({ children, activePath = '/search' }) {
  return (
    <div className="min-h-screen bg-[#111214] text-[#F5F7FA] font-sans flex flex-col selection:bg-[#FF4F1F]/30 selection:text-[#F5F7FA]">
      <SiteHeader activePath={activePath} />

      <main id="main-content" className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {children}
      </main>

      <footer className="border-t border-[#2A2E37] bg-[#111214]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#9AA3B2]">
          <div className="flex items-center gap-2 font-mono uppercase tracking-[0.08em]">
            <BrandMark size="sm" />
            <span className="font-display font-bold normal-case tracking-normal text-sm text-[#F5F7FA]">
              VidList Pro
            </span>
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
              href="/library"
              className="inline-flex items-center min-h-[44px] px-2 hover:text-[#F5F7FA] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] rounded"
            >
              Library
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

import Head from 'next/head';
import Link from 'next/link';
import Hero from '../components/Hero';
import FeatureGrid from '../components/FeatureGrid';
import TestimonialCard from '../components/TestimonialCard';
import PricingCard from '../components/PricingCard';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://vidlistpro.com';
const PAGE_TITLE =
  'VidList Pro — Search, Triage & Clean Up Large YouTube Playlists';
const PAGE_DESCRIPTION =
  'Search any public YouTube playlist for free, visually triage hundreds of saved videos with AI evidence, and copy your clean list to a new private playlist.';

function BrandMark({ size = 'md' }) {
  const boxClass = size === 'sm' ? 'w-5 h-5' : 'w-6 h-6';
  const iconClass = size === 'sm' ? 'w-2.5 h-2.5' : 'w-3 h-3';
  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center ${boxClass} rounded bg-[#FF4F1F]/15 border border-[#FF4F1F]/40 shrink-0`}
    >
      <svg
        viewBox="0 0 12 12"
        className={`${iconClass} fill-[#FF4F1F] ml-0.5`}
        focusable="false"
      >
        <polygon points="2,1.5 10.5,6 2,10.5" />
      </svg>
    </span>
  );
}

export default function Landing() {
  const origin = SITE_URL.replace(/\/$/, '');
  const canonicalUrl = `${origin}/`;
  const ogImageUrl = `${origin}/images/hero/design-systems.jpg`;

  return (
    <div className="min-h-screen bg-[#111214] font-sans text-[#F5F7FA] selection:bg-[#FF4F1F]/30 selection:text-[#F5F7FA]">
      <Head>
        <title>{PAGE_TITLE}</title>
        <meta name="description" content={PAGE_DESCRIPTION} />
        <link rel="canonical" href={canonicalUrl} />
        <meta property="og:site_name" content="VidList Pro" />
        <meta property="og:type" content="website" />
        <meta property="og:url" content={canonicalUrl} />
        <meta property="og:title" content={PAGE_TITLE} />
        <meta property="og:description" content={PAGE_DESCRIPTION} />
        <meta property="og:image" content={ogImageUrl} />
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:title" content={PAGE_TITLE} />
        <meta name="twitter:description" content={PAGE_DESCRIPTION} />
        <meta name="twitter:image" content={ogImageUrl} />
      </Head>

      <header className="sticky top-0 z-50 bg-[#111214]/92 backdrop-blur-md border-b border-[#2A2E37]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 min-h-[68px] py-2 flex flex-wrap items-center justify-between gap-2 sm:gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 min-h-[44px] rounded-md px-1 shrink-0 whitespace-nowrap text-[#F5F7FA] hover:text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
          >
            <BrandMark />
            <span className="font-display font-bold text-base sm:text-lg tracking-[-0.02em]">
              VidList Pro
            </span>
          </Link>

          <nav
            aria-label="Main navigation"
            className="order-3 md:order-2 w-full md:w-auto flex flex-wrap items-center gap-0.5 sm:gap-1.5 border-t border-[#22262E] md:border-t-0 pt-2 md:pt-0"
          >
            <Link
              href="/search"
              className="inline-flex items-center min-h-[44px] px-2.5 sm:px-3 rounded-md text-sm font-medium whitespace-nowrap text-[#9AA3B2] hover:text-[#F5F7FA] hover:bg-[#191B1F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
            >
              Free Search
            </Link>
            <Link
              href="/tools"
              className="inline-flex items-center min-h-[44px] px-2.5 sm:px-3 rounded-md text-sm font-medium whitespace-nowrap text-[#9AA3B2] hover:text-[#F5F7FA] hover:bg-[#191B1F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
            >
              Tools
            </Link>
            <a
              href="#how-it-works"
              className="hidden sm:inline-flex items-center min-h-[44px] px-3 rounded-md text-sm font-medium whitespace-nowrap text-[#9AA3B2] hover:text-[#F5F7FA] hover:bg-[#191B1F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
            >
              How It Works
            </a>
            <Link
              href="/guides"
              className="inline-flex items-center min-h-[44px] px-2.5 sm:px-3 rounded-md text-sm font-medium whitespace-nowrap text-[#9AA3B2] hover:text-[#F5F7FA] hover:bg-[#191B1F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
            >
              Guides
            </Link>
            <Link
              href="/library"
              className="inline-flex items-center min-h-[44px] px-2.5 sm:px-3 rounded-md text-sm font-medium whitespace-nowrap text-[#9AA3B2] hover:text-[#F5F7FA] hover:bg-[#191B1F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
            >
              Library
            </Link>
          </nav>

          <a
            href="#waitlist"
            className="order-2 md:order-3 inline-flex items-center justify-center min-h-[44px] px-4 py-2 rounded-lg bg-[#191B1F] hover:bg-[#232730] border border-[#2A2E37] hover:border-[#3A404D] text-sm font-semibold whitespace-nowrap text-[#F5F7FA] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
          >
            Join Waitlist
          </a>
        </div>
      </header>

      <main>
        <Hero />
        <TestimonialCard />
        <FeatureGrid />
        <PricingCard />
      </main>

      <footer className="border-t border-[#2A2E37] bg-[#111214]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2">
              <BrandMark size="sm" />
              <span className="font-display font-bold text-base text-[#F5F7FA]">
                VidList Pro
              </span>
            </div>
            <p className="text-xs text-[#9AA3B2]">
              &copy; 2026 VidList Pro (vidlistpro.com). Read-only by default;
              your source playlists are never edited.
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#9AA3B2]"
          >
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
              Free Tools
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
            <a
              href="#waitlist"
              className="inline-flex items-center min-h-[44px] px-2 text-[#FF784F] hover:text-[#FF4F1F] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] rounded"
            >
              Early Access
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

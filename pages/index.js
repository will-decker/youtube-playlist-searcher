import Head from 'next/head';
import Link from 'next/link';
import SiteHeader, { BrandMark } from '../components/SiteHeader';
import Hero from '../components/Hero';
import FeatureGrid from '../components/FeatureGrid';
import TestimonialCard from '../components/TestimonialCard';
import PricingCard from '../components/PricingCard';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://vidlistpro.com';
const PAGE_TITLE =
  'VidList Pro — Search, Triage & Clean Up Large YouTube Playlists';
const PAGE_DESCRIPTION =
  'Search any public YouTube playlist for free, visually triage hundreds of saved videos with AI evidence, and copy your clean list to a new private playlist.';

export default function Landing() {
  const origin = SITE_URL.replace(/\/$/, '');
  const canonicalUrl = `${origin}/`;
  const ogImageUrl = `${origin}/images/hero/design-systems.jpg`;

  return (
    <div className="min-h-screen bg-suite-canvas font-sans text-ink-primary selection:bg-signal/30 selection:text-ink-primary">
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

      <SiteHeader activePath="/" />

      <main id="main-content">
        <Hero />
        <TestimonialCard />
        <FeatureGrid />
        <PricingCard />
      </main>

      <footer className="border-t border-suite-hairline bg-suite-canvas">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2">
              <BrandMark size="sm" />
              <span className="font-display font-bold text-base text-ink-primary">
                VidList Pro
              </span>
            </div>
            <p className="text-xs text-ink-secondary">
              &copy; 2026 VidList Pro (vidlistpro.com). Read-only by default;
              your source playlists are never edited.
            </p>
          </div>

          <nav
            aria-label="Footer navigation"
            className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-secondary"
          >
            <Link
              href="/search"
              className="inline-flex items-center min-h-[44px] px-2 hover:text-ink-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal rounded"
            >
              Free Search
            </Link>
            <Link
              href="/tools"
              className="inline-flex items-center min-h-[44px] px-2 hover:text-ink-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal rounded"
            >
              Free Tools
            </Link>
            <Link
              href="/guides"
              className="inline-flex items-center min-h-[44px] px-2 hover:text-ink-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal rounded"
            >
              Guides
            </Link>
            <Link
              href="/library"
              className="inline-flex items-center min-h-[44px] px-2 hover:text-ink-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal rounded"
            >
              Library
            </Link>
            <a
              href="#waitlist"
              className="inline-flex items-center min-h-[44px] px-2 text-[#FF784F] hover:text-signal transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal rounded"
            >
              Early Access
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}

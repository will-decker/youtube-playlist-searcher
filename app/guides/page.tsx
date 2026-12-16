import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { getSiteUrl, SEO_TOOLS } from "@/lib/seo-tools";
import { listPublishedGuides } from "@/server/harbor";

export const dynamic = "force-dynamic";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: "YouTube Playlist Guides & Workflows · VidList Pro",
  description:
    "Practical guides on cleaning bloated YouTube playlists, removing duplicate or deleted videos, exporting watchlists, and building repeatable triage workflows.",
  alternates: {
    canonical: `${siteUrl}/guides`,
  },
  openGraph: {
    title: "YouTube Playlist Guides & Workflows · VidList Pro",
    description:
      "Practical playbooks for organizing, auditing, and curating large YouTube playlists.",
    url: `${siteUrl}/guides`,
    siteName: "VidList Pro",
    type: "website",
    images: [`${siteUrl}/images/guides/playlist-search-transcript.jpg`],
  },
  twitter: {
    card: "summary_large_image",
    title: "YouTube Playlist Guides & Workflows · VidList Pro",
    description:
      "Practical playbooks for organizing, auditing, and curating large YouTube playlists.",
    images: [`${siteUrl}/images/guides/playlist-search-transcript.jpg`],
  },
};

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

function estimateReadMinutes(wordCount: number): number {
  return Math.max(1, Math.round(wordCount / 220));
}

export default async function GuidesIndexPage() {
  const guides = await listPublishedGuides({ limit: 100 });
  const featuredTools = SEO_TOOLS.slice(0, 4);

  return (
    <div className="min-h-screen bg-[#111214] text-[#F5F7FA]">
      <SiteHeader activePath="/guides" />

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="max-w-3xl">
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#F5F7FA] sm:text-5xl">
            YouTube Playlist Guides
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#9AA3B2] sm:text-lg">
            Step-by-step workflows for auditing watch time, clearing duplicate and deleted
            videos, and keeping multi-hundred-video learning queues clean.
          </p>
        </div>

        {guides.length === 0 ? (
          <section
            aria-labelledby="guides-empty-heading"
            className="mt-10 rounded-lg border border-[#2A2E37] bg-[#191B1F] p-6 sm:p-8"
          >
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#F59E0B]">
              EDITORIAL ARCHIVE
            </p>
            <h2
              id="guides-empty-heading"
              className="mt-2 text-xl font-semibold text-[#F5F7FA]"
            >
              New playlist playbooks are being published
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#9AA3B2]">
              No long-form guides have been synced to this workspace yet. While our editorial
              playbooks go live, you can run any of our seven interactive YouTube playlist
              utilities right now—free and without signing in.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/tools"
                className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-[#FF4F1F] px-5 py-2.5 text-sm font-semibold text-[#111214] hover:bg-[#E64519] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
              >
                Explore Free Tools
              </Link>
              <Link
                href="/search"
                className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-[#2A2E37] bg-[#16181D] px-5 py-2.5 text-sm font-medium text-[#F5F7FA] hover:bg-[#232730] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
              >
                Try Free Playlist Search
              </Link>
            </div>
          </section>
        ) : (
          <section aria-label="Published guides" className="mt-10 grid gap-6 md:grid-cols-2">
            {guides.map((guide, index) => (
              <Link
                key={guide.id}
                href={`/guides/${guide.slug}`}
                className="group flex flex-col justify-between overflow-hidden rounded-xl border border-[#2A2E37] bg-[#191B1F] transition-colors hover:border-[#3A404D] hover:bg-[#1D2027] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
              >
                <div>
                  <div className="relative aspect-video w-full overflow-hidden border-b border-[#2A2E37] bg-[#16181D]">
                    {guide.featuredImage ? (
                      <img
                        src={guide.featuredImage}
                        alt={guide.featuredImageAlt || guide.title}
                        loading={index < 2 ? "eager" : "lazy"}
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.02]"
                      />
                    ) : (
                      <div
                        aria-hidden="true"
                        className="flex h-full w-full items-center justify-center bg-[#16181D] text-[#3A404D]"
                      >
                        <svg viewBox="0 0 64 36" fill="none" className="h-12 w-20">
                          <rect x="2" y="2" width="60" height="32" rx="4" stroke="currentColor" strokeWidth="1.5" />
                          <polygon points="27,12 40,18 27,24" fill="#FF4F1F" fillOpacity="0.85" />
                        </svg>
                      </div>
                    )}
                  </div>
                  <div className="p-6 pb-4">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-[#9AA3B2]">
                      <span className="rounded border border-[#2A2E37] bg-[#16181D] px-2 py-0.5 text-[#F5F7FA]">
                        {guide.kind === "landing_page" ? "PLAYBOOK" : "GUIDE"}
                      </span>
                      <span>{formatDate(guide.publishedAt)}</span>
                      {guide.wordCount > 0 ? (
                        <span>· {estimateReadMinutes(guide.wordCount)} min read</span>
                      ) : null}
                    </div>
                    <h2 className="mt-3 font-display text-xl font-semibold tracking-tight text-[#F5F7FA] group-hover:text-[#FF4F1F]">
                      {guide.title}
                    </h2>
                    {guide.metaDescription ? (
                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-[#9AA3B2]">
                        {guide.metaDescription}
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="mx-6 mb-5 mt-1 flex items-center justify-between border-t border-[#2A2E37] pt-3.5 text-xs font-medium text-[#F5F7FA]">
                  <span>Read guide</span>
                  <span
                    aria-hidden="true"
                    className="font-mono text-[#FF4F1F] transition-transform duration-150 group-hover:translate-x-0.5"
                  >
                    →
                  </span>
                </div>
              </Link>
            ))}
          </section>
        )}

        {/* Interactive Tools Strip */}
        <section aria-labelledby="tools-strip-heading" className="mt-14">
          <div className="flex items-center justify-between gap-4">
            <h2
              id="tools-strip-heading"
              className="font-mono text-xs uppercase tracking-[0.14em] text-[#9AA3B2]"
            >
              INTERACTIVE PLAYLIST TOOLS
            </h2>
            <Link
              href="/tools"
              className="inline-flex min-h-[44px] items-center px-2 text-xs font-medium text-[#F5F7FA] hover:text-[#FF4F1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
            >
              View all 7 tools →
            </Link>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featuredTools.map((tool) => (
              <Link
                key={tool.slug}
                href={`/tools/${tool.slug}`}
                className="group rounded-lg border border-[#2A2E37] bg-[#16181D] p-4 transition-colors hover:border-[#3A404D] hover:bg-[#191B1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
              >
                <p className="font-mono text-[10px] uppercase tracking-wider text-[#9AA3B2]">
                  {tool.badge}
                </p>
                <h3 className="mt-1.5 text-sm font-semibold text-[#F5F7FA] group-hover:text-[#FF4F1F]">
                  {tool.shortName}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[#9AA3B2]">
                  {tool.subtitle}
                </p>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-[#2A2E37] bg-[#16181D]">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-[#9AA3B2] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>VidList Pro · Playlist management &amp; curation</p>
          <div className="flex flex-wrap gap-2">
            <Link href="/" className="inline-flex min-h-[44px] items-center px-2 hover:text-[#F5F7FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]">
              Home
            </Link>
            <Link href="/search" className="inline-flex min-h-[44px] items-center px-2 hover:text-[#F5F7FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]">
              Free Search
            </Link>
            <Link href="/tools" className="inline-flex min-h-[44px] items-center px-2 hover:text-[#F5F7FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]">
              Tools
            </Link>
            <Link href="/library" className="inline-flex min-h-[44px] items-center px-2 hover:text-[#F5F7FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]">
              Library
            </Link>
            <Link href="/#waitlist" className="inline-flex min-h-[44px] items-center px-2 hover:text-[#F5F7FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]">
              Early Access
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

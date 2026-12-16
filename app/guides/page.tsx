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
    <div className="min-h-screen bg-suite-canvas text-ink-primary">
      <SiteHeader activePath="/guides" />

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="max-w-3xl">
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink-primary sm:text-5xl">
            YouTube Playlist Guides
          </h1>
          <p className="mt-4 text-base leading-relaxed text-ink-secondary sm:text-lg">
            Step-by-step workflows for auditing watch time, clearing duplicate and deleted
            videos, and keeping multi-hundred-video learning queues clean.
          </p>
        </div>

        {guides.length === 0 ? (
          <section
            aria-labelledby="guides-empty-heading"
            className="mt-10 rounded-lg border border-suite-hairline bg-suite-surface p-6 sm:p-8"
          >
            <p className="font-mono text-xs uppercase tracking-[0.14em] text-triage-warn">
              EDITORIAL ARCHIVE
            </p>
            <h2
              id="guides-empty-heading"
              className="mt-2 text-xl font-semibold text-ink-primary"
            >
              New playlist playbooks are being published
            </h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-ink-secondary">
              No long-form guides have been synced to this workspace yet. While our editorial
              playbooks go live, you can run any of our seven interactive YouTube playlist
              utilities right now—free and without signing in.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                href="/tools"
                className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-signal px-5 py-2.5 text-sm font-semibold text-suite-canvas hover:bg-signal-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
              >
                Explore Free Tools
              </Link>
              <Link
                href="/search"
                className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-suite-hairline bg-suite-sidebar px-5 py-2.5 text-sm font-medium text-ink-primary hover:bg-suite-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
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
                className="group flex flex-col justify-between overflow-hidden rounded-xl border border-suite-hairline bg-suite-surface transition-colors hover:border-suite-strong hover:bg-suite-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
              >
                <div>
                  <div className="relative aspect-video w-full overflow-hidden border-b border-suite-hairline bg-suite-sidebar">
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
                        className="flex h-full w-full items-center justify-center bg-suite-sidebar text-suite-strong"
                      >
                        <svg viewBox="0 0 64 36" fill="none" className="h-12 w-20">
                          <rect x="2" y="2" width="60" height="32" rx="4" stroke="currentColor" strokeWidth="1.5" />
                          <polygon points="27,12 40,18 27,24" fill="#FF4F1F" fillOpacity="0.85" />
                        </svg>
                      </div>
                    )}
                  </div>
                  <div className="p-6 pb-4">
                    <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] uppercase tracking-wider text-ink-secondary">
                      <span className="rounded border border-suite-hairline bg-suite-sidebar px-2 py-0.5 text-ink-primary">
                        {guide.kind === "landing_page" ? "PLAYBOOK" : "GUIDE"}
                      </span>
                      <span>{formatDate(guide.publishedAt)}</span>
                      {guide.wordCount > 0 ? (
                        <span>· {estimateReadMinutes(guide.wordCount)} min read</span>
                      ) : null}
                    </div>
                    <h2 className="mt-3 font-display text-xl font-semibold tracking-tight text-ink-primary group-hover:text-signal">
                      {guide.title}
                    </h2>
                    {guide.metaDescription ? (
                      <p className="mt-2 line-clamp-2 text-sm leading-relaxed text-ink-secondary">
                        {guide.metaDescription}
                      </p>
                    ) : null}
                  </div>
                </div>
                <div className="mx-6 mb-5 mt-1 flex items-center justify-between border-t border-suite-hairline pt-3.5 text-xs font-medium text-ink-primary">
                  <span>Read guide</span>
                  <span
                    aria-hidden="true"
                    className="font-mono text-signal transition-transform duration-150 group-hover:translate-x-0.5"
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
              className="font-mono text-xs uppercase tracking-[0.14em] text-ink-secondary"
            >
              INTERACTIVE PLAYLIST TOOLS
            </h2>
            <Link
              href="/tools"
              className="inline-flex min-h-[44px] items-center px-2 text-xs font-medium text-ink-primary hover:text-signal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
            >
              View all 7 tools →
            </Link>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {featuredTools.map((tool) => (
              <Link
                key={tool.slug}
                href={`/tools/${tool.slug}`}
                className="group rounded-lg border border-suite-hairline bg-suite-sidebar p-4 transition-colors hover:border-suite-strong hover:bg-suite-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
              >
                <p className="font-mono text-[10px] uppercase tracking-wider text-ink-secondary">
                  {tool.badge}
                </p>
                <h3 className="mt-1.5 text-sm font-semibold text-ink-primary group-hover:text-signal">
                  {tool.shortName}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                  {tool.subtitle}
                </p>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-suite-hairline bg-suite-sidebar">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-ink-secondary sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>VidList Pro · Playlist management &amp; curation</p>
          <div className="flex flex-wrap gap-2">
            <Link href="/" className="inline-flex min-h-[44px] items-center px-2 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal">
              Home
            </Link>
            <Link href="/search" className="inline-flex min-h-[44px] items-center px-2 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal">
              Free Search
            </Link>
            <Link href="/tools" className="inline-flex min-h-[44px] items-center px-2 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal">
              Tools
            </Link>
            <Link href="/library" className="inline-flex min-h-[44px] items-center px-2 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal">
              Library
            </Link>
            <Link href="/#waitlist" className="inline-flex min-h-[44px] items-center px-2 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal">
              Early Access
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

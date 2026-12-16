import type { Metadata } from "next";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { getSiteUrl, SEO_TOOLS } from "@/lib/seo-tools";

const siteUrl = getSiteUrl();

export const metadata: Metadata = {
  title: "Free YouTube Playlist Tools · VidList Pro",
  description:
    "Seven free, read-only YouTube playlist tools: length calculator, duplicate finder, deleted video scanner, duration sorter, CSV exporter, and keyword search.",
  alternates: {
    canonical: `${siteUrl}/tools`,
  },
  openGraph: {
    title: "Free YouTube Playlist Tools · VidList Pro",
    description:
      "Measure total watch time, find duplicate or deleted videos, sort by duration, search by keyword, and export playlists to CSV.",
    url: `${siteUrl}/tools`,
    siteName: "VidList Pro",
    type: "website",
  },
};

export default function ToolsDirectoryPage() {
  return (
    <div className="min-h-screen bg-suite-canvas text-ink-primary">
      <SiteHeader activePath="/tools" />

      <main id="main-content" className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="max-w-3xl">
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink-primary sm:text-5xl">
            Free YouTube Playlist Tools
          </h1>
          <p className="mt-4 text-base leading-relaxed text-ink-secondary sm:text-lg">
            Focused, read-only utilities for auditing public YouTube playlists—zero browser
            extensions, zero account required, and zero edits to your source lists.
          </p>
          <p className="mt-4 font-mono text-xs uppercase tracking-[0.14em] text-ink-secondary">
            READ-ONLY BY DEFAULT · SOURCE NEVER EDITED · UP TO 250 ITEMS FREE
          </p>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SEO_TOOLS.map((tool) => (
            <Link
              key={tool.slug}
              href={`/tools/${tool.slug}`}
              className="group flex flex-col justify-between rounded-lg border border-suite-hairline bg-suite-surface p-5 transition-colors hover:border-suite-strong hover:bg-suite-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
            >
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-ink-secondary">
                  {tool.badge}
                </p>
                <h2 className="mt-2 text-lg font-semibold text-ink-primary group-hover:text-signal">
                  {tool.shortName}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                  {tool.subtitle}
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-suite-hairline pt-3 text-xs font-medium text-ink-primary">
                <span>Open tool</span>
                <span
                  aria-hidden="true"
                  className="font-mono text-signal transition-transform group-hover:translate-x-0.5"
                >
                  →
                </span>
              </div>
            </Link>
          ))}
        </div>

        <section className="mt-14 rounded-xl border border-suite-hairline bg-suite-surface p-6 sm:p-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl">
              <h2 className="font-display text-2xl font-bold tracking-tight text-ink-primary">
                Have a 600-video private playlist to clean?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                VidList Pro Library connects read-only to your YouTube account, imports full
                snapshots, helps you triage what stays with keyboard shortcuts and AI evidence,
                and copies your clean list into a new private playlist.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/#waitlist"
                className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-signal px-5 py-2.5 text-sm font-semibold text-suite-canvas hover:bg-signal-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
              >
                Join Early Access
              </Link>
              <Link
                href="/guides"
                className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-suite-hairline bg-suite-sidebar px-5 py-2.5 text-sm font-medium text-ink-primary hover:bg-suite-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
              >
                Read Playlist Guides
              </Link>
            </div>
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
            <Link href="/guides" className="inline-flex min-h-[44px] items-center px-2 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal">
              Guides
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

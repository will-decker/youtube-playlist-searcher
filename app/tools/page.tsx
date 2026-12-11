import type { Metadata } from "next";
import Link from "next/link";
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
    <div className="min-h-screen bg-[#111214] text-[#F5F7FA]">
      <header className="border-b border-[#2A2E37] bg-[#111214]/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-4 sm:gap-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap font-display text-base font-bold tracking-[-0.02em] text-[#F5F7FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] sm:gap-2.5 sm:text-lg"
          >
            <span
              aria-hidden="true"
              className="h-5 w-1 shrink-0 rounded-sm bg-[#FF4F1F]"
            />
            <span>VidList Pro</span>
          </Link>

          <nav aria-label="Primary navigation" className="flex items-center gap-0.5 sm:gap-2">
            <Link
              href="/search"
              className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-md px-2 text-sm text-[#9AA3B2] hover:text-[#F5F7FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] sm:px-3"
            >
              Free Search
            </Link>
            <Link
              href="/tools"
              aria-current="page"
              className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-md px-2 text-sm font-medium text-[#F5F7FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] sm:px-3"
            >
              Tools
            </Link>
            <Link
              href="/guides"
              className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-md px-2 text-sm text-[#9AA3B2] hover:text-[#F5F7FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] sm:px-3"
            >
              Guides
            </Link>
            <Link
              href="/library"
              className="hidden min-h-[44px] items-center whitespace-nowrap rounded-md px-3 text-sm text-[#9AA3B2] hover:text-[#F5F7FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] md:inline-flex"
            >
              Library
            </Link>
            <Link
              href="/#waitlist"
              className="ml-1 hidden min-h-[44px] items-center whitespace-nowrap rounded-md border border-[#2A2E37] bg-[#191B1F] px-3.5 text-sm font-medium text-[#F5F7FA] hover:bg-[#232730] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] sm:inline-flex"
            >
              Join Waitlist
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
        <div className="max-w-3xl">
          <p className="font-mono text-xs uppercase tracking-[0.16em] text-[#9AA3B2]">
            FREE PLAYLIST UTILITIES · VIDLIST PRO
          </p>
          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-[#F5F7FA] sm:text-5xl">
            Free YouTube Playlist Tools
          </h1>
          <p className="mt-4 text-base leading-relaxed text-[#9AA3B2] sm:text-lg">
            Focused, read-only utilities for auditing public YouTube playlists—zero browser
            extensions, zero account required, and zero edits to your source lists.
          </p>
          <p className="mt-4 font-mono text-xs uppercase tracking-[0.14em] text-[#9AA3B2]">
            READ-ONLY BY DEFAULT · SOURCE NEVER EDITED · UP TO 250 ITEMS FREE
          </p>
        </div>

        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SEO_TOOLS.map((tool) => (
            <Link
              key={tool.slug}
              href={`/tools/${tool.slug}`}
              className="group flex flex-col justify-between rounded-lg border border-[#2A2E37] bg-[#191B1F] p-5 transition-colors hover:border-[#3A404D] hover:bg-[#1D2027] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
            >
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.14em] text-[#9AA3B2]">
                  {tool.badge}
                </p>
                <h2 className="mt-2 text-lg font-semibold text-[#F5F7FA] group-hover:text-[#FF4F1F]">
                  {tool.shortName}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#9AA3B2]">
                  {tool.subtitle}
                </p>
              </div>
              <div className="mt-5 flex items-center justify-between border-t border-[#2A2E37] pt-3 text-xs font-medium text-[#F5F7FA]">
                <span>Open tool</span>
                <span
                  aria-hidden="true"
                  className="font-mono text-[#FF4F1F] transition-transform group-hover:translate-x-0.5"
                >
                  →
                </span>
              </div>
            </Link>
          ))}
        </div>

        <section className="mt-14 rounded-lg border border-[#2A2E37] bg-[#191B1F] p-6 sm:p-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="max-w-2xl">
              <p className="font-mono text-xs uppercase tracking-[0.14em] text-[#FF4F1F]">
                PRIVATE PLAYLISTS &amp; AI TRIAGE
              </p>
              <h2 className="mt-2 text-2xl font-bold tracking-tight text-[#F5F7FA]">
                Have a 600-video private playlist to clean?
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#9AA3B2]">
                VidList Pro Library connects read-only to your YouTube account, imports full
                snapshots, helps you triage what stays with keyboard shortcuts and AI evidence,
                and copies your clean list into a new private playlist.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/#waitlist"
                className="inline-flex min-h-[44px] items-center justify-center rounded-md bg-[#FF4F1F] px-5 py-2.5 text-sm font-semibold text-[#111214] hover:bg-[#E64519] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
              >
                Join Early Access
              </Link>
              <Link
                href="/guides"
                className="inline-flex min-h-[44px] items-center justify-center rounded-md border border-[#2A2E37] bg-[#16181D] px-5 py-2.5 text-sm font-medium text-[#F5F7FA] hover:bg-[#232730] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
              >
                Read Playlist Guides
              </Link>
            </div>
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
            <Link href="/guides" className="inline-flex min-h-[44px] items-center px-2 hover:text-[#F5F7FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]">
              Guides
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

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import {
  extractMetaDescription,
  formatEditorialHtml,
  safeJsonLd,
  sanitizeHtml,
} from "@/lib/sanitize-html";
import { getSiteUrl, SEO_TOOLS, type SeoToolDefinition } from "@/lib/seo-tools";
import { getPublishedGuideBySlug } from "@/server/harbor";

export const dynamic = "force-dynamic";

const GENERIC_TOOL_WORDS = new Set([
  "youtube",
  "playlist",
  "playlists",
  "video",
  "videos",
  "list",
  "find",
  "clean",
  "check",
  "from",
  "with",
  "your",
  "for",
  "the",
  "and",
]);

function stemWord(word: string): string {
  if (word.endsWith("ing") && word.length > 5) return word.slice(0, -3);
  if (word.endsWith("ed") && word.length > 4) return word.slice(0, -2);
  if (word.endsWith("s") && word.length > 4) return word.slice(0, -1);
  return word;
}

function pickRelevantTools(title: string, slug: string): SeoToolDefinition[] {
  const hayTokens = `${title} ${slug}`
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !GENERIC_TOOL_WORDS.has(w));
  const hayStems = new Set(hayTokens.flatMap((w) => [w, stemWord(w)]));

  const scored = SEO_TOOLS.map((tool) => {
    let score = 0;
    const seen = new Set<string>();
    for (const kw of [tool.slug.replace(/-/g, " "), tool.shortName, ...tool.keywords]) {
      for (const word of kw.toLowerCase().split(/[^a-z0-9]+/)) {
        if (word.length < 3 || GENERIC_TOOL_WORDS.has(word)) continue;
        const stem = stemWord(word);
        if (seen.has(stem)) continue;
        seen.add(stem);
        if (hayStems.has(word) || hayStems.has(stem)) score += 3;
      }
    }
    return { tool, score };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 3).map((entry) => entry.tool);
}

function formatDate(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "UTC",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const guide = await getPublishedGuideBySlug(slug);
  if (!guide) {
    return { title: "Guide Not Found · VidList Pro" };
  }

  const siteUrl = getSiteUrl();
  const canonicalUrl = `${siteUrl}/guides/${guide.slug}`;
  const ogImage = guide.featuredImage
    ? guide.featuredImage.startsWith("/")
      ? `${siteUrl}${guide.featuredImage}`
      : guide.featuredImage
    : undefined;

  return {
    title: `${guide.title} · VidList Pro`,
    description:
      guide.metaDescription ||
      `Read ${guide.title} on VidList Pro—practical workflows for auditing and curating YouTube playlists.`,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: guide.title,
      description: guide.metaDescription || undefined,
      url: canonicalUrl,
      siteName: "VidList Pro",
      type: "article",
      publishedTime: guide.publishedAt,
      modifiedTime: guide.updatedAt,
      images: ogImage ? [ogImage] : undefined,
    },
    twitter: {
      card: "summary_large_image",
      title: guide.title,
      description: guide.metaDescription || undefined,
      images: ogImage ? [ogImage] : undefined,
    },
  };
}

export default async function GuideDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const guide = await getPublishedGuideBySlug(slug);
  if (!guide) {
    notFound();
  }

  const siteUrl = getSiteUrl();
  const pageUrl = `${siteUrl}/guides/${guide.slug}`;
  const cleanHtml = formatEditorialHtml(sanitizeHtml(guide.htmlContent));
  const cleanSummary =
    guide.metaDescription &&
    !guide.metaDescription.toLowerCase().startsWith(guide.title.toLowerCase())
      ? guide.metaDescription
      : extractMetaDescription(cleanHtml, 160);
  const relevantTools = pickRelevantTools(guide.title, guide.slug);
  const primaryTool = relevantTools[0];
  const readMinutes = Math.max(1, Math.round((guide.wordCount || 300) / 220));

  const ogImage = guide.featuredImage
    ? guide.featuredImage.startsWith("/")
      ? `${siteUrl}${guide.featuredImage}`
      : guide.featuredImage
    : undefined;

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guide.title,
    description: cleanSummary,
    image: ogImage ? [ogImage] : undefined,
    url: pageUrl,
    mainEntityOfPage: pageUrl,
    datePublished: guide.publishedAt,
    dateModified: guide.updatedAt,
    wordCount: guide.wordCount || undefined,
    author: {
      "@type": "Organization",
      name: "VidList Pro",
      url: siteUrl,
    },
    publisher: {
      "@type": "Organization",
      name: "VidList Pro",
      url: siteUrl,
    },
  };

  return (
    <div className="min-h-screen bg-suite-canvas text-ink-primary">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(articleJsonLd) }}
      />

      <SiteHeader activePath="/guides" />

      <main id="main-content" className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <nav
          aria-label="Breadcrumb"
          className="mb-6 flex items-center gap-2 text-xs text-ink-secondary"
        >
          <Link href="/" className="inline-flex min-h-[44px] items-center hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <Link href="/guides" className="inline-flex min-h-[44px] items-center hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal">
            Guides
          </Link>
          <span aria-hidden="true">/</span>
          <span className="truncate text-ink-primary">{guide.title}</span>
        </nav>

        <article>
          <header className="border-b border-suite-hairline pb-7">
            <div className="flex flex-wrap items-center gap-3 font-mono text-xs uppercase tracking-wider text-ink-secondary">
              <span className="rounded border border-suite-hairline bg-suite-surface px-2 py-0.5 text-ink-primary">
                {guide.kind === "landing_page" ? "PLAYBOOK" : "GUIDE"}
              </span>
              <time dateTime={guide.publishedAt}>{formatDate(guide.publishedAt)}</time>
              <span>· {readMinutes} min read</span>
              {guide.wordCount > 0 ? <span>· {guide.wordCount} words</span> : null}
            </div>
            <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-ink-primary sm:text-4xl">
              {guide.title}
            </h1>
            {cleanSummary ? (
              <p className="mt-3 text-base leading-relaxed text-ink-secondary">
                {cleanSummary}
              </p>
            ) : null}
          </header>

          {primaryTool ? (
            <div className="mt-6 flex flex-col gap-3 rounded-lg border border-suite-hairline bg-suite-sidebar p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink-primary">
                  Need the answer fast? Try {primaryTool.shortName}
                </p>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  {primaryTool.subtitle}
                </p>
              </div>
              <Link
                href={`/tools/${primaryTool.slug}`}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-md bg-signal px-4 py-2 text-xs font-semibold text-suite-canvas hover:bg-signal-hover transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
              >
                Open Free Tool &rarr;
              </Link>
            </div>
          ) : null}

          <div
            className="mt-8 space-y-5 text-[15px] leading-7 text-[#D6DCE6] [&_a]:text-[#FF784F] [&_a]:underline [&_a]:decoration-signal/50 [&_a]:underline-offset-4 hover:[&_a]:text-signal hover:[&_a]:decoration-signal [&_blockquote]:my-6 [&_blockquote]:rounded-lg [&_blockquote]:border [&_blockquote]:border-suite-hairline [&_blockquote]:bg-suite-sidebar [&_blockquote]:p-5 [&_blockquote]:space-y-2 [&_blockquote]:text-[#D1D7E2] [&_code]:rounded [&_code]:border [&_code]:border-suite-hairline [&_code]:bg-suite-sidebar [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_code]:text-ink-primary [&_h1]:mt-10 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:tracking-tight [&_h1]:text-ink-primary [&_h2]:mt-10 [&_h2]:border-t [&_h2]:border-suite-hairline [&_h2]:pt-6 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:tracking-tight [&_h2]:text-ink-primary [&_h3]:mt-7 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-ink-primary [&_hr]:my-8 [&_hr]:border-suite-hairline [&_img]:my-6 [&_img]:aspect-video [&_img]:w-full [&_img]:rounded-xl [&_img]:border [&_img]:border-suite-hairline [&_img]:bg-suite-sidebar [&_img]:object-cover [&_li]:my-1.5 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-6 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:border [&_pre]:border-suite-hairline [&_pre]:bg-suite-sidebar [&_pre]:p-4 [&_pre_code]:border-0 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_strong]:font-semibold [&_strong]:text-ink-primary [&_table]:block [&_table]:w-full [&_table]:overflow-x-auto [&_table]:border-collapse [&_table]:rounded-lg [&_table]:border [&_table]:border-suite-hairline [&_table]:text-left [&_table]:text-sm sm:[&_table]:table [&_td]:border-t [&_td]:border-suite-hairline [&_td]:px-3 [&_td]:py-2.5 [&_th]:bg-suite-surface [&_th]:px-3 [&_th]:py-2.5 [&_th]:font-mono [&_th]:text-xs [&_th]:uppercase [&_th]:tracking-wider [&_th]:text-ink-secondary [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-6"
            dangerouslySetInnerHTML={{ __html: cleanHtml }}
          />
        </article>

        {/* Contextual Free Tools */}
        <section
          aria-labelledby="guide-tools-heading"
          className="mt-14 border-t border-suite-hairline pt-10"
        >
          <div className="flex items-center justify-between gap-4">
            <h2
              id="guide-tools-heading"
              className="font-mono text-xs uppercase tracking-[0.14em] text-ink-secondary"
            >
              TRY THESE FREE TOOLS NEXT
            </h2>
            <Link
              href="/tools"
              className="inline-flex min-h-[44px] items-center px-2 text-xs font-medium text-ink-primary hover:text-signal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
            >
              All tools →
            </Link>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {relevantTools.map((tool) => (
              <Link
                key={tool.slug}
                href={`/tools/${tool.slug}`}
                className="group rounded-lg border border-suite-hairline bg-suite-surface p-4 transition-colors hover:border-suite-strong hover:bg-suite-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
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

        {/* Waitlist CTA */}
        <section className="mt-10 rounded-lg border border-suite-hairline bg-suite-surface p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl">
              <h2 className="text-lg font-semibold text-ink-primary">
                Clean private playlists in minutes with VidList Pro
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">
                Import private YouTube playlists read-only, visually triage with keyboard
                shortcuts and AI evidence, and publish a verified clean copy without touching
                your original list.
              </p>
            </div>
            <Link
              href="/#waitlist"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-md bg-signal px-5 py-2.5 text-sm font-semibold text-suite-canvas hover:bg-signal-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
            >
              Join Early Access
            </Link>
          </div>
        </section>
      </main>

      <footer className="mt-12 border-t border-suite-hairline bg-suite-sidebar">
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

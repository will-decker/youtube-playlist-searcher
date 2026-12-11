import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { safeJsonLd, sanitizeHtml } from "@/lib/sanitize-html";
import { getSiteUrl, SEO_TOOLS, type SeoToolDefinition } from "@/lib/seo-tools";
import { getPublishedGuideBySlug } from "@/server/harbor";

export const dynamic = "force-dynamic";

function pickRelevantTools(title: string, slug: string): SeoToolDefinition[] {
  const hay = `${title} ${slug}`.toLowerCase();
  const scored = SEO_TOOLS.map((tool) => {
    let score = 0;
    for (const kw of tool.keywords) {
      for (const word of kw.toLowerCase().split(/\s+/)) {
        if (word.length > 3 && hay.includes(word)) score += 1;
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
    },
    twitter: {
      card: "summary_large_image",
      title: guide.title,
      description: guide.metaDescription || undefined,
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
  const cleanHtml = sanitizeHtml(guide.htmlContent);
  const relevantTools = pickRelevantTools(guide.title, guide.slug);
  const readMinutes = Math.max(1, Math.round((guide.wordCount || 300) / 220));

  const articleJsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: guide.title,
    description: guide.metaDescription,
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
    <div className="min-h-screen bg-[#111214] text-[#F5F7FA]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(articleJsonLd) }}
      />

      <header className="border-b border-[#2A2E37] bg-[#111214]/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-4 sm:gap-4 sm:px-6">
          <Link
            href="/"
            className="inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap font-display text-base font-bold tracking-[-0.02em] text-[#F5F7FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] sm:gap-2.5 sm:text-lg"
          >
            <span aria-hidden="true" className="h-5 w-1 shrink-0 rounded-sm bg-[#FF4F1F]" />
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
              className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-md px-2 text-sm text-[#9AA3B2] hover:text-[#F5F7FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] sm:px-3"
            >
              Tools
            </Link>
            <Link
              href="/guides"
              className="inline-flex min-h-[44px] items-center whitespace-nowrap rounded-md px-2 text-sm font-medium text-[#F5F7FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F] sm:px-3"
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

      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-14">
        <nav
          aria-label="Breadcrumb"
          className="mb-6 flex items-center gap-2 text-xs text-[#9AA3B2]"
        >
          <Link href="/" className="inline-flex min-h-[44px] items-center hover:text-[#F5F7FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <Link href="/guides" className="inline-flex min-h-[44px] items-center hover:text-[#F5F7FA] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]">
            Guides
          </Link>
          <span aria-hidden="true">/</span>
          <span className="truncate text-[#F5F7FA]">{guide.title}</span>
        </nav>

        <article>
          <header className="border-b border-[#2A2E37] pb-7">
            <div className="flex flex-wrap items-center gap-3 font-mono text-xs uppercase tracking-wider text-[#9AA3B2]">
              <span className="rounded border border-[#2A2E37] bg-[#191B1F] px-2 py-0.5 text-[#F5F7FA]">
                {guide.kind === "landing_page" ? "PLAYBOOK" : "GUIDE"}
              </span>
              <time dateTime={guide.publishedAt}>{formatDate(guide.publishedAt)}</time>
              <span>· {readMinutes} min read</span>
              {guide.wordCount > 0 ? <span>· {guide.wordCount} words</span> : null}
            </div>
            <h1 className="mt-4 font-display text-3xl font-bold tracking-tight text-[#F5F7FA] sm:text-4xl">
              {guide.title}
            </h1>
            {guide.metaDescription ? (
              <p className="mt-3 text-base leading-relaxed text-[#9AA3B2]">
                {guide.metaDescription}
              </p>
            ) : null}
          </header>

          <div
            className="mt-8 space-y-5 text-[15px] leading-7 text-[#D6DCE6] [&_a]:text-[#FF4F1F] [&_a]:underline [&_a]:decoration-[#FF4F1F]/50 [&_a]:underline-offset-4 hover:[&_a]:decoration-[#FF4F1F] [&_blockquote]:rounded-md [&_blockquote]:border [&_blockquote]:border-[#2A2E37] [&_blockquote]:bg-[#16181D] [&_blockquote]:p-4 [&_blockquote]:text-[#9AA3B2] [&_code]:rounded [&_code]:border [&_code]:border-[#2A2E37] [&_code]:bg-[#16181D] [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-xs [&_code]:text-[#F5F7FA] [&_h1]:mt-10 [&_h1]:text-2xl [&_h1]:font-bold [&_h1]:tracking-tight [&_h1]:text-[#F5F7FA] [&_h2]:mt-10 [&_h2]:border-t [&_h2]:border-[#2A2E37] [&_h2]:pt-6 [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:tracking-tight [&_h2]:text-[#F5F7FA] [&_h3]:mt-7 [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:text-[#F5F7FA] [&_hr]:my-8 [&_hr]:border-[#2A2E37] [&_img]:my-6 [&_img]:max-w-full [&_img]:rounded-lg [&_img]:border [&_img]:border-[#2A2E37] [&_li]:my-1.5 [&_ol]:list-decimal [&_ol]:space-y-1.5 [&_ol]:pl-6 [&_pre]:overflow-x-auto [&_pre]:rounded-md [&_pre]:border [&_pre]:border-[#2A2E37] [&_pre]:bg-[#16181D] [&_pre]:p-4 [&_pre_code]:border-0 [&_pre_code]:bg-transparent [&_pre_code]:p-0 [&_strong]:font-semibold [&_strong]:text-[#F5F7FA] [&_table]:w-full [&_table]:border-collapse [&_table]:overflow-hidden [&_table]:rounded-md [&_table]:border [&_table]:border-[#2A2E37] [&_table]:text-left [&_table]:text-sm [&_td]:border-t [&_td]:border-[#2A2E37] [&_td]:px-3 [&_td]:py-2.5 [&_th]:bg-[#191B1F] [&_th]:px-3 [&_th]:py-2.5 [&_th]:font-mono [&_th]:text-xs [&_th]:uppercase [&_th]:tracking-wider [&_th]:text-[#9AA3B2] [&_ul]:list-disc [&_ul]:space-y-1.5 [&_ul]:pl-6"
            dangerouslySetInnerHTML={{ __html: cleanHtml }}
          />
        </article>

        {/* Contextual Free Tools */}
        <section
          aria-labelledby="guide-tools-heading"
          className="mt-14 border-t border-[#2A2E37] pt-10"
        >
          <div className="flex items-center justify-between gap-4">
            <h2
              id="guide-tools-heading"
              className="font-mono text-xs uppercase tracking-[0.14em] text-[#9AA3B2]"
            >
              TRY THESE FREE TOOLS NEXT
            </h2>
            <Link
              href="/tools"
              className="inline-flex min-h-[44px] items-center px-2 text-xs font-medium text-[#F5F7FA] hover:text-[#FF4F1F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
            >
              All tools →
            </Link>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {relevantTools.map((tool) => (
              <Link
                key={tool.slug}
                href={`/tools/${tool.slug}`}
                className="group rounded-lg border border-[#2A2E37] bg-[#191B1F] p-4 transition-colors hover:border-[#3A404D] hover:bg-[#1D2027] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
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

        {/* Waitlist CTA */}
        <section className="mt-10 rounded-lg border border-[#2A2E37] bg-[#191B1F] p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-xl">
              <h2 className="text-lg font-semibold text-[#F5F7FA]">
                Clean private playlists in minutes with VidList Pro
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-[#9AA3B2]">
                Import private YouTube playlists read-only, visually triage with keyboard
                shortcuts and AI evidence, and publish a verified clean copy without touching
                your original list.
              </p>
            </div>
            <Link
              href="/#waitlist"
              className="inline-flex min-h-[44px] shrink-0 items-center justify-center rounded-md bg-[#FF4F1F] px-5 py-2.5 text-sm font-semibold text-[#111214] hover:bg-[#E64519] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FF4F1F]"
            >
              Join Early Access
            </Link>
          </div>
        </section>
      </main>

      <footer className="mt-12 border-t border-[#2A2E37] bg-[#16181D]">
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

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { safeJsonLd } from "@/lib/sanitize-html";
import {
  getRelatedSeoTools,
  getSeoToolBySlug,
  getSiteUrl,
  SEO_TOOLS,
} from "@/lib/seo-tools";
import ToolWidget from "../tool-widget";

export const dynamicParams = false;

export function generateStaticParams(): Array<{ slug: string }> {
  return SEO_TOOLS.map((tool) => ({ slug: tool.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const tool = getSeoToolBySlug(slug);
  if (!tool) {
    return { title: "Tool Not Found · VidList Pro" };
  }

  const siteUrl = getSiteUrl();
  const canonicalUrl = `${siteUrl}/tools/${tool.slug}`;

  return {
    title: tool.metaTitle,
    description: tool.metaDescription,
    keywords: tool.keywords,
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      title: tool.metaTitle,
      description: tool.metaDescription,
      url: canonicalUrl,
      siteName: "VidList Pro",
      type: "website",
    },
    twitter: {
      card: "summary_large_image",
      title: tool.metaTitle,
      description: tool.metaDescription,
    },
  };
}

export default async function ToolLandingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const tool = getSeoToolBySlug(slug);
  if (!tool) {
    notFound();
  }

  const siteUrl = getSiteUrl();
  const pageUrl = `${siteUrl}/tools/${tool.slug}`;
  const relatedTools = getRelatedSeoTools(tool.slug);

  const softwareJsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: `${tool.shortName} — VidList Pro`,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Web",
    url: pageUrl,
    description: tool.metaDescription,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    publisher: {
      "@type": "Organization",
      name: "VidList Pro",
      url: siteUrl,
    },
  };

  const faqJsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: tool.faqs.map((faq) => ({
      "@type": "Question",
      name: faq.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: faq.answer,
      },
    })),
  };

  return (
    <div className="min-h-screen bg-suite-canvas text-ink-primary">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(softwareJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(faqJsonLd) }}
      />

      <SiteHeader activePath="/tools" />

      <main id="main-content" className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-12">
        <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-2 text-xs text-ink-secondary">
          <Link href="/" className="inline-flex min-h-[44px] items-center hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal">
            Home
          </Link>
          <span aria-hidden="true">/</span>
          <Link href="/tools" className="inline-flex min-h-[44px] items-center hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal">
            Tools
          </Link>
          <span aria-hidden="true">/</span>
          <span className="truncate text-ink-primary">{tool.shortName}</span>
        </nav>

        <header className="max-w-3xl">
          <h1 className="font-display text-3xl font-bold tracking-tight text-ink-primary sm:text-4xl">
            {tool.h1}
          </h1>
          <p className="mt-3 text-base leading-relaxed text-ink-secondary">
            {tool.subtitle}
          </p>
        </header>

        {/* Above-the-fold Interactive Tool Widget */}
        <div className="mt-6">
          <ToolWidget tool={tool} />
        </div>

        {/* Key Capabilities */}
        <section aria-labelledby="highlights-heading" className="mt-12">
          <h2
            id="highlights-heading"
            className="font-mono text-xs uppercase tracking-[0.14em] text-ink-secondary"
          >
            WHAT THIS TOOL MEASURES
          </h2>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {tool.highlights.map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-suite-hairline bg-suite-surface p-5"
              >
                <h3 className="text-sm font-semibold text-ink-primary">{item.label}</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Workflow Steps */}
        <section
          aria-labelledby="workflow-heading"
          className="mt-12 rounded-lg border border-suite-hairline bg-suite-sidebar p-6"
        >
          <h2 id="workflow-heading" className="text-xl font-bold text-ink-primary">
            How it works
          </h2>
          <ol className="mt-5 grid gap-6 md:grid-cols-3">
            {tool.workflowSteps.map((step) => (
              <li key={step.step} className="space-y-2">
                <p className="font-mono text-xs text-signal">{step.step}</p>
                <h3 className="text-base font-semibold text-ink-primary">{step.title}</h3>
                <p className="text-sm leading-relaxed text-ink-secondary">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Comparison Table for PocketTube Alternative Mode */}
        {tool.mode === "compare" && (
          <section
            aria-labelledby="compare-heading"
            className="mt-12 rounded-lg border border-suite-hairline bg-suite-surface p-6"
          >
            <h2 id="compare-heading" className="text-xl font-bold text-ink-primary">
              Web workspace vs. browser-extension workflow
            </h2>
            <p className="mt-2 text-sm text-ink-secondary">
              Different tools solve different jobs. Here is where VidList Pro focuses.
            </p>
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[520px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-suite-hairline font-mono text-xs uppercase tracking-wider text-ink-secondary">
                    <th className="py-3 pr-4">Capability</th>
                    <th className="py-3 px-4 text-ink-primary">VidList Pro</th>
                    <th className="py-3 pl-4">Extension-Only Tools</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-suite-hairline text-ink-secondary">
                  <tr>
                    <td className="py-3 pr-4 font-medium text-ink-primary">
                      Install required
                    </td>
                    <td className="py-3 px-4 text-triage-keep">None (runs in any browser)</td>
                    <td className="py-3 pl-4">Desktop browser extension</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-ink-primary">
                      Source playlist safety
                    </td>
                    <td className="py-3 px-4 text-triage-keep">
                      Read-only default; verified copy to new private list
                    </td>
                    <td className="py-3 pl-4">In-place YouTube UI controls</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-ink-primary">
                      Large backlog triage
                    </td>
                    <td className="py-3 px-4 text-ink-primary">
                      Keyboard Focus Triage (K / L / R) + AI quoted evidence
                    </td>
                    <td className="py-3 pl-4">Subscription &amp; folder grouping</td>
                  </tr>
                  <tr>
                    <td className="py-3 pr-4 font-medium text-ink-primary">
                      Data ownership
                    </td>
                    <td className="py-3 px-4 text-ink-primary">
                      CSV / Markdown export + one-click stored data delete
                    </td>
                    <td className="py-3 pl-4">Browser local storage / extension sync</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* FAQ Section */}
        <section aria-labelledby="faq-heading" className="mt-12">
          <h2 id="faq-heading" className="text-xl font-bold text-ink-primary">
            Frequently asked questions
          </h2>
          <div className="mt-4 divide-y divide-suite-hairline rounded-lg border border-suite-hairline bg-suite-surface">
            {tool.faqs.map((faq) => (
              <details key={faq.question} className="group p-5">
                <summary className="flex min-h-[44px] cursor-pointer list-none items-center justify-between gap-4 text-sm font-semibold text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal">
                  <span>{faq.question}</span>
                  <span
                    aria-hidden="true"
                    className="font-mono text-xs text-ink-secondary transition-transform group-open:rotate-45"
                  >
                    +
                  </span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-ink-secondary">
                  {faq.answer}
                </p>
              </details>
            ))}
          </div>
        </section>

        {/* Related Sibling Tools */}
        <section aria-labelledby="related-tools-heading" className="mt-12">
          <div className="flex items-center justify-between gap-4">
            <h2
              id="related-tools-heading"
              className="font-mono text-xs uppercase tracking-[0.14em] text-ink-secondary"
            >
              RELATED PLAYLIST TOOLS
            </h2>
            <Link
              href="/tools"
              className="inline-flex min-h-[44px] items-center px-2 text-xs font-medium text-ink-primary hover:text-signal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
            >
              All 7 tools →
            </Link>
          </div>
          <div className="mt-4 grid gap-4 sm:grid-cols-3">
            {relatedTools.map((sibling) => (
              <Link
                key={sibling.slug}
                href={`/tools/${sibling.slug}`}
                className="group rounded-lg border border-suite-hairline bg-suite-surface p-4 transition-colors hover:border-suite-strong hover:bg-suite-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal"
              >
                <p className="font-mono text-[10px] uppercase tracking-wider text-ink-secondary">
                  {sibling.badge}
                </p>
                <h3 className="mt-1.5 text-sm font-semibold text-ink-primary group-hover:text-signal">
                  {sibling.shortName}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
                  {sibling.subtitle}
                </p>
              </Link>
            ))}
          </div>
        </section>
      </main>

      <footer className="mt-12 border-t border-suite-hairline bg-suite-sidebar">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-ink-secondary sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>VidList Pro · Free YouTube playlist utilities &amp; Focus Triage</p>
          <div className="flex flex-wrap gap-2">
            <Link href="/" className="inline-flex min-h-[44px] items-center px-2 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal">
              Home
            </Link>
            <Link href="/search" className="inline-flex min-h-[44px] items-center px-2 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal">
              Free Search
            </Link>
            <Link href="/tools" className="inline-flex min-h-[44px] items-center px-2 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal">
              All Tools
            </Link>
            <Link href="/guides" className="inline-flex min-h-[44px] items-center px-2 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal">
              Guides
            </Link>
            <Link href="/library" className="inline-flex min-h-[44px] items-center px-2 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal">
              Library
            </Link>
            <Link href="/#waitlist" className="inline-flex min-h-[44px] items-center px-2 hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-signal">
              Join Waitlist
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

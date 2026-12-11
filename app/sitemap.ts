import type { MetadataRoute } from "next";
import { getSiteUrl, SEO_TOOLS } from "@/lib/seo-tools";
import { listPublishedGuides } from "@/server/harbor";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();
  const now = new Date();

  const staticEntries: MetadataRoute.Sitemap = [
    {
      url: `${siteUrl}/`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${siteUrl}/search`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/tools`,
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    ...SEO_TOOLS.map((tool) => ({
      url: `${siteUrl}/tools/${tool.slug}`,
      lastModified: now,
      changeFrequency: "weekly" as const,
      priority: 0.85,
    })),
    {
      url: `${siteUrl}/guides`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.8,
    },
  ];

  const publishedGuides = await listPublishedGuides({ limit: 500 });
  const guideEntries: MetadataRoute.Sitemap = publishedGuides.map((guide) => ({
    url: `${siteUrl}/guides/${guide.slug}`,
    lastModified: new Date(guide.updatedAt || guide.publishedAt),
    changeFrequency: "weekly",
    priority: 0.75,
  }));

  return [...staticEntries, ...guideEntries];
}

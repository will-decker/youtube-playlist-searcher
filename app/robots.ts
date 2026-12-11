import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/seo-tools";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = getSiteUrl();

  return {
    rules: [
      {
        userAgent: "*",
        allow: ["/", "/search", "/tools", "/guides"],
        disallow: ["/api/", "/library"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
  };
}

import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/app/",
          "/api/",
          "/admin/",
          "/internal/",
          "/auth/",
          "/billing/",
          "/landing-staging",
        ],
      },
    ],
    sitemap: "https://brand-forge.co.uk/sitemap.xml",
    host: "https://brand-forge.co.uk",
  };
}

import type { MetadataRoute } from "next";

const BASE_URL = "https://brand-forge.co.uk";

const PUBLIC_ROUTES = [
  "",
  "/how-it-works",
  "/pricing",
  "/solutions",
  "/website-intelligence",
  "/creative-intelligence",
  "/autopilot",
  "/scheduling",
  "/instagram",
  "/tiktok",
  "/facebook",
  "/linkedin",
  "/x",
  "/youtube",
  "/saas-marketing",
  "/small-business-marketing",
  "/docs",
  "/blog",
  "/privacy",
  "/terms",
] as const;

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();
  return PUBLIC_ROUTES.map((route) => ({
    url: `${BASE_URL}${route}`,
    lastModified,
    changeFrequency: route === "" || route === "/pricing" ? "weekly" : "monthly",
    priority: route === "" ? 1 : route === "/pricing" ? 0.9 : 0.7,
  }));
}

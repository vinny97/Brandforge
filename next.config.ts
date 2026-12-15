import type { NextConfig } from "next";

const isCloudflareBuild = process.env.BRANDFORGE_CLOUDFLARE_BUILD === "true";
const isCloudRunBuild = process.env.BRANDFORGE_CLOUD_RUN_BUILD === "true";

const nextConfig: NextConfig = {
  ...(isCloudRunBuild ? { output: "standalone" as const } : {}),
  async headers() {
    // Baseline browser protections for every route. CSP is intentionally
    // compatibility-first while third-party integrations are still optional;
    // it can be tightened to named origins once the production inventory is
    // stable.
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value:
              "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
          {
            key: "Content-Security-Policy",
            value:
              "default-src 'self'; base-uri 'self'; object-src 'none'; frame-ancestors 'none'; form-action 'self'; img-src 'self' data: blob: https:; media-src 'self' data: blob: https:; font-src 'self' data: https://fonts.gstatic.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; script-src 'self' 'unsafe-inline' 'unsafe-eval' https:; connect-src 'self' https: wss:; frame-src 'self' https:",
          },
        ],
      },
    ];
  },
  // Native packages are invoked only by server-side rendering jobs and must not
  // be traversed by Turbopack when compiling an App Route or Server Action.
  serverExternalPackages: isCloudflareBuild
    ? ["sharp"]
    : [
        "sharp",
        "@remotion/bundler",
        "@remotion/renderer",
        "remotion",
        "fabric",
      ],
  // Keep free-tier builds lean (Render free ≈ 512MB).
  productionBrowserSourceMaps: false,
  // Free Render (~512MB): runtime /_next/image + Sharp competes with the app
  // for CPU/RAM and makes landings feel broken. Serve static/public assets as
  // already-compressed files. Re-enable when on a larger plan + CDN if needed.
  images: {
    unoptimized: true,
  },
  experimental: {
    // Prefer lower peak memory during production builds when available.
    webpackMemoryOptimizations: true,
    cpus: 1,
    // Onboarding photo uploads allow up to 8 images of 12 MB each in one form submit.
    serverActions: {
      bodySizeLimit: "100mb",
    },
  },
  turbopack: {
    root: process.cwd(),
    resolveAlias: isCloudflareBuild
      ? {
          "@remotion/bundler":
            "./lib/brandforge/video/remotion-cloudflare-stub.ts",
          "@remotion/renderer":
            "./lib/brandforge/video/remotion-cloudflare-stub.ts",
        }
      : undefined,
  },
};

export default nextConfig;

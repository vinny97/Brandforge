import type { NextConfig } from "next";

const isCloudflareBuild = process.env.BRANDFORGE_CLOUDFLARE_BUILD === "true";

const nextConfig: NextConfig = {
  // Native packages are invoked only by server-side rendering jobs and must not
  // be traversed by Turbopack when compiling an App Route or Server Action.
  serverExternalPackages: isCloudflareBuild
    ? ["sharp"]
    : ["sharp", "@remotion/bundler", "@remotion/renderer"],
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

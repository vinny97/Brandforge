import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Native packages are invoked only by server-side rendering jobs and must not
  // be traversed by Turbopack when compiling an App Route or Server Action.
  serverExternalPackages: ["sharp", "@remotion/bundler", "@remotion/renderer"],
  turbopack: { root: process.cwd() },
};

export default nextConfig;

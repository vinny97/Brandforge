import "server-only";
import type { NextRequest } from "next/server";
import { getServerEnvironment } from "@/lib/config/env";

const OFFICIAL_ORIGIN = "https://brand-forge.co.uk";
const LEGACY_RENDER_ORIGIN = "https://brandforge-q23p.onrender.com";

function normalizeProductionOrigin(value: string) {
  const origin = new URL(value).origin;
  return process.env.NODE_ENV === "production" &&
    origin === LEGACY_RENDER_ORIGIN
    ? OFFICIAL_ORIGIN
    : origin;
}

/**
 * Returns the browser-visible origin when the app is running behind a proxy
 * such as Render. `request.nextUrl.origin` can otherwise be Render's internal
 * localhost address.
 */
export function getPublicOrigin(request: NextRequest) {
  const configuredUrl = getServerEnvironment().APP_URL;
  if (configuredUrl) return normalizeProductionOrigin(configuredUrl);

  const forwardedHost = request.headers
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const forwardedProtocol = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();

  if (forwardedHost) {
    const protocol =
      forwardedProtocol === "http" || forwardedProtocol === "https"
        ? forwardedProtocol
        : "https";
    return `${protocol}://${forwardedHost}`;
  }

  const renderExternalUrl = process.env.RENDER_EXTERNAL_URL;
  if (renderExternalUrl) return normalizeProductionOrigin(renderExternalUrl);

  return request.nextUrl.origin;
}

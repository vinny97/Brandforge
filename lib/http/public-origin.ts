import "server-only";
import type { NextRequest } from "next/server";
import { getServerEnvironment } from "@/lib/config/env";

/**
 * Returns the browser-visible origin when the app is running behind a proxy
 * such as Render. `request.nextUrl.origin` can otherwise be Render's internal
 * localhost address.
 */
export function getPublicOrigin(request: NextRequest) {
  const configuredUrl = getServerEnvironment().APP_URL;
  if (configuredUrl) return new URL(configuredUrl).origin;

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
  if (renderExternalUrl) return new URL(renderExternalUrl).origin;

  return request.nextUrl.origin;
}

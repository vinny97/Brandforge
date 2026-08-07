/**
 * Browser analytics (Umami) must only load from a public HTTPS origin.
 * Tailscale / private hosts trigger Chrome's Local Network Access prompt
 * and fail for visitors outside the operator's network.
 */

export type UmamiBrowserConfig = {
  scriptUrl: string;
  websiteId: string;
};

const PRIVATE_HOSTNAME_SUFFIXES = [".ts.net", ".local", ".localhost", ".internal"];

function isPrivateOrLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  if (!host || host === "localhost") return true;
  if (PRIVATE_HOSTNAME_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    return true;
  }

  // IPv4 private / loopback / link-local / CGNAT (includes Tailscale 100.64/10)
  const ipv4 = host.match(
    /^(?:(\d{1,3})\.){3}(\d{1,3})$/,
  );
  if (ipv4) {
    const parts = host.split(".").map((part) => Number(part));
    if (parts.length !== 4 || parts.some((n) => n > 255)) return true;
    const [a, b] = parts;
    if (a === 10) return true;
    if (a === 127) return true;
    if (a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  // IPv6 loopback / unique local / link-local
  if (host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80")) {
    return true;
  }

  return false;
}

/** Returns true only for https:// public hosts suitable for production analytics. */
export function isPublicUmamiScriptUrl(scriptUrl: string): boolean {
  let url: URL;
  try {
    url = new URL(scriptUrl.trim());
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  if (isPrivateOrLocalHostname(url.hostname)) return false;
  // Expect the usual Umami tracker path; allow any path on a public host.
  if (!url.pathname || url.pathname === "/") return false;
  return true;
}

/**
 * Resolve Umami browser config from env.
 * Returns null when unset or when the URL is not a safe public HTTPS origin.
 */
export function getUmamiBrowserConfig(
  environment: NodeJS.ProcessEnv | Record<string, string | undefined> = process.env,
): UmamiBrowserConfig | null {
  const scriptUrl = environment.NEXT_PUBLIC_UMAMI_SCRIPT_URL?.trim();
  const websiteId = environment.NEXT_PUBLIC_UMAMI_WEBSITE_ID?.trim();
  if (!scriptUrl || !websiteId) return null;
  if (!isPublicUmamiScriptUrl(scriptUrl)) return null;
  return { scriptUrl, websiteId };
}

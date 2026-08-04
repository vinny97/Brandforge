import { createHash } from "node:crypto";

/**
 * Normalise a customer-entered website to a stable domain key.
 * Does not perform network lookups (use assertSafeWebsiteUrl for that).
 */
export function normalizeOnboardingDomain(raw: string): {
  normalizedDomain: string;
  websiteUrl: string;
} {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) throw new Error("Enter your website.");
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw new Error("Enter a valid website address.");
  }
  if (!["http:", "https:"].includes(url.protocol))
    throw new Error("Only public HTTP and HTTPS websites are supported.");
  const host = url.hostname.replace(/^www\./, "");
  if (!host || host === "localhost" || host.endsWith(".local"))
    throw new Error("Enter a public business website.");
  if (!host.includes(".")) throw new Error("Enter a full website domain.");
  return {
    normalizedDomain: host,
    websiteUrl: `https://${host}/`,
  };
}

export function hashClientIp(ip: string | null | undefined) {
  if (!ip) return null;
  return createHash("sha256").update(ip).digest("hex").slice(0, 32);
}

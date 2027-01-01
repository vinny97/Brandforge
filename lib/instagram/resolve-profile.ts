import "server-only";

import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { parseInstagramProfileHandle } from "@/lib/onboarding/instagram-visual-analysis";
import { assertSafeWebsiteUrl } from "@/lib/websites/safe-analyzer";

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 BrandForge/1.0",
  Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
  "Accept-Language": "en-GB,en;q=0.9",
};

export type ResolvedInstagramProfile = {
  handle: string;
  profileUrl: string;
  source: "business_source" | "brand_source" | "website";
};

export function canonicalInstagramProfileUrl(handle: string) {
  return `https://www.instagram.com/${handle.replace(/^@/, "").trim().toLowerCase()}/`;
}

export function normaliseInstagramHandle(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const direct = /^@?([a-z0-9._]{1,30})$/i.exec(trimmed);
  if (direct) return direct[1]!.toLowerCase();
  const withProtocol = /^(?:www\.)?instagram\.com\//i.test(trimmed)
    ? `https://${trimmed}`
    : trimmed;
  return parseInstagramProfileHandle(withProtocol);
}

/** Extracts account-level Instagram handles from HTML (ignores post/reel links). */
export function extractInstagramHandlesFromHtml(html: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>();
  const matcher =
    /(?:https?:\/\/)?(?:www\.)?instagram\.com\/([A-Za-z0-9._]{1,30})(?:\/|\?|"|'|&|\s|$)/gi;
  for (const match of html.matchAll(matcher)) {
    const candidate = match[1];
    if (!candidate) continue;
    const handle = parseInstagramProfileHandle(
      `https://www.instagram.com/${candidate}/`,
    );
    if (!handle || seen.has(handle)) continue;
    seen.add(handle);
    found.push(handle);
  }
  return found;
}

async function fetchWebsiteHtml(initialUrl: string): Promise<string> {
  let current = await assertSafeWebsiteUrl(initialUrl);
  for (let redirects = 0; redirects <= 3; redirects += 1) {
    const response = await fetch(current, {
      redirect: "manual",
      headers: BROWSER_HEADERS,
      signal: AbortSignal.timeout(12_000),
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) return "";
      current = await assertSafeWebsiteUrl(new URL(location, current).toString());
      continue;
    }
    if (!response.ok) return "";
    const contentType = (response.headers.get("content-type") ?? "").toLowerCase();
    if (contentType && !contentType.includes("html")) return "";
    const html = await response.text();
    return html.slice(0, 1_500_000);
  }
  return "";
}

function handleFromStoredUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^@?[a-z0-9._]{1,30}$/i.test(trimmed) && !/[/:]/.test(trimmed)) {
    return trimmed.replace(/^@/, "").toLowerCase();
  }
  return parseInstagramProfileHandle(
    /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`,
  );
}

async function persistDiscoveredProfile(input: {
  database: SupabaseClient;
  workspaceId?: string;
  brandId: string;
  handle: string;
  profileUrl: string;
  websiteUrl: string;
}) {
  let workspaceId = input.workspaceId;
  if (!workspaceId) {
    const { data: brand } = await input.database
      .from("brands")
      .select("workspace_id")
      .eq("id", input.brandId)
      .maybeSingle();
    workspaceId =
      typeof brand?.workspace_id === "string" ? brand.workspace_id : undefined;
  }
  const now = new Date().toISOString();
  if (workspaceId) {
    const { error } = await input.database
      .from("business_source_records")
      .upsert(
        {
          workspace_id: workspaceId,
          brand_id: input.brandId,
          source_type: "PUBLIC_SOCIAL",
          source_url: input.profileUrl,
          platform: "INSTAGRAM",
          status: "DISCOVERED",
          metadata: {
            discoveredFrom: "website_html",
            websiteUrl: input.websiteUrl,
            handle: input.handle,
          },
        },
        { onConflict: "brand_id,source_url" },
      );
    if (error) {
      console.warn("Discovered Instagram source could not be stored", {
        brandId: input.brandId,
        code: error.code,
      });
    }
  }
  const hash = createHash("sha256")
    .update(`instagram-profile:${input.profileUrl}`)
    .digest("hex");
  const { error: sourceError } = await input.database
    .from("brand_sources")
    .upsert(
      {
        brand_id: input.brandId,
        source_type: "SOCIAL_PROFILE",
        source_url: input.profileUrl,
        source_title: "Instagram profile (discovered from website)",
        extracted_text: null,
        content_hash: hash,
        fetched_at: now,
        metadata: {
          discoveredFrom: "website_html",
          websiteUrl: input.websiteUrl,
          handle: input.handle,
        },
      },
      { onConflict: "brand_id,source_type,content_hash" },
    );
  if (sourceError) {
    console.warn("Discovered Instagram brand source could not be stored", {
      brandId: input.brandId,
      code: sourceError.code,
    });
  }
}

/**
 * Resolves a brand's Instagram profile from stored research/social records,
 * falling back to scanning the brand's website HTML for an Instagram link.
 */
export async function resolveBrandInstagramProfile(input: {
  database: SupabaseClient;
  brandId: string;
  workspaceId?: string;
  websiteUrl?: string | null;
}): Promise<ResolvedInstagramProfile | null> {
  const { data: research } = await input.database
    .from("business_source_records")
    .select("source_url")
    .eq("brand_id", input.brandId)
    .eq("source_type", "PUBLIC_SOCIAL")
    .ilike("source_url", "%instagram.com%")
    .order("created_at", { ascending: false })
    .limit(5);
  for (const row of Array.isArray(research) ? research : []) {
    const handle = handleFromStoredUrl(row?.source_url);
    if (handle) {
      return {
        handle,
        profileUrl: canonicalInstagramProfileUrl(handle),
        source: "business_source",
      };
    }
  }

  const { data: source } = await input.database
    .from("brand_sources")
    .select("source_url")
    .eq("brand_id", input.brandId)
    .eq("source_type", "SOCIAL_PROFILE")
    .ilike("source_url", "%instagram.com%")
    .order("fetched_at", { ascending: false })
    .limit(5);
  for (const row of Array.isArray(source) ? source : []) {
    const handle = handleFromStoredUrl(row?.source_url);
    if (handle) {
      return {
        handle,
        profileUrl: canonicalInstagramProfileUrl(handle),
        source: "brand_source",
      };
    }
  }

  let websiteUrl = input.websiteUrl?.trim() || "";
  if (!websiteUrl) {
    const { data: brand } = await input.database
      .from("brands")
      .select("website_url")
      .eq("id", input.brandId)
      .maybeSingle();
    websiteUrl =
      typeof brand?.website_url === "string" ? brand.website_url.trim() : "";
  }
  if (!websiteUrl) return null;

  try {
    const html = await fetchWebsiteHtml(websiteUrl);
    const handles = extractInstagramHandlesFromHtml(html);
    const handle = handles[0];
    if (!handle) return null;
    const profileUrl = canonicalInstagramProfileUrl(handle);
    await persistDiscoveredProfile({
      database: input.database,
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      handle,
      profileUrl,
      websiteUrl,
    });
    return { handle, profileUrl, source: "website" };
  } catch (error) {
    console.warn("Website Instagram discovery failed", {
      brandId: input.brandId,
      reason: error instanceof Error ? error.message.slice(0, 160) : "UNKNOWN",
    });
    return null;
  }
}

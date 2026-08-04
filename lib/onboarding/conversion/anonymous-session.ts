import "server-only";

import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { assertSafeWebsiteUrl } from "@/lib/websites/safe-analyzer";
import { hashClientIp, normalizeOnboardingDomain } from "./domain";

const RATE_LIMIT_DOMAIN_PER_HOUR = 8;
const RATE_LIMIT_IP_PER_HOUR = 20;

export type AnonymousQuickScanResult = {
  sessionId: string;
  claimToken: string;
  normalizedDomain: string;
  status: "COMPLETED" | "FAILED";
  detectedBusinessName?: string;
  detectedCategory?: string;
  detectedDescription?: string;
  detectedLogoUrl?: string;
  detectedColours?: string[];
  errorMessage?: string;
};

async function rateLimitOk(
  database: SupabaseClient,
  input: { domain: string; ipHash: string | null },
) {
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const { count: domainCount, error: domainError } = await database
    .from("anonymous_onboarding_sessions")
    .select("id", { count: "exact", head: true })
    .eq("normalized_domain", input.domain)
    .gte("created_at", since);
  if (domainError) throw domainError;
  if ((domainCount ?? 0) >= RATE_LIMIT_DOMAIN_PER_HOUR) return false;
  if (!input.ipHash) return true;
  const { count: ipCount, error: ipError } = await database
    .from("anonymous_onboarding_sessions")
    .select("id", { count: "exact", head: true })
    .eq("created_ip_hash", input.ipHash)
    .gte("created_at", since);
  if (ipError) throw ipError;
  return (ipCount ?? 0) < RATE_LIMIT_IP_PER_HOUR;
}

/**
 * Cost-controlled homepage-only quick scan for anonymous visitors.
 * Uses safe HTML fetch — not full Firecrawl deep scan.
 */
export async function createAnonymousQuickScan(
  database: SupabaseClient,
  input: {
    website: string;
    clientIp?: string | null;
    clientFingerprint?: string | null;
  },
): Promise<AnonymousQuickScanResult> {
  const { normalizedDomain, websiteUrl } = normalizeOnboardingDomain(
    input.website,
  );
  const ipHash = hashClientIp(input.clientIp);
  if (!(await rateLimitOk(database, { domain: normalizedDomain, ipHash }))) {
    throw new Error(
      "Too many scans for this website. Please try again later or create an account.",
    );
  }

  await assertSafeWebsiteUrl(websiteUrl);

  const { data: session, error: insertError } = await database
    .from("anonymous_onboarding_sessions")
    .insert({
      normalized_domain: normalizedDomain,
      website_url: websiteUrl,
      quick_scan_status: "RUNNING",
      created_ip_hash: ipHash,
      client_fingerprint: input.clientFingerprint ?? null,
    })
    .select("id,claim_token")
    .single();
  if (insertError || !session)
    throw insertError ?? new Error("Could not start website scan.");

  try {
    // Homepage-only cost-controlled scan (not full Firecrawl deep scan).
    const { SafeHtmlWebsiteAnalyzer } = await import(
      "@/lib/websites/safe-analyzer"
    );
    const analyzer = new SafeHtmlWebsiteAnalyzer({
      maximumPages: 1,
      maximumDepth: 0,
      timeoutMs: 15_000,
    });
    // Dummy ids — analyzer only uses url for fetch; no DB writes.
    const analysis = await analyzer.analyze({
      workspaceId: "00000000-0000-4000-8000-000000000000",
      brandId: "00000000-0000-4000-8000-000000000001",
      url: websiteUrl,
    });
    const colours = (analysis.prominentColours ?? []).slice(0, 6);
    const temporaryData = {
      websiteUrl,
      title: analysis.name ?? null,
      description: analysis.description ?? null,
      businessName: analysis.name ?? normalizedDomain,
      category: analysis.industryClues?.[0] ?? null,
      primaryOffering:
        analysis.products?.[0]?.name ?? analysis.services?.[0]?.name ?? null,
      logoUrl: analysis.logoUrl ?? null,
      colours,
      cta: analysis.callsToAction?.[0] ?? null,
      socialUrls: analysis.socialLinks ?? [],
      scanType: "ANONYMOUS_QUICK",
      scannedAt: new Date().toISOString(),
    };

    const { error: updateError } = await database
      .from("anonymous_onboarding_sessions")
      .update({
        quick_scan_status: "COMPLETED",
        detected_business_name: temporaryData.businessName,
        detected_category: temporaryData.category,
        detected_description: temporaryData.description,
        detected_logo_url: temporaryData.logoUrl,
        detected_colours: colours,
        temporary_data: temporaryData,
      })
      .eq("id", session.id);
    if (updateError) throw updateError;

    return {
      sessionId: session.id,
      claimToken: session.claim_token,
      normalizedDomain,
      status: "COMPLETED",
      detectedBusinessName: temporaryData.businessName ?? undefined,
      detectedCategory: temporaryData.category ?? undefined,
      detectedDescription: temporaryData.description ?? undefined,
      detectedLogoUrl: temporaryData.logoUrl ?? undefined,
      detectedColours: colours,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Website scan failed.";
    await database
      .from("anonymous_onboarding_sessions")
      .update({
        quick_scan_status: "FAILED",
        error_message: message.slice(0, 500),
      })
      .eq("id", session.id);
    return {
      sessionId: session.id,
      claimToken: session.claim_token,
      normalizedDomain,
      status: "FAILED",
      errorMessage: message,
    };
  }
}

export async function getAnonymousSessionByClaimToken(
  database: SupabaseClient,
  claimToken: string,
) {
  const { data, error } = await database
    .from("anonymous_onboarding_sessions")
    .select("*")
    .eq("claim_token", claimToken)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Attach an anonymous quick scan to a newly created workspace/brand.
 */
export async function claimAnonymousOnboardingSession(
  database: SupabaseClient,
  input: {
    claimToken: string;
    userId: string;
    workspaceId: string;
    brandId: string;
  },
) {
  const session = await getAnonymousSessionByClaimToken(
    database,
    input.claimToken,
  );
  if (!session) throw new Error("That website preview has expired. Start again.");
  if (session.claimed_at && session.claimed_by_user_id !== input.userId)
    throw new Error("That website preview is already linked to another account.");

  if (!session.claimed_at) {
    const { error } = await database
      .from("anonymous_onboarding_sessions")
      .update({
        claimed_by_user_id: input.userId,
        claimed_workspace_id: input.workspaceId,
        claimed_brand_id: input.brandId,
        claimed_at: new Date().toISOString(),
      })
      .eq("id", session.id)
      .is("claimed_at", null);
    if (error) throw error;
  }

  await database
    .from("workspace_onboarding")
    .update({ anonymous_session_id: session.id })
    .eq("workspace_id", input.workspaceId);

  try {
    const { conversionFunnelEvents, recordConversionFunnelEvent } = await import(
      "./analytics"
    );
    await recordConversionFunnelEvent(database, {
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      eventName: conversionFunnelEvents.SESSION_CLAIMED,
      metadata: {
        session_id: session.id,
        domain: session.normalized_domain,
      },
    });
  } catch {
    // ignore
  }

  return session;
}

export function fingerprintFromRequest(parts: string[]) {
  return createHash("sha256").update(parts.filter(Boolean).join("|")).digest("hex").slice(0, 40);
}

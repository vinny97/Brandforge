"use server";

import { createHash, randomUUID } from "node:crypto";
import sharp from "sharp";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import {
  requireWorkspaceAccess,
  setCurrentWorkspace,
} from "@/lib/auth/workspace-access";
import {
  isConversionOnboardingEnabledForWorkspace,
  isConversionOnboardingV1Enabled,
  isFastDeepBusinessScanEnabled,
  isFirecrawlBusinessScanEnabled,
  isPostRegistrationOnboardingEnabled,
} from "@/lib/config/features";
import { claimAnonymousOnboardingSession } from "@/lib/onboarding/conversion";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { brandProfileInputSchema } from "@/lib/domain/schemas";
import { WebsiteAnalysisError } from "@/lib/domain/errors";
import { SafeHtmlWebsiteAnalyzer } from "@/lib/websites/safe-analyzer";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { getServerEnvironment } from "@/lib/config/env";
import { scheduleDaysForFrequency } from "@/lib/content/post-service";
import { formatDateKey, zonedDateTimeToUtc } from "@/lib/content/scheduling";
import { getCreativeIntelligenceProvider } from "@/lib/brandforge/provider-registry";
import { normaliseWebsiteUrl } from "@/lib/brandforge/url-safety";
import type { BrandProfile } from "@/lib/brandforge/domain";
import {
  chooseTargetAudience,
  conciseIndustry,
  oneLineSummary,
} from "@/lib/websites/profile-heuristics";
import { validateBusinessDescription } from "@/lib/business-research/synthesis";
import { safeOnboardingReturnPath } from "@/lib/onboarding/state";
import {
  publicProfileFields,
  publicProfileUrl,
} from "@/lib/onboarding/public-profiles";
import { BusinessResearchService } from "@/lib/business-research/service";
import { isStripeBillingEnabled } from "@/lib/billing/config";
import {
  billingGateIsRequired,
  billingStatusAllowsAccess,
} from "@/lib/billing/policies";
import { getWorkspaceBilling } from "@/lib/billing/stripe";
import { getInternalTestWorkspaceForWorkspace } from "@/lib/internal-testing/access";
import { isInternalAdminEmail } from "@/lib/brandforge/page-context";

function slugify(value: string) {
  return (
    value
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "workspace"
  );
}

function listFromForm(value: FormDataEntryValue | null) {
  return String(value ?? "")
    .split(/[\n,]+/)
    .map((item) => item.trim())
    .filter(Boolean);
}

function textFromForm(formData: FormData, key: string, maximumLength: number) {
  return String(formData.get(key) ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maximumLength);
}

function websiteFromForm(value: FormDataEntryValue | null) {
  const input = String(value ?? "").trim();
  if (!input) return "";
  try {
    return normaliseWebsiteUrl(input);
  } catch (error) {
    throw new Error(
      error &&
        typeof error === "object" &&
        "userMessage" in error &&
        typeof error.userMessage === "string"
        ? error.userMessage
        : "Enter a public website address, such as example.com.",
    );
  }
}

function fallbackBrandProfile(
  brand: Record<string, unknown>,
  result: Awaited<ReturnType<SafeHtmlWebsiteAnalyzer["analyze"]>>,
  sources: Array<{ id: string }>,
): BrandProfile {
  const sourceIds = sources.slice(0, 6).map((source) => source.id);
  const summary = result.description || "";
  const evidence = result.pages.map((page) => page.bodyText).join("\n");
  return {
    name: result.name || String(brand.name),
    industry: conciseIndustry(null, evidence),
    shortDescription: oneLineSummary(summary),
    longDescription: summary ? summary.slice(0, 4_000) : null,
    mission: null,
    valueProposition: null,
    audiences: [],
    products: result.products.slice(0, 50).map((product) => ({
      name: product.name,
      description: product.description || "",
      url: null,
      priceText: null,
      benefits: [],
      features: [],
      approvedClaims: [],
      sourceIds,
    })),
    services: result.services.slice(0, 50).map((service) => ({
      name: service.name,
      description: service.description || "",
      url: null,
      benefits: [],
      approvedClaims: [],
      sourceIds,
    })),
    differentiators: [],
    proofPoints: [],
    voice: {
      summary: "Website language captured for review.",
      attributes: ["Clear", "Approachable"],
      preferredPhrases: [],
      bannedPhrases: [],
    },
    visual: {
      colours: result.prominentColours
        .filter((colour) => /^#[0-9a-f]{6}$/i.test(colour))
        .slice(0, 8),
      headingFont: result.headingFont || result.fonts[0] || null,
      bodyFont: result.bodyFont || result.fonts[1] || result.fonts[0] || null,
      style: "Based on the current website presentation.",
      logoUrls: result.logoUrl ? [result.logoUrl] : [],
    },
    socialUrls: result.socialLinks.slice(0, 12),
    suggestedPillars: [
      {
        name: "Products and services",
        description: "What the business offers and why it matters.",
        targetPercentage: 40,
      },
      {
        name: "Helpful expertise",
        description: "Useful guidance connected to the business.",
        targetPercentage: 30,
      },
      {
        name: "Brand story",
        description: "People, values and behind-the-scenes context.",
        targetPercentage: 30,
      },
    ],
    confidence: 0.45,
    incomplete: [
      "Confirm the target audience",
      "Confirm the brand voice",
      "Review products and services",
    ],
  };
}

export async function createWorkspaceAndBrand(formData: FormData) {
  const user = await requireUser();
  const businessName = String(formData.get("businessName") ?? "").trim();
  const workspaceName =
    String(formData.get("workspaceName") ?? "").trim() || businessName;
  const businessCategory = textFromForm(formData, "businessCategory", 120);
  const location = textFromForm(formData, "location", 120);
  const returnTo = safeOnboardingReturnPath(
    String(formData.get("returnTo") ?? ""),
  );

  const redirectToWorkspaceError = (message: string): never => {
    const query = new URLSearchParams({ error: message });
    if (returnTo && returnTo !== "/app") query.set("returnTo", returnTo);
    redirect(`/app/onboarding?${query.toString()}`);
  };

  if (workspaceName.length < 2 || businessName.length < 2) {
    redirectToWorkspaceError("Enter your business name (at least 2 characters).");
  }

  let websiteUrl = "";
  try {
    websiteUrl = websiteFromForm(formData.get("websiteUrl"));
  } catch (error) {
    redirectToWorkspaceError(
      error instanceof Error && error.message
        ? error.message
        : "Enter a public website address, such as example.com.",
    );
  }

  const manualSocialUrls = [
    ...new Set(
      publicProfileFields
        .map((profile) => {
          const value = String(
            formData.get(profile.field) ??
              formData.get(profile.legacyField) ??
              "",
          );
          if (!value.trim()) return "";
          try {
            return websiteFromForm(publicProfileUrl(profile.platform, value));
          } catch {
            return "";
          }
        })
        .filter(Boolean),
    ),
  ];
  const admin = createSupabaseAdminClient();
  const slug = `${slugify(workspaceName)}-${randomUUID().slice(0, 6)}`;
  const onboardingEnabled = isPostRegistrationOnboardingEnabled();
  const onboardingKey = createHash("sha256")
    .update([user.id, businessName.trim().toLowerCase(), websiteUrl].join("|"))
    .digest("hex");
  const { data: created, error: createError } = await (
    await createSupabaseServerClient()
  )
    .rpc("create_post_registration_workspace", {
      p_workspace_name: workspaceName,
      p_workspace_slug: slug,
      p_business_name: businessName,
      p_website_url: websiteUrl || null,
      p_business_category: businessCategory || null,
      p_owner_user_id: user.id,
      p_onboarding_key: onboardingKey,
      p_create_onboarding: onboardingEnabled,
    })
    .single();
  if (createError || !created)
    throw createError ?? new Error("We could not create that workspace.");
  const createdWorkspace = created as {
    workspace_id: string;
    brand_id: string;
  };
  const workspace = { id: createdWorkspace.workspace_id };
  const brand = { id: createdWorkspace.brand_id };
  if (location) {
    try {
      await admin.from("brand_facts").upsert(
        {
          brand_id: brand.id,
          fact_type: "IDENTITY",
          key: "location",
          value_text: location,
          confidence: 1,
          approval_status: "CONFIRMED",
          origin: "CONFIRMED",
        },
        { onConflict: "brand_id,fact_type,key" },
      );
    } catch {
      // Optional location hint must never block workspace creation.
    }
  }
  const onboardingClaim = String(
    formData.get("onboardingClaim") ?? formData.get("claimToken") ?? "",
  ).trim();
  if (onboardingEnabled) {
    if (manualSocialUrls.length) {
      const { error: sourcesError } = await admin
        .from("business_source_records")
        .upsert(
          manualSocialUrls.map((source_url) => ({
            workspace_id: workspace.id,
            brand_id: brand.id,
            source_type: "CUSTOMER_CONFIRMED",
            source_url,
            status: "MANUALLY_ADDED",
            confirmed_by_user_id: user.id,
            confirmed_at: new Date().toISOString(),
          })),
          { onConflict: "brand_id,source_url" },
        );
      if (sourcesError) throw sourcesError;
    }
    if (isConversionOnboardingV1Enabled() && onboardingClaim) {
      try {
        const session = await claimAnonymousOnboardingSession(admin, {
          claimToken: onboardingClaim,
          userId: user.id,
          workspaceId: workspace.id,
          brandId: brand.id,
        });
        const temp =
          session.temporary_data && typeof session.temporary_data === "object"
            ? (session.temporary_data as Record<string, unknown>)
            : {};
        const claimedWebsite =
          typeof temp.websiteUrl === "string"
            ? temp.websiteUrl
            : session.website_url;
        const claimedName =
          typeof temp.businessName === "string"
            ? temp.businessName
            : session.detected_business_name;
        const brandPatch: Record<string, string> = {};
        if (!websiteUrl && claimedWebsite)
          brandPatch.website_url = claimedWebsite;
        if (!businessName && claimedName) brandPatch.name = claimedName;
        if (session.detected_description)
          brandPatch.short_description = session.detected_description;
        if (!businessCategory && session.detected_category)
          brandPatch.industry = session.detected_category;
        if (Object.keys(brandPatch).length) {
          await admin.from("brands").update(brandPatch).eq("id", brand.id);
        }
      } catch (error) {
        console.warn("Anonymous onboarding claim failed", {
          reason: error instanceof Error ? error.message : "UNKNOWN",
        });
      }
    }
  }
  await setCurrentWorkspace(workspace.id);
  if (onboardingEnabled && websiteUrl && isFirecrawlBusinessScanEnabled()) {
    const scan = await new BusinessResearchService(admin).startFastScan({
      workspaceId: workspace.id,
      brandId: brand.id,
      userId: user.id,
      requestedUrl: websiteUrl,
    });
    redirect(
      `/app/onboarding?brandId=${brand.id}&step=scan&runId=${scan.runId}${returnTo !== "/app" ? `&returnTo=${encodeURIComponent(returnTo)}` : ""}`,
    );
  }
  const nextPath = `/app/onboarding?brandId=${brand.id}&step=${websiteUrl ? "analyse" : "review"}${returnTo !== "/app" ? `&returnTo=${encodeURIComponent(returnTo)}` : ""}`;
  redirect(nextPath);
}

export async function analyseBrandWebsite(brandId: string, formData: FormData) {
  const user = await requireUser();
  const safeReturnTo = safeOnboardingReturnPath(
    String(formData.get("returnTo") ?? ""),
  );
  const returnToQuery =
    safeReturnTo === "/app"
      ? ""
      : `&returnTo=${encodeURIComponent(safeReturnTo)}`;
  const admin = createSupabaseAdminClient();
  const { data: brand, error } = await admin
    .from("brands")
    .select("*")
    .eq("id", brandId)
    .single();
  if (error) throw error;
  await requireWorkspaceAccess(user.id, brand.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  if (!brand.website_url)
    redirect(`/app/onboarding?brandId=${brandId}&step=review${returnToQuery}`);
  await admin
    .from("brands")
    .update({ onboarding_status: "ANALYSING" })
    .eq("id", brandId);
  let analysisOutcome: "complete" | "partial" = "complete";
  try {
    const result = await new SafeHtmlWebsiteAnalyzer().analyze({
      workspaceId: brand.workspace_id,
      brandId,
      url: brand.website_url,
    });
    const sourceRows = result.pages.map((page) => ({
      brand_id: brandId,
      source_type:
        page.pageType === "product" ? "PRODUCT_PAGE" : "WEBSITE_PAGE",
      source_url: page.url,
      source_title: page.title,
      extracted_text: page.bodyText,
      content_hash: page.contentHash,
      fetched_at: new Date().toISOString(),
      metadata: {
        description: page.description,
        headings: page.headings,
        pageType: page.pageType,
        ...page.metadata,
      },
    }));
    const { data: persistedSources, error: sourceError } = await admin
      .from("brand_sources")
      .upsert(sourceRows, {
        onConflict: "brand_id,source_type,content_hash",
      })
      .select("id, source_title, extracted_text");
    if (sourceError) {
      analysisOutcome = "partial";
      console.warn("Website sources could not use the expanded Brand Brain", {
        brandId,
        code: sourceError.code,
      });
    }
    const savedSources = sourceError
      ? result.pages.map((page) => ({
          id: randomUUID(),
          source_title: page.title,
          extracted_text: page.bodyText,
        }))
      : (persistedSources ?? []);
    const evidenceSources = savedSources.slice(0, 12).map((source) => ({
      id: source.id,
      title: source.source_title ?? undefined,
      content: (source.extracted_text ?? "").slice(0, 20_000),
    }));

    let profile: BrandProfile;
    try {
      const synthesis =
        await getCreativeIntelligenceProvider().generateBrandProfile({
          sources: evidenceSources,
        });
      profile = synthesis.data;
    } catch (synthesisError) {
      analysisOutcome = "partial";
      console.info("Using deterministic website facts for brand synthesis", {
        brandId,
        reason:
          synthesisError instanceof Error
            ? synthesisError.name
            : "Unknown error",
      });
      profile = fallbackBrandProfile(brand, result, savedSources);
    }

    const evidence = result.pages.map((page) => page.bodyText).join("\n");
    const targetAudience =
      chooseTargetAudience(
        profile.audiences.slice(0, 3).map((audience) => audience.description),
        result.audienceClues,
      ) ||
      brand.target_audience ||
      "Please confirm the primary customer audience.";
    const descriptionCandidate = oneLineSummary(
      profile.shortDescription || result.description || brand.short_description,
    );
    const descriptionValidation = validateBusinessDescription({
      description: descriptionCandidate,
      hasOfferingEvidence: Boolean(
        result.products.length || result.services.length || brand.industry,
      ),
    });
    const shortDescription = descriptionValidation.valid
      ? descriptionValidation.description
      : null;
    const coreProfile = {
      name: profile.name || result.name || brand.name,
      industry:
        conciseIndustry(profile.industry, evidence) ||
        conciseIndustry(result.industryClues[0], evidence) ||
        brand.industry,
      short_description: shortDescription,
      detailed_description:
        profile.longDescription ||
        result.description ||
        brand.detailed_description ||
        null,
      mission: profile.mission || brand.mission,
      target_audience: targetAudience,
      brand_voice:
        profile.voice.attributes.join(", ") ||
        brand.brand_voice ||
        "Clear, Approachable",
      visual_style:
        profile.visual.style ||
        brand.visual_style ||
        "Based on the current website presentation",
      primary_colour:
        result.prominentColours[0] ||
        profile.visual.colours[0] ||
        brand.primary_colour,
      secondary_colour:
        result.prominentColours[1] ||
        profile.visual.colours[1] ||
        brand.secondary_colour,
      accent_colour:
        result.prominentColours[2] ||
        profile.visual.colours[2] ||
        brand.accent_colour,
      default_call_to_action:
        oneLineSummary(
          result.callsToAction[0] ||
            brand.default_call_to_action ||
            "Learn more",
          60,
        ) || "Learn more",
      onboarding_status: "REVIEW_REQUIRED",
    };
    const { error: expandedBrandError } = await admin
      .from("brands")
      .update({
        ...coreProfile,
        long_description: profile.longDescription,
        value_proposition: profile.valueProposition,
        brand_voice_summary: profile.voice.summary,
        heading_font:
          profile.visual.headingFont ||
          result.headingFont ||
          result.fonts[0] ||
          null,
        body_font:
          profile.visual.bodyFont ||
          result.bodyFont ||
          result.fonts[1] ||
          result.fonts[0] ||
          null,
        analysis_status: "NEEDS_CONFIRMATION",
        last_analysed_at: new Date().toISOString(),
      })
      .eq("id", brandId);
    const expandedSchemaAvailable = !expandedBrandError && !sourceError;
    if (expandedBrandError) {
      analysisOutcome = "partial";
      const { error: coreBrandError } = await admin
        .from("brands")
        .update(coreProfile)
        .eq("id", brandId);
      if (coreBrandError) throw coreBrandError;
    }

    if (expandedSchemaAvailable) {
      const deletionResults = await Promise.all([
        admin
          .from("brand_facts")
          .delete()
          .eq("brand_id", brandId)
          .eq("origin", "INFERRED"),
        admin
          .from("brand_audiences")
          .delete()
          .eq("brand_id", brandId)
          .eq("provenance", "INFERRED"),
        admin
          .from("products_services")
          .delete()
          .eq("brand_id", brandId)
          .eq("provenance", "INFERRED"),
        admin
          .from("brand_proof_points")
          .delete()
          .eq("brand_id", brandId)
          .eq("provenance", "INFERRED"),
        admin
          .from("brand_content_pillars")
          .delete()
          .eq("brand_id", brandId)
          .eq("provenance", "INFERRED"),
      ]);
      if (deletionResults.some((result) => result.error))
        analysisOutcome = "partial";
    }

    const allSourceIds = (savedSources ?? []).map((source) => source.id);
    const persistenceResults = expandedSchemaAvailable
      ? await Promise.all([
          profile.differentiators.length
            ? admin.from("brand_facts").insert(
                profile.differentiators.map((fact, index) => ({
                  brand_id: brandId,
                  fact_type: "DIFFERENTIATOR",
                  key: `differentiator_${index + 1}`,
                  value_text: fact.value,
                  confidence: fact.confidence,
                  source_ids: fact.sourceIds,
                  origin: "INFERRED",
                })),
              )
            : Promise.resolve(),
          profile.audiences.length
            ? admin.from("brand_audiences").insert(
                profile.audiences.map((audience, index) => ({
                  brand_id: brandId,
                  name: audience.name,
                  description: audience.description,
                  pains: audience.pains,
                  desires: audience.desires,
                  objections: audience.objections,
                  priority: Math.max(1, 100 - index * 10),
                  provenance: "INFERRED",
                })),
              )
            : Promise.resolve(),
          profile.products.length || profile.services.length
            ? admin.from("products_services").insert([
                ...profile.products.map((product) => ({
                  brand_id: brandId,
                  type: "PRODUCT",
                  name: product.name,
                  description: product.description,
                  short_description: product.description.slice(0, 240),
                  url: product.url,
                  price_text: product.priceText,
                  benefits: product.benefits,
                  features: product.features,
                  approved_claims: product.approvedClaims,
                  source_id: product.sourceIds[0] ?? null,
                  provenance: "INFERRED",
                })),
                ...profile.services.map((service) => ({
                  brand_id: brandId,
                  type: "SERVICE",
                  name: service.name,
                  description: service.description,
                  short_description: service.description.slice(0, 240),
                  url: service.url,
                  benefits: service.benefits,
                  approved_claims: service.approvedClaims,
                  source_id: service.sourceIds[0] ?? null,
                  provenance: "INFERRED",
                })),
              ])
            : Promise.resolve(),
          profile.proofPoints.length
            ? admin.from("brand_proof_points").insert(
                profile.proofPoints.map((proof) => ({
                  brand_id: brandId,
                  proof_type: proof.type,
                  value: proof.value,
                  source_id: proof.sourceIds[0] ?? null,
                  approval_status: "INFERRED",
                  confidence: proof.confidence,
                  provenance: "INFERRED",
                })),
              )
            : Promise.resolve(),
          profile.suggestedPillars.length
            ? admin.from("brand_content_pillars").insert(
                profile.suggestedPillars.map((pillar) => ({
                  brand_id: brandId,
                  name: pillar.name,
                  description: pillar.description,
                  target_percentage: pillar.targetPercentage,
                  provenance: "INFERRED",
                })),
              )
            : Promise.resolve(),
          admin.from("brand_facts").insert({
            brand_id: brandId,
            fact_type: "IDENTITY",
            key: "social_urls",
            value_json: profile.socialUrls,
            confidence: profile.confidence,
            source_ids: allSourceIds,
            origin: "INFERRED",
          }),
        ])
      : [];
    const persistenceFailure = persistenceResults.find(
      (result) =>
        result &&
        typeof result === "object" &&
        "error" in result &&
        result.error,
    );
    if (persistenceFailure) {
      analysisOutcome = "partial";
      console.warn("Some optional Brand Brain details were not saved", {
        brandId,
      });
    }
  } catch (analysisError) {
    console.warn("Website analysis could not read enough public content", {
      brandId,
      code:
        analysisError instanceof WebsiteAnalysisError
          ? analysisError.code
          : "WEBSITE_ANALYSIS_FAILED",
      message:
        analysisError instanceof Error
          ? analysisError.message
          : "Website analysis failed.",
    });
    await admin
      .from("brands")
      .update({ onboarding_status: "FAILED" })
      .eq("id", brandId);
    const reason =
      analysisError instanceof WebsiteAnalysisError
        ? analysisError.message
        : "We reached the website but could not finish the scan. Please retry.";
    redirect(
      `/app/onboarding?brandId=${brandId}&step=analyse&analysis=failed&reason=${encodeURIComponent(reason)}${returnToQuery}`,
    );
  }
  redirect(
    `/app/onboarding?brandId=${brandId}&step=review${
      analysisOutcome === "partial" ? "&analysis=partial" : ""
    }${returnToQuery}`,
  );
}

export async function saveBrandProfile(formData: FormData) {
  const user = await requireUser();
  const brandId = String(formData.get("brandId") ?? "");
  const parsed = brandProfileInputSchema.safeParse({
    brandId,
    name: textFromForm(formData, "name", 120),
    websiteUrl: websiteFromForm(formData.get("websiteUrl")),
    industry: textFromForm(formData, "industry", 120),
    shortDescription: textFromForm(formData, "shortDescription", 240),
    detailedDescription: String(formData.get("detailedDescription") ?? "")
      .trim()
      .slice(0, 2_000),
    targetAudience: String(formData.get("targetAudience") ?? "")
      .trim()
      .slice(0, 600),
    brandVoice: textFromForm(formData, "brandVoice", 120),
    visualStyle: textFromForm(formData, "visualStyle", 120),
    primaryColour: textFromForm(formData, "primaryColour", 7),
    secondaryColour: textFromForm(formData, "secondaryColour", 7),
    accentColour: textFromForm(formData, "accentColour", 7),
    defaultCallToAction: textFromForm(formData, "defaultCallToAction", 60),
    brandGuidelines: String(formData.get("brandGuidelines") ?? "")
      .trim()
      .slice(0, 3_000),
    requiredPhrases: listFromForm(formData.get("requiredPhrases"))
      .slice(0, 30)
      .map((value) => value.slice(0, 120)),
    prohibitedWords: listFromForm(formData.get("prohibitedWords"))
      .slice(0, 50)
      .map((value) => value.slice(0, 80)),
  });
  if (!parsed.success)
    redirect(
      `/app/onboarding?brandId=${encodeURIComponent(brandId)}&step=review&profile=invalid&reason=${encodeURIComponent(parsed.error.issues[0]?.message || "Review the brand details.")}`,
    );
  const admin = createSupabaseAdminClient();
  const { data: brand, error } = await admin
    .from("brands")
    .select("workspace_id")
    .eq("id", parsed.data.brandId)
    .single();
  if (error) throw error;
  await requireWorkspaceAccess(user.id, brand.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const { error: updateError } = await admin
    .from("brands")
    .update({
      name: parsed.data.name,
      website_url: parsed.data.websiteUrl || null,
      industry: parsed.data.industry,
      short_description: parsed.data.shortDescription,
      detailed_description: parsed.data.detailedDescription,
      target_audience: parsed.data.targetAudience,
      brand_voice: parsed.data.brandVoice,
      visual_style: parsed.data.visualStyle,
      primary_colour: parsed.data.primaryColour,
      secondary_colour: parsed.data.secondaryColour,
      accent_colour: parsed.data.accentColour,
      default_call_to_action: parsed.data.defaultCallToAction,
      brand_guidelines: parsed.data.brandGuidelines,
      required_phrases: parsed.data.requiredPhrases,
      prohibited_words: parsed.data.prohibitedWords,
      onboarding_status: "REVIEW_REQUIRED",
    })
    .eq("id", parsed.data.brandId);
  if (updateError)
    redirect(
      `/app/onboarding?brandId=${parsed.data.brandId}&step=review&profile=invalid&reason=${encodeURIComponent("We could not save the brand profile. Please try again.")}`,
    );
  redirect(`/app/autopilot?brand=${encodeURIComponent(parsed.data.brandId)}`);
}

function redirectToBusinessReviewError(input: {
  brandId: string;
  message: string;
  returnTo?: string;
}): never {
  const params = new URLSearchParams({
    brandId: input.brandId,
    step: "review",
    profile: "invalid",
    reason: input.message,
  });
  if (input.returnTo && input.returnTo !== "/app")
    params.set("returnTo", input.returnTo);
  redirect(`/app/onboarding?${params.toString()}`);
}

export async function confirmCoreBusinessProfile(formData: FormData) {
  const user = await requireUser();
  const brandId = String(formData.get("brandId") ?? "");
  const name = textFromForm(formData, "name", 120);
  const industry = textFromForm(formData, "industry", 120);
  const returnTo = safeOnboardingReturnPath(
    String(formData.get("returnTo") ?? ""),
  );
  const confirmedResearchRunId = textFromForm(formData, "runId", 80);
  let websiteUrl = "";
  try {
    websiteUrl = websiteFromForm(formData.get("websiteUrl"));
  } catch (error) {
    redirectToBusinessReviewError({
      brandId,
      returnTo,
      message:
        error instanceof Error
          ? error.message
          : "Enter a valid public website address.",
    });
  }
  const shortDescription = textFromForm(formData, "shortDescription", 500);
  const { meaningfulOfferingCandidates } =
    await import("@/lib/business-research/synthesis");
  // Prefer newline-separated tags from TagMultiSelect; still accept commas.
  const offerings = meaningfulOfferingCandidates(
    listFromForm(formData.get("offerings")).slice(0, 40),
  )
    .slice(0, 30)
    .map((name) => name.slice(0, 200));
  const validation = validateBusinessDescription({
    description: shortDescription,
    hasOfferingEvidence: Boolean(industry || offerings.length),
    allowConciseDescription: true,
  });
  const humanDescriptionOk =
    validation.valid || shortDescription.trim().length >= 10;
  if (!name || !industry || !humanDescriptionOk)
    redirectToBusinessReviewError({
      brandId,
      returnTo,
      message:
        "Confirm a business name, category, and a short description (at least 10 characters) before continuing.",
    });
  const admin = createSupabaseAdminClient();
  const { data: brand, error } = await admin
    .from("brands")
    .select("workspace_id")
    .eq("id", brandId)
    .single();
  if (error || !brand)
    redirectToBusinessReviewError({
      brandId,
      returnTo,
      message:
        "We could not load this business. Refresh the page and try again.",
    });
  try {
    await requireWorkspaceAccess(user.id, brand.workspace_id, [
      "OWNER",
      "ADMIN",
    ]);
  } catch {
    redirectToBusinessReviewError({
      brandId,
      returnTo,
      message: "You no longer have access to update this business.",
    });
  }
  const savedDescription = validation.description ?? shortDescription.trim();
  const { error: brandError } = await admin
    .from("brands")
    .update({
      name,
      industry,
      website_url: websiteUrl || null,
      short_description: savedDescription,
      detailed_description: savedDescription,
      // Audience guesses are deliberately not collected during onboarding.
      // Clearing the field also removes any previous scan-derived guess.
      target_audience: null,
      onboarding_status: "COMPLETE",
      onboarding_completed_at: new Date().toISOString(),
      confirmed_at: new Date().toISOString(),
    })
    .eq("id", brandId);
  if (brandError)
    redirectToBusinessReviewError({
      brandId,
      returnTo,
      message: "We could not save your business details. Please try again.",
    });
  const confirmedSourceIds = formData
    .getAll("confirmedSourceIds")
    .map(String)
    .filter(Boolean);
  const confirmedAssetIds = formData
    .getAll("confirmedAssetIds")
    .map(String)
    .filter(Boolean);
  const confirmationResults = await Promise.all([
    admin
      .from("business_source_records")
      .update({
        status: "CONFIRMED",
        confirmed_by_user_id: user.id,
        confirmed_at: new Date().toISOString(),
      })
      .eq("brand_id", brandId)
      .in(
        "id",
        confirmedSourceIds.length
          ? confirmedSourceIds
          : ["00000000-0000-0000-0000-000000000000"],
      ),
    admin
      .from("business_fact_evidence")
      .update({
        confirmation_status: "CONFIRMED",
        confirmed_by_user_id: user.id,
        confirmed_at: new Date().toISOString(),
      })
      .eq("brand_id", brandId)
      .eq("field_type", "BUSINESS_DESCRIPTION")
      .eq("confirmation_status", "PROPOSED"),
    confirmedAssetIds.length
      ? admin
          .from("business_research_assets")
          .update({ approval_status: "APPROVED" })
          .eq("brand_id", brandId)
          .in("id", confirmedAssetIds)
      : Promise.resolve({ error: null }),
  ]);
  if (confirmationResults.some((result) => result.error))
    redirectToBusinessReviewError({
      brandId,
      returnTo,
      message:
        "Your business was saved, but confirmation did not finish. Please try again.",
    });
  {
    const { data: existing, error: offeringsError } = await admin
      .from("products_services")
      .select("id,name,is_active")
      .eq("brand_id", brandId);
    if (offeringsError)
      redirectToBusinessReviewError({
        brandId,
        returnTo,
        message:
          "We could not check your products and services. Please try again.",
      });
    const confirmedNames = new Set(
      offerings.map((offering) => offering.toLowerCase()),
    );
    const existingNames = new Set(
      (existing ?? []).map((item) => item.name.toLowerCase()),
    );
    const missing = offerings.filter(
      (offering) => !existingNames.has(offering.toLowerCase()),
    );
    // Drop inferred junk the customer did not keep (www, slogans, nav chrome).
    const toDeactivate = (existing ?? []).filter(
      (item) =>
        item.is_active !== false &&
        !confirmedNames.has(String(item.name).toLowerCase()),
    );
    if (toDeactivate.length) {
      const { error: deactivateError } = await admin
        .from("products_services")
        .update({ is_active: false })
        .in(
          "id",
          toDeactivate.map((item) => item.id),
        );
      if (deactivateError)
        redirectToBusinessReviewError({
          brandId,
          returnTo,
          message:
            "We could not update your products and services. Please try again.",
        });
    }
    // Re-activate any confirmed rows that were previously deactivated.
    const toReactivate = (existing ?? []).filter(
      (item) =>
        item.is_active === false &&
        confirmedNames.has(String(item.name).toLowerCase()),
    );
    if (toReactivate.length) {
      await admin
        .from("products_services")
        .update({ is_active: true, provenance: "CONFIRMED" })
        .in(
          "id",
          toReactivate.map((item) => item.id),
        );
    }
    if (missing.length) {
      const { error: insertOfferingsError } = await admin
        .from("products_services")
        .insert(
          missing.map((name) => ({
            brand_id: brandId,
            type: "PRODUCT",
            name,
            short_description: null,
            provenance: "CONFIRMED",
          })),
        );
      if (insertOfferingsError)
        redirectToBusinessReviewError({
          brandId,
          returnTo,
          message:
            "We could not save your products and services. Please try again.",
        });
    }
  }
  // Conversion path: stay in the wizard (preferences → creating → preview).
  // Do not mark CORE_COMPLETE yet — that finishes the wizard and forces /app.
  if (isConversionOnboardingEnabledForWorkspace(brand.workspace_id)) {
    const { error: onboardingError } = await admin
      .from("workspace_onboarding")
      .update({
        brand_id: brandId,
        status: "REVIEW_REQUIRED",
      })
      .eq("workspace_id", brand.workspace_id);
    if (onboardingError)
      redirectToBusinessReviewError({
        brandId,
        returnTo,
        message: "We could not complete your setup. Please try again.",
      });
    try {
      const { conversionFunnelEvents, recordConversionFunnelEvent } =
        await import("@/lib/onboarding/conversion/analytics");
      await recordConversionFunnelEvent(admin, {
        workspaceId: brand.workspace_id,
        brandId,
        eventName: conversionFunnelEvents.CORE_CONFIRMED,
      });
    } catch {
      // ignore analytics
    }
    // This action is the boundary between reviewing facts and progressing in
    // the wizard. It must redirect promptly. Queue the optional deep scan only
    // after the customer has supplied their commercial brief on Preferences;
    // that is both more useful evidence and avoids a queue/provider outage
    // trapping someone on the confirmation button.
    const previewResearchRunId = confirmedResearchRunId;
    revalidatePath("/app");
    // Photos come before dispatch so a quick worker cannot miss a customer
    // upload. The photo action starts generation before the question sequence.
    const params = new URLSearchParams({ brandId, step: "intelligence" });
    if (previewResearchRunId) params.set("runId", previewResearchRunId);
    if (returnTo && returnTo !== "/app") params.set("returnTo", returnTo);
    redirect(`/app/onboarding?${params.toString()}`);
  }

  const { error: onboardingError } = await admin
    .from("workspace_onboarding")
    .update({
      brand_id: brandId,
      status: "CORE_COMPLETE",
      core_completed_at: new Date().toISOString(),
    })
    .eq("workspace_id", brand.workspace_id);
  if (onboardingError)
    redirectToBusinessReviewError({
      brandId,
      returnTo,
      message: "We could not complete your setup. Please try again.",
    });
  if (
    websiteUrl &&
    (isFastDeepBusinessScanEnabled() || isFirecrawlBusinessScanEnabled())
  ) {
    after(async () => {
      try {
        await new BusinessResearchService(createSupabaseAdminClient()).startDeepScan({
          workspaceId: brand.workspace_id,
          brandId,
          userId: user.id,
          requestedUrl: websiteUrl,
        });
      } catch (error) {
        console.warn("Background enrichment could not be queued", {
          brandId,
          code:
            error instanceof Error
              ? error.name
              : "BUSINESS_DEEP_SCAN_QUEUE_FAILED",
        });
      }
    });
  }
  revalidatePath("/app");
  if (
    !isInternalAdminEmail(user.email) &&
    billingGateIsRequired(isStripeBillingEnabled())
  ) {
    const [currentTestWorkspace, billing] = await Promise.all([
      getInternalTestWorkspaceForWorkspace(brand.workspace_id),
      getWorkspaceBilling(brand.workspace_id),
    ]);
    if (!currentTestWorkspace && !billingStatusAllowsAccess(billing?.status)) {
      redirect(`/app/subscribe?returnTo=${encodeURIComponent(returnTo)}`);
    }
  }
  redirect(returnTo);
}

export async function uploadBrandLogo(formData: FormData) {
  const user = await requireUser();
  const brandId = String(formData.get("brandId") ?? "");
  try {
    const file = formData.get("logo");
    if (!(file instanceof File)) throw new Error("Choose a logo image.");
    const allowed = ["image/png", "image/jpeg", "image/webp"];
    if (
      !allowed.includes(file.type) ||
      file.size <= 0 ||
      file.size > getServerEnvironment().MAX_UPLOAD_BYTES
    )
      throw new Error("Upload a PNG, JPEG or WebP logo under 20 MB.");
    const admin = createSupabaseAdminClient();
    const { data: brand, error } = await admin
      .from("brands")
      .select("workspace_id")
      .eq("id", brandId)
      .single();
    if (error) throw error;
    await requireWorkspaceAccess(user.id, brand.workspace_id, [
      "OWNER",
      "ADMIN",
      "EDITOR",
    ]);
    const bytes = Buffer.from(await file.arrayBuffer());
    const metadata = await sharp(bytes, {
      limitInputPixels: 40_000_000,
    }).metadata();
    if (!metadata.width || !metadata.height)
      throw new Error("The logo image could not be read.");
    const assetId = randomUUID();
    const storage = new SupabaseAssetStorage();
    const stored = await storage.upload({
      workspaceId: brand.workspace_id,
      brandId,
      assetId,
      kind: "uploads",
      bytes,
      mimeType: file.type,
      fileName: file.name,
    });
    const { error: assetError } = await admin.from("assets").insert({
      id: assetId,
      workspace_id: brand.workspace_id,
      brand_id: brandId,
      type: "LOGO",
      source: "UPLOAD",
      storage_bucket: stored.bucket,
      storage_path: stored.path,
      mime_type: file.type,
      width: metadata.width,
      height: metadata.height,
      file_size_bytes: file.size,
      metadata: { originalName: file.name.slice(0, 180) },
    });
    if (assetError) throw assetError;
    const { error: brandUpdateError } = await admin
      .from("brands")
      .update({ logo_asset_id: assetId })
      .eq("id", brandId);
    if (brandUpdateError) throw brandUpdateError;
    revalidatePath("/app/onboarding");
  } catch (error) {
    const message =
      error instanceof Error &&
      !/supabase|database|storage|row|column/i.test(error.message)
        ? error.message
        : "The logo could not be uploaded. Please try another PNG, JPEG or WebP.";
    redirect(
      `/app/onboarding?brandId=${encodeURIComponent(brandId)}&step=photos&upload=failed&reason=${encodeURIComponent(message)}`,
    );
  }
  redirect(
    `/app/onboarding?brandId=${encodeURIComponent(brandId)}&step=review&logo=uploaded`,
  );
}

export async function confirmBrand(brandId: string, formData: FormData) {
  const user = await requireUser();
  const admin = createSupabaseAdminClient();
  const { data: brand, error } = await admin
    .from("brands")
    .select("*")
    .eq("id", brandId)
    .single();
  if (error) throw error;
  await requireWorkspaceAccess(user.id, brand.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  if (!brand.name || !brand.short_description)
    throw new Error(
      "Complete the business name and summary before finishing setup.",
    );
  const autopilotEnabled = formData.get("autopilotEnabled") === "true";
  const approvalRequired = formData.get("approvalRequired") === "on";
  const postsPerWeek = Number(formData.get("postsPerWeek") ?? 3);
  const defaultPostTime = String(formData.get("defaultPostTime") ?? "09:00");
  if (!Number.isInteger(postsPerWeek) || postsPerWeek < 1 || postsPerWeek > 7)
    throw new Error("Choose between one and seven posts per week.");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(defaultPostTime))
    throw new Error("Choose a valid publishing time.");
  const { error: settingsError } = await admin
    .from("workspace_settings")
    .upsert({
      workspace_id: brand.workspace_id,
      autopilot_enabled: autopilotEnabled,
      approval_required: approvalRequired,
      posts_per_week: postsPerWeek,
      schedule_days: scheduleDaysForFrequency(postsPerWeek),
      default_post_time: defaultPostTime,
      timezone: "Europe/London",
    });
  if (settingsError) throw settingsError;
  const { error: completionError } = await admin
    .from("brands")
    .update({
      onboarding_status: "COMPLETE",
      onboarding_completed_at: new Date().toISOString(),
    })
    .eq("id", brandId);
  if (completionError)
    redirect(
      `/app/onboarding?brandId=${encodeURIComponent(brandId)}&step=mode&confirm=failed&reason=${encodeURIComponent("We could not confirm the brand. Please try again.")}`,
    );
  const { error: expandedStatusError } = await admin
    .from("brands")
    .update({
      analysis_status: "COMPLETE",
      confirmed_at: new Date().toISOString(),
    })
    .eq("id", brandId);
  if (expandedStatusError)
    console.warn("Optional expanded confirmation fields could not be updated", {
      brandId,
      code: expandedStatusError.code,
    });
  const starterPosts = admin
    .from("social_posts")
    .update(
      autopilotEnabled
        ? {
            status: approvalRequired ? "NEEDS_APPROVAL" : "SCHEDULED",
            is_autopilot: true,
          }
        : {
            status: "DRAFT",
            scheduled_for: null,
            is_autopilot: false,
          },
    )
    .eq("workspace_id", brand.workspace_id)
    .contains("metadata", { starterPost: true });
  const { error: starterPostError } = await starterPosts;
  if (starterPostError)
    console.warn("Starter post workflow state could not be updated", {
      brandId,
      code: starterPostError.code,
    });
  // Finish wizard only after mode selection (post-subscription).
  const { error: onboardingDoneError } = await admin
    .from("workspace_onboarding")
    .update({
      brand_id: brandId,
      status: "CORE_COMPLETE",
      core_completed_at: new Date().toISOString(),
    })
    .eq("workspace_id", brand.workspace_id);
  if (onboardingDoneError)
    console.warn("Workspace onboarding could not be marked CORE_COMPLETE", {
      brandId,
      code: onboardingDoneError.code,
    });

  // Post-payment intelligence: competitors + deep enrichment run after response
  // so they never block dashboard entry.
  after(async () => {
    try {
      const { startPostPaymentOnboardingJobs } =
        await import("@/lib/onboarding/post-payment-jobs");
      await startPostPaymentOnboardingJobs({
        database: createSupabaseAdminClient(),
        workspaceId: brand.workspace_id,
        brandId,
        userId: user.id,
      });
    } catch (error) {
      console.warn("Post-payment onboarding jobs failed to start", {
        brandId,
        reason: error instanceof Error ? error.message : "UNKNOWN",
      });
    }
  });

  revalidatePath("/app");
  revalidatePath("/app/autopilot");
  revalidatePath("/app/calendar");
  revalidatePath("/app/library");
  revalidatePath("/app/inspiration");
  redirect(
    `/app?setup=${autopilotEnabled ? "autopilot" : "review-first"}&welcome=ready`,
  );
}

export async function createStarterPosts(brandId: string, formData?: FormData) {
  const user = await requireUser();
  const admin = createSupabaseAdminClient();
  const { data: brand, error: brandError } = await admin
    .from("brands")
    .select(
      "id,workspace_id,name,short_description,target_audience,default_call_to_action,onboarding_status",
    )
    .eq("id", brandId)
    .single();
  if (brandError) throw brandError;
  await requireWorkspaceAccess(user.id, brand.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  if (!["REVIEW_REQUIRED", "COMPLETE"].includes(brand.onboarding_status))
    throw new Error("Approve the brand summary before creating posts.");

  const [{ data: connection, error: connectionError }, { data: settings }] =
    await Promise.all([
      admin
        .from("social_connections")
        .select("id")
        .eq("workspace_id", brand.workspace_id)
        .eq("provider", "INSTAGRAM")
        .eq("status", "ACTIVE")
        .order("updated_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      admin
        .from("workspace_settings")
        .select("approval_required,default_post_time,timezone")
        .eq("workspace_id", brand.workspace_id)
        .maybeSingle(),
    ]);
  if (connectionError) throw connectionError;
  const timezone = settings?.timezone ?? "Europe/London";
  const defaultPostTime = String(settings?.default_post_time ?? "09:00").slice(
    0,
    5,
  );
  const today = formatDateKey(new Date(), timezone);
  const todayCursor = new Date(`${today}T12:00:00Z`);
  const audience =
    String(brand.target_audience || "your customers").slice(0, 240) ||
    "your customers";
  const summary =
    String(brand.short_description || brand.name).slice(0, 400) || brand.name;
  const callToAction =
    String(brand.default_call_to_action || "Learn more").slice(0, 40) ||
    "Learn more";
  const plans = [
    {
      title: `Meet ${brand.name}`,
      objective: "Introduce the brand",
      offer: `Introduce ${brand.name} and clearly explain: ${summary}`,
      headline: `Meet ${brand.name}`,
      templateFamily: "bold-headline",
    },
    {
      title: `Made for ${audience}`,
      objective: "Connect with the target audience",
      offer: `Show how ${brand.name} helps ${audience}.`,
      headline: `Made for ${audience}`,
      templateFamily: "educational-tip",
    },
    {
      title: `Why choose ${brand.name}`,
      objective: "Build trust and consideration",
      offer: `Explain what makes ${brand.name} useful and worth choosing.`,
      headline: `Why choose ${brand.name}`,
      templateFamily: "product-spotlight",
    },
  ] as const;

  for (const [index, plan] of plans.entries()) {
    const localDate = new Date(todayCursor);
    localDate.setUTCDate(localDate.getUTCDate() + index + 1);
    const dateKey = localDate.toISOString().slice(0, 10);
    const scheduledFor = zonedDateTimeToUtc(
      `${dateKey}T${defaultPostTime}`,
      timezone,
    ).toISOString();
    const idempotencyKey = `onboarding-starter:${brand.id}:${dateKey}`;
    const { data: existingPost, error: existingPostError } = await admin
      .from("social_posts")
      .select("project_id")
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();
    if (existingPostError) throw existingPostError;
    if (existingPost) {
      const { data: existingJob, error: existingJobError } = await admin
        .from("generation_jobs")
        .select("id")
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();
      if (existingJobError) throw existingJobError;
      if (!existingJob) {
        const { error: repairJobError } = await admin
          .from("generation_jobs")
          .insert({
            workspace_id: brand.workspace_id,
            brand_id: brand.id,
            project_id: existingPost.project_id,
            job_type: "CREATIVE_PLANNING",
            status: "QUEUED",
            idempotency_key: idempotencyKey,
            input_payload: { userId: user.id, mode: "INITIAL" },
            next_attempt_at: new Date().toISOString(),
          });
        if (repairJobError && repairJobError.code !== "23505")
          throw repairJobError;
      }
      continue;
    }

    const { data: project, error: projectError } = await admin
      .from("creative_projects")
      .insert({
        workspace_id: brand.workspace_id,
        brand_id: brand.id,
        title: plan.title.slice(0, 160),
        objective: plan.objective,
        offer: plan.offer.slice(0, 500),
        audience_override: audience,
        additional_instructions:
          "Create a polished introductory Instagram post for the new content calendar.",
        output_format: "INSTAGRAM_PORTRAIT",
        creative_type: "IMAGE_POST",
        platform: "INSTAGRAM",
        status: "QUEUED",
        scheduled_at: scheduledFor,
        content_fingerprint: idempotencyKey,
        created_by_user_id: user.id,
      })
      .select("id")
      .single();
    if (projectError) throw projectError;

    const headline = plan.headline.slice(0, 90);
    const placeholderCaption =
      `BrandForge is creating “${plan.title}” for ${brand.name}. It will be ready for review shortly.`.slice(
        0,
        2_200,
      );
    const creativeBrief = {
      objective: plan.objective,
      intendedAudience: audience.slice(0, 300),
      headline,
      supportingCopy: null,
      callToAction,
      caption: placeholderCaption,
      hashtags: [],
      visualConcept: `An on-brand editorial post for ${brand.name}.`,
      imageSubject: `${brand.name} brand story`,
      compositionDirection:
        "Clear mobile-first composition with readable branded typography.",
      imagePrompt: `Create a polished Instagram image for ${brand.name}, aligned with its established visual identity.`,
      exclusions: [],
      templateFamily: plan.templateFamily,
    };
    const { data: version, error: versionError } = await admin
      .from("creative_versions")
      .insert({
        project_id: project.id,
        version_number: 1,
        change_type: "INITIAL_PLACEHOLDER",
        headline,
        supporting_copy: null,
        call_to_action: callToAction,
        caption: placeholderCaption,
        hashtags: [],
        creative_brief: creativeBrief,
        template_key: plan.templateFamily,
        render_options: {
          logoVisible: true,
          textAlignment: "left",
          focalPosition: "center",
        },
        generation_metadata: { starterPlaceholder: true },
        created_by_user_id: user.id,
      })
      .select("id")
      .single();
    if (versionError) {
      await admin.from("creative_projects").delete().eq("id", project.id);
      throw versionError;
    }

    const { error: postError } = await admin.from("social_posts").insert({
      workspace_id: brand.workspace_id,
      project_id: project.id,
      version_id: version.id,
      connection_id: connection?.id ?? null,
      status: ["REVIEW_REQUIRED", "COMPLETE"].includes(brand.onboarding_status)
        ? settings?.approval_required === false
          ? "SCHEDULED"
          : "NEEDS_APPROVAL"
        : "DRAFT",
      caption: placeholderCaption,
      hashtags: [],
      scheduled_for: scheduledFor,
      is_autopilot: true,
      idempotency_key: idempotencyKey,
      metadata: {
        starterPost: true,
        starterDay: index + 1,
        generationStatus: "QUEUED",
      },
      created_by_user_id: user.id,
    });
    if (postError) {
      await admin.from("creative_projects").delete().eq("id", project.id);
      if (postError.code === "23505") continue;
      throw postError;
    }

    const { data: job, error: jobError } = await admin
      .from("generation_jobs")
      .insert({
        workspace_id: brand.workspace_id,
        brand_id: brand.id,
        project_id: project.id,
        job_type: "CREATIVE_PLANNING",
        status: "QUEUED",
        idempotency_key: idempotencyKey,
        input_payload: { userId: user.id, mode: "INITIAL" },
        next_attempt_at: new Date().toISOString(),
      })
      .select("id")
      .maybeSingle();
    if (jobError && jobError.code !== "23505") throw jobError;
    if (job?.id) {
      const { dispatchGenerationJob } =
        await import("@/lib/jobs/dispatch-generation-job");
      await dispatchGenerationJob({
        jobId: job.id,
        jobType: "CREATIVE_PLANNING",
      });
    }
  }

  revalidatePath("/app");
  revalidatePath("/app/onboarding");
  revalidatePath("/app/autopilot");
  revalidatePath("/app/calendar");
  revalidatePath("/app/library");
  if (formData?.get("onboarding") === "true")
    redirect(
      `/app/onboarding?brandId=${encodeURIComponent(brandId)}&step=generate&generation=started`,
    );
  redirect("/app?setup=starter-posts");
}

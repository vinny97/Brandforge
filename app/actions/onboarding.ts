"use server";

import { randomUUID } from "node:crypto";
import sharp from "sharp";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { brandProfileInputSchema } from "@/lib/domain/schemas";
import { SafeHtmlWebsiteAnalyzer } from "@/lib/websites/safe-analyzer";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { getServerEnvironment } from "@/lib/config/env";
import { scheduleDaysForFrequency } from "@/lib/content/post-service";
import { getCreativeIntelligenceProvider } from "@/lib/brandforge/provider-registry";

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

export async function createWorkspaceAndBrand(formData: FormData) {
  const user = await requireUser();
  const workspaceName = String(formData.get("workspaceName") ?? "").trim();
  const businessName = String(formData.get("businessName") ?? "").trim();
  const websiteUrl = String(formData.get("websiteUrl") ?? "").trim();
  if (workspaceName.length < 2 || businessName.length < 2)
    throw new Error("Enter a workspace and business name.");
  const admin = createSupabaseAdminClient();
  const slug = `${slugify(workspaceName)}-${randomUUID().slice(0, 6)}`;
  const { data: workspace, error: workspaceError } = await admin
    .from("workspaces")
    .insert({ name: workspaceName, slug, created_by_user_id: user.id })
    .select("id")
    .single();
  if (workspaceError) throw workspaceError;
  const { error: memberError } = await admin
    .from("workspace_members")
    .insert({ workspace_id: workspace.id, user_id: user.id, role: "OWNER" });
  if (memberError) throw memberError;
  const { data: brand, error: brandError } = await admin
    .from("brands")
    .insert({
      workspace_id: workspace.id,
      name: businessName,
      website_url: websiteUrl || null,
    })
    .select("id")
    .single();
  if (brandError) throw brandError;
  redirect(
    `/app/onboarding?brandId=${brand.id}&step=${websiteUrl ? "analyse" : "review"}`,
  );
}

export async function analyseBrandWebsite(brandId: string) {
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
  if (!brand.website_url)
    redirect(`/app/onboarding?brandId=${brandId}&step=review`);
  await admin
    .from("brands")
    .update({ onboarding_status: "ANALYSING" })
    .eq("id", brandId);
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
    const { data: savedSources, error: sourceError } = await admin
      .from("brand_sources")
      .upsert(sourceRows, {
        onConflict: "brand_id,source_type,content_hash",
      })
      .select("id, source_title, extracted_text");
    if (sourceError) throw sourceError;

    const synthesis =
      await getCreativeIntelligenceProvider().generateBrandProfile({
        sources: (savedSources ?? []).map((source) => ({
          id: source.id,
          title: source.source_title ?? undefined,
          content: source.extracted_text ?? "",
        })),
      });
    const profile = synthesis.data;
    await admin
      .from("brands")
      .update({
        name: profile.name || result.name || brand.name,
        industry: profile.industry || brand.industry,
        short_description:
          profile.shortDescription ||
          result.description ||
          brand.short_description,
        detailed_description:
          profile.longDescription ||
          result.description ||
          brand.detailed_description,
        long_description: profile.longDescription,
        mission: profile.mission,
        value_proposition: profile.valueProposition,
        target_audience:
          profile.audiences
            .slice(0, 3)
            .map((audience) => audience.description)
            .join("\n\n") || brand.target_audience,
        brand_voice: profile.voice.attributes.join(", "),
        brand_voice_summary: profile.voice.summary,
        visual_style: profile.visual.style,
        primary_colour:
          profile.visual.colours[0] ||
          result.prominentColours[0] ||
          brand.primary_colour,
        secondary_colour:
          profile.visual.colours[1] ||
          result.prominentColours[1] ||
          brand.secondary_colour,
        accent_colour:
          profile.visual.colours[2] ||
          result.prominentColours[2] ||
          brand.accent_colour,
        heading_font: profile.visual.headingFont || result.fonts[0] || null,
        body_font:
          profile.visual.bodyFont || result.fonts[1] || result.fonts[0] || null,
        default_call_to_action:
          result.callsToAction[0] || brand.default_call_to_action,
        onboarding_status: "REVIEW_REQUIRED",
        analysis_status: "NEEDS_CONFIRMATION",
        last_analysed_at: new Date().toISOString(),
      })
      .eq("id", brandId);

    await Promise.all([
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

    const allSourceIds = (savedSources ?? []).map((source) => source.id);
    const persistenceResults = await Promise.all([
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
    ]);
    const persistenceFailure = persistenceResults.find(
      (result) =>
        result &&
        typeof result === "object" &&
        "error" in result &&
        result.error,
    );
    if (
      persistenceFailure &&
      typeof persistenceFailure === "object" &&
      "error" in persistenceFailure
    )
      throw persistenceFailure.error;
    redirect(`/app/onboarding?brandId=${brandId}&step=review`);
  } catch (analysisError) {
    console.error("Website analysis failed", { brandId, analysisError });
    await admin
      .from("brands")
      .update({ onboarding_status: "FAILED" })
      .eq("id", brandId);
    redirect(`/app/onboarding?brandId=${brandId}&step=review&analysis=failed`);
  }
}

export async function saveBrandProfile(formData: FormData) {
  const user = await requireUser();
  const parsed = brandProfileInputSchema.safeParse({
    brandId: formData.get("brandId"),
    name: formData.get("name"),
    websiteUrl: formData.get("websiteUrl"),
    industry: formData.get("industry"),
    shortDescription: formData.get("shortDescription"),
    detailedDescription: formData.get("detailedDescription"),
    targetAudience: formData.get("targetAudience"),
    brandVoice: formData.get("brandVoice"),
    visualStyle: formData.get("visualStyle"),
    primaryColour: formData.get("primaryColour"),
    secondaryColour: formData.get("secondaryColour"),
    accentColour: formData.get("accentColour"),
    defaultCallToAction: formData.get("defaultCallToAction"),
    brandGuidelines: formData.get("brandGuidelines"),
    requiredPhrases: listFromForm(formData.get("requiredPhrases")),
    prohibitedWords: listFromForm(formData.get("prohibitedWords")),
  });
  if (!parsed.success)
    throw new Error(
      parsed.error.issues[0]?.message || "Review the brand details.",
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
  await admin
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
  redirect(`/app/onboarding?brandId=${parsed.data.brandId}&step=assets`);
}

export async function uploadBrandLogo(formData: FormData) {
  const user = await requireUser();
  const brandId = String(formData.get("brandId") ?? "");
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
  await admin
    .from("brands")
    .update({ logo_asset_id: assetId })
    .eq("id", brandId);
  revalidatePath("/app/onboarding");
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
  if (
    !brand.name ||
    !brand.short_description ||
    !brand.target_audience ||
    !brand.brand_voice
  )
    throw new Error(
      "Complete the business summary, audience and brand voice before confirming.",
    );
  const autopilotEnabled = formData.get("autopilotEnabled") === "true";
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
      approval_required: formData.get("approvalRequired") === "on",
      posts_per_week: postsPerWeek,
      schedule_days: scheduleDaysForFrequency(postsPerWeek),
      default_post_time: defaultPostTime,
      timezone: "Europe/London",
    });
  if (settingsError) throw settingsError;
  await admin
    .from("brands")
    .update({
      onboarding_status: "COMPLETE",
      onboarding_completed_at: new Date().toISOString(),
      confirmed_at: new Date().toISOString(),
      analysis_status: "COMPLETE",
    })
    .eq("id", brandId);
  redirect(autopilotEnabled ? "/app?setup=autopilot" : "/app/create");
}

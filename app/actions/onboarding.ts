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
    await admin
      .from("brands")
      .update({
        name: result.name || brand.name,
        short_description: result.description || brand.short_description,
        detailed_description: result.description || brand.detailed_description,
        onboarding_status: "REVIEW_REQUIRED",
      })
      .eq("id", brandId);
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
    })
    .eq("id", brandId);
  redirect(autopilotEnabled ? "/app?setup=autopilot" : "/app/create");
}

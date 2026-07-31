"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { isPublicBusinessProfileUrl } from "@/lib/business-research/social-profiles";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

async function editableBrand(brandId: string, userId: string) {
  const database = createSupabaseAdminClient();
  const { data, error } = await database
    .from("brands")
    .select("id,workspace_id")
    .eq("id", brandId)
    .single();
  if (error) throw error;
  await requireWorkspaceAccess(userId, data.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  return data;
}

function profileValues(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
}

export async function addBrandSocialProfile(formData: FormData) {
  const user = await requireUser();
  const brandId = String(formData.get("brandId") ?? "");
  const rawUrl = String(formData.get("profileUrl") ?? "")
    .trim()
    .slice(0, 500);
  await editableBrand(brandId, user.id);
  let profileUrl: string;
  try {
    profileUrl = new URL(
      /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`,
    ).toString();
  } catch {
    throw new Error("Paste a valid public social profile link.");
  }
  if (!isPublicBusinessProfileUrl(profileUrl))
    throw new Error("Paste a business profile link, not an individual post.");

  const database = createSupabaseAdminClient();
  const { data: existing, error } = await database
    .from("brand_facts")
    .select("id,value_json")
    .eq("brand_id", brandId)
    .eq("fact_type", "IDENTITY")
    .eq("key", "manual_social_urls")
    .maybeSingle();
  if (error) throw error;
  const next = [
    ...new Set([...profileValues(existing?.value_json), profileUrl]),
  ];
  const result = existing
    ? await database
        .from("brand_facts")
        .update({
          value_json: next,
          approval_status: "CONFIRMED",
          origin: "MANUAL",
        })
        .eq("id", existing.id)
    : await database.from("brand_facts").insert({
        brand_id: brandId,
        fact_type: "IDENTITY",
        key: "manual_social_urls",
        value_json: next,
        confidence: 1,
        approval_status: "CONFIRMED",
        origin: "MANUAL",
      });
  if (result.error) throw result.error;
  revalidatePath(`/app/brands/${brandId}`);
}

export async function removeBrandSocialProfile(formData: FormData) {
  const user = await requireUser();
  const brandId = String(formData.get("brandId") ?? "");
  const profileUrl = String(formData.get("profileUrl") ?? "").slice(0, 500);
  const sourceKey = String(formData.get("sourceKey") ?? "");
  if (!["social_urls", "manual_social_urls"].includes(sourceKey))
    throw new Error("That social profile cannot be changed here.");
  await editableBrand(brandId, user.id);
  const database = createSupabaseAdminClient();
  const { data: fact, error } = await database
    .from("brand_facts")
    .select("id,value_json")
    .eq("brand_id", brandId)
    .eq("fact_type", "IDENTITY")
    .eq("key", sourceKey)
    .maybeSingle();
  if (error) throw error;
  if (!fact) return;
  const next = profileValues(fact.value_json).filter(
    (value) => value !== profileUrl,
  );
  const { error: updateError } = await database
    .from("brand_facts")
    .update({ value_json: next })
    .eq("id", fact.id);
  if (updateError) throw updateError;
  revalidatePath(`/app/brands/${brandId}`);
}

export async function updateBrandTypography(formData: FormData) {
  const user = await requireUser();
  const brandId = String(formData.get("brandId") ?? "");
  const headingFont = String(formData.get("headingFont") ?? "")
    .trim()
    .slice(0, 120);
  const bodyFont = String(formData.get("bodyFont") ?? "")
    .trim()
    .slice(0, 120);
  await editableBrand(brandId, user.id);
  const { error } = await createSupabaseAdminClient()
    .from("brands")
    .update({
      heading_font: headingFont || null,
      body_font: bodyFont || null,
    })
    .eq("id", brandId);
  if (error) throw error;
  revalidatePath(`/app/brands/${brandId}`);
}

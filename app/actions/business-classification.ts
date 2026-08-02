"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { BusinessClassificationService } from "@/lib/content-intelligence/classification-service";
import { confirmBusinessClassificationSchema } from "@/lib/content-intelligence/schemas";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

async function editableBrand(brandId: string, userId: string) {
  const database = createSupabaseAdminClient();
  const { data: brand, error } = await database
    .from("brands")
    .select(
      "id,workspace_id,name,website_url,industry,short_description,detailed_description",
    )
    .eq("id", brandId)
    .single();
  if (error) throw error;
  await requireWorkspaceAccess(userId, brand.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  return { database, brand };
}

export async function proposeBusinessClassification(brandId: string) {
  const user = await requireUser();
  const { database, brand } = await editableBrand(brandId, user.id);
  const { data: pages, error } = await database
    .from("brand_sources")
    .select("source_url,source_title,extracted_text")
    .eq("brand_id", brand.id)
    .in("source_type", ["WEBSITE_PAGE", "PRODUCT_PAGE"])
    .order("fetched_at", { ascending: false })
    .limit(12);
  if (error) throw error;
  const classification = await new BusinessClassificationService(
    database,
  ).proposeFromWebsite({
    workspaceId: brand.workspace_id,
    brandId: brand.id,
    brand,
    pages: (pages ?? []).map((page) => ({
      url: page.source_url,
      title: page.source_title,
      content: page.extracted_text,
    })),
  });
  revalidatePath("/app/brand/business-intelligence");
  return classification;
}

export async function confirmBusinessClassification(input: {
  brandId: string;
  businessModel: string;
  industry: string | null;
  characteristics: string[];
}) {
  const user = await requireUser();
  const { database, brand } = await editableBrand(input.brandId, user.id);
  const classification = confirmBusinessClassificationSchema.parse({
    businessModel: input.businessModel,
    industry: input.industry?.trim() || null,
    characteristics: input.characteristics,
  });
  const result = await new BusinessClassificationService(database).confirm({
    workspaceId: brand.workspace_id,
    brandId: brand.id,
    userId: user.id,
    classification,
  });
  const { error } = await database.from("usage_events").insert({
    workspace_id: brand.workspace_id,
    user_id: user.id,
    event_type: "BUSINESS_CLASSIFICATION_CONFIRMED",
    quantity: 1,
    metadata: { brand_id: brand.id, business_model: result.businessModel },
  });
  if (error) throw error;
  revalidatePath("/app/brand/business-intelligence");
  return result;
}

"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import { businessUpdateFactKey, businessUpdateFingerprint, businessUpdateSchema } from "@/lib/brand-knowledge/business-updates";

export async function saveBusinessUpdate(formData: FormData) {
  const update = businessUpdateSchema.parse({
    summary: formData.get("summary"),
    urgency: formData.get("urgency") ?? "NORMAL",
    effectiveDate: String(formData.get("effectiveDate") ?? "") || null,
  });
  const context = await getBrandForgePageContext();
  await requireWorkspaceAccess(context.user.id, context.workspaceId, ["OWNER", "ADMIN", "EDITOR"]);
  if (!context.brand) throw new Error("Choose a brand before adding a business update.");
  const fingerprint = businessUpdateFingerprint(update);
  const { data: source, error: sourceError } = await context.database
    .from("brand_sources")
    .upsert({
      brand_id: context.brand.id,
      source_type: "USER_INPUT",
      source_title: "Business update",
      extracted_text: update.summary,
      content_hash: fingerprint,
      fetched_at: new Date().toISOString(),
      metadata: { kind: "BUSINESS_UPDATE", urgency: update.urgency, effectiveDate: update.effectiveDate, submittedByUserId: context.user.id },
    }, { onConflict: "brand_id,source_type,content_hash" })
    .select("id")
    .single();
  if (sourceError) throw sourceError;
  const { error: factError } = await context.database.from("brand_facts").upsert({
    brand_id: context.brand.id,
    fact_type: "BUSINESS_UPDATE",
    key: businessUpdateFactKey(update),
    value_text: update.summary,
    value_json: { urgency: update.urgency, effectiveDate: update.effectiveDate },
    confidence: 1,
    approval_status: "CONFIRMED",
    source_ids: [source.id],
    origin: "CONFIRMED",
  }, { onConflict: "brand_id,fact_type,key" });
  if (factError) throw factError;
  await context.database.from("usage_events").insert({
    workspace_id: context.workspaceId, user_id: context.user.id,
    event_type: "BRAND_BUSINESS_UPDATE_ADDED", quantity: 1,
    metadata: { brand_id: context.brand.id, urgency: update.urgency },
  });
  revalidatePath("/app");
  revalidatePath("/app/campaigns/new");
  redirect("/app?businessUpdate=saved");
}

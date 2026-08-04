"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export type WebsiteFindingActionResult = {
  success?: string;
  error?: string;
};

async function member() {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) throw new Error("Set up a workspace first.");
  return { user, membership, database: createSupabaseAdminClient() };
}

function refresh(brandId: string) {
  revalidatePath("/app/brand/business-intelligence");
  revalidatePath("/app/brand/assets");
  revalidatePath("/app/brand/products");
  revalidatePath("/app/brand/services");
  revalidatePath(`/app/brand`);
  void brandId;
}

export async function reviewWebsiteFinding(
  formData: FormData,
): Promise<WebsiteFindingActionResult> {
  try {
    const findingId = z.string().uuid().parse(formData.get("findingId"));
    const brandId = z.string().uuid().parse(formData.get("brandId"));
    const decision = z
      .enum(["APPROVE", "REJECT", "EDIT"])
      .parse(String(formData.get("decision") ?? "APPROVE"));
    const editedValue = String(formData.get("editedValue") ?? "").trim();

    const { user, membership, database } = await member();
    await requireWorkspaceAccess(user.id, membership.workspace_id, [
      "OWNER",
      "ADMIN",
      "EDITOR",
    ]);

    const { data: finding, error } = await database
      .from("business_fact_evidence")
      .select("*")
      .eq("id", findingId)
      .eq("workspace_id", membership.workspace_id)
      .eq("brand_id", brandId)
      .single();
    if (error) throw error;
    if (finding.confirmation_status !== "PROPOSED") {
      return { error: "That finding has already been reviewed." };
    }

    if (decision === "REJECT") {
      const { error: updateError } = await database
        .from("business_fact_evidence")
        .update({
          confirmation_status: "REJECTED",
          confirmed_by_user_id: user.id,
          confirmed_at: new Date().toISOString(),
        })
        .eq("id", findingId);
      if (updateError) throw updateError;
      refresh(brandId);
      return { success: "Finding dismissed." };
    }

    const value =
      finding.value_json && typeof finding.value_json === "object"
        ? ({ ...(finding.value_json as Record<string, unknown>) } as Record<
            string,
            unknown
          >)
        : {};

    if (decision === "EDIT" && editedValue) {
      if (finding.field_type === "FAQ") {
        value.answer = editedValue;
      } else if (
        finding.field_type === "PRODUCT" ||
        finding.field_type === "SERVICE"
      ) {
        value.description = editedValue;
        if (!value.name) value.name = editedValue.slice(0, 120);
      } else if (finding.field_type === "TESTIMONIAL") {
        value.quote = editedValue;
      } else if (finding.field_type === "OFFER") {
        value.value = editedValue;
      } else if (finding.field_type === "CONTENT_OPPORTUNITY") {
        value.summary = editedValue;
      } else {
        value.description = editedValue;
        value.value = editedValue;
      }
    }

    const { error: confirmError } = await database
      .from("business_fact_evidence")
      .update({
        confirmation_status: "CONFIRMED",
        confirmed_by_user_id: user.id,
        confirmed_at: new Date().toISOString(),
        value_json: value,
      })
      .eq("id", findingId);
    if (confirmError) throw confirmError;

    // Promote product/service findings into the brand catalogue when confirmed.
    if (
      (finding.field_type === "PRODUCT" || finding.field_type === "SERVICE") &&
      typeof value.name === "string" &&
      value.name.trim().length >= 2
    ) {
      const name = value.name.trim().slice(0, 120);
      const type = finding.field_type === "PRODUCT" ? "PRODUCT" : "SERVICE";
      const { data: existing } = await database
        .from("products_services")
        .select("id,provenance")
        .eq("brand_id", brandId)
        .ilike("name", name)
        .maybeSingle();
      if (!existing) {
        await database.from("products_services").insert({
          brand_id: brandId,
          type,
          name,
          description:
            typeof value.description === "string"
              ? value.description.slice(0, 1000)
              : null,
          provenance: "CONFIRMED",
        });
      } else if (
        !["CONFIRMED", "MANUAL"].includes(String(existing.provenance ?? ""))
      ) {
        await database
          .from("products_services")
          .update({
            provenance: "CONFIRMED",
            description:
              typeof value.description === "string"
                ? value.description.slice(0, 1000)
                : undefined,
          })
          .eq("id", existing.id);
      }
    }

    refresh(brandId);
    return {
      success:
        decision === "EDIT"
          ? "Finding updated and confirmed."
          : "Finding confirmed.",
    };
  } catch (error) {
    console.error("reviewWebsiteFinding failed", error);
    return {
      error:
        error instanceof Error
          ? error.message.slice(0, 180)
          : "Could not update that finding.",
    };
  }
}

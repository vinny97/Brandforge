"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestAdmin } from "@/lib/internal-testing/access";
import {
  REFERENCE_STATUSES,
  type ReferenceStatus,
} from "@/lib/templates/reference-library";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function text(value: FormDataEntryValue | null, maximum: number) {
  return String(value ?? "")
    .trim()
    .slice(0, maximum);
}

function manualTags(value: string) {
  return [
    ...new Set(
      value
        .split(",")
        .map((tag) =>
          tag
            .trim()
            .toLowerCase()
            .replace(/[^a-z0-9_-]+/g, "_")
            .replace(/^_+|_+$/g, "")
            .slice(0, 64),
        )
        .filter((tag) => /^[a-z0-9][a-z0-9_-]{0,63}$/.test(tag)),
    ),
  ];
}

export async function updateTemplateReferenceReview(formData: FormData) {
  const user = await requireUser();
  await requireInternalTestAdmin(user.id);
  const id = text(formData.get("id"), 80);
  if (!UUID.test(id)) throw new Error("Invalid template reference.");
  const status = text(formData.get("status"), 40) as ReferenceStatus;
  if (!REFERENCE_STATUSES.includes(status))
    throw new Error("Invalid reference status.");
  const priority = Number(formData.get("rebuildPriority"));
  if (!Number.isInteger(priority) || priority < 0 || priority > 100)
    throw new Error("Priority must be a whole number from 0 to 100.");

  const database = createSupabaseAdminClient();
  const { error } = await database
    .from("template_references")
    .update({
      status,
      reference_family: text(formData.get("referenceFamily"), 100) || null,
      layout_type: text(formData.get("layoutType"), 100) || null,
      business_model_hint: text(formData.get("businessModel"), 80) || null,
      rebuild_priority: priority,
      notes: text(formData.get("notes"), 2_000) || null,
    })
    .eq("id", id);
  if (error) throw error;

  const { error: deleteError } = await database
    .from("template_reference_tags")
    .delete()
    .eq("reference_id", id)
    .eq("tag_type", "MANUAL");
  if (deleteError) throw deleteError;
  const tags = manualTags(text(formData.get("manualTags"), 1_000));
  if (tags.length) {
    const { error: tagsError } = await database
      .from("template_reference_tags")
      .insert(
        tags.map((tag) => ({ reference_id: id, tag, tag_type: "MANUAL" })),
      );
    if (tagsError) throw tagsError;
  }
  revalidatePath("/app/admin/template-references");
}

export async function updateTemplateRebuildCandidate(formData: FormData) {
  const user = await requireUser();
  await requireInternalTestAdmin(user.id);
  const id = text(formData.get("id"), 80);
  if (!UUID.test(id)) throw new Error("Invalid rebuild candidate.");
  const recommendedAction = text(formData.get("recommendedAction"), 40);
  if (
    ![
      "REBUILD_AS_NEW_FAMILY",
      "REBUILD_AS_VARIANT",
      "KEEP_AS_REFERENCE_ONLY",
      "REJECT",
    ].includes(recommendedAction)
  )
    throw new Error("Invalid recommended action.");
  const priority = Number(formData.get("priorityScore"));
  if (!Number.isInteger(priority) || priority < 0 || priority > 100)
    throw new Error("Priority must be a whole number from 0 to 100.");
  const approved = text(formData.get("approved"), 8) === "true";
  const database = createSupabaseAdminClient();
  const { data: candidate, error: candidateError } = await database
    .from("template_rebuild_candidates")
    .update({
      proposed_family: text(formData.get("proposedFamily"), 100),
      priority_score: priority,
      recommended_action: recommendedAction,
      reason_summary: text(formData.get("reasonSummary"), 1_200),
      approved,
      approved_by: approved ? user.id : null,
      approved_at: approved ? new Date().toISOString() : null,
    })
    .eq("id", id)
    .select("reference_id")
    .single();
  if (candidateError) throw candidateError;
  if (candidate.reference_id) {
    const status = approved
      ? "APPROVED_FOR_REBUILD"
      : recommendedAction === "REJECT"
        ? "REJECTED"
        : "SHORTLISTED";
    const { error: referenceError } = await database
      .from("template_references")
      .update({ status })
      .eq("id", candidate.reference_id);
    if (referenceError) throw referenceError;
  }
  revalidatePath("/app/admin/template-references");
  revalidatePath("/app/admin/template-shortlist");
}

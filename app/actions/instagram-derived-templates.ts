"use server";

import { revalidatePath } from "next/cache";

import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestAdmin } from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const allowedStatuses = new Set(["DRAFT", "APPROVED", "ARCHIVED"]);

export async function updateInstagramDerivedTemplateStatus(formData: FormData) {
  const user = await requireUser();
  await requireInternalTestAdmin(user.id);
  const id = String(formData.get("id") ?? "").trim();
  const status = String(formData.get("status") ?? "").trim();
  if (!id || !allowedStatuses.has(status)) {
    throw new Error("Choose a valid template status.");
  }
  const database = createSupabaseAdminClient();
  const { error } = await database
    .from("instagram_derived_templates")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
  revalidatePath("/app/admin/instagram-templates");
}

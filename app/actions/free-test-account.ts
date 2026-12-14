"use server";

import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { safeBillingReturnPath } from "@/lib/billing/policies";
import { ensureWorkspaceBilling } from "@/lib/billing/credits";
import { canUseFreeTestAccount } from "@/lib/config/features";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function activateFreeTestAccount(formData: FormData) {
  const user = await requireUser();
  if (!canUseFreeTestAccount(user.email))
    throw new Error("FREE_TEST_ACCOUNT_DISABLED");
  const membership = await getCurrentWorkspace(user.id);
  if (!membership || !["OWNER", "ADMIN"].includes(membership.role))
    throw new Error("WORKSPACE_ACCESS_DENIED");
  await ensureWorkspaceBilling(membership.workspace_id);
  const admin = createSupabaseAdminClient();
  const { error } = await admin
    .from("billing_subscriptions")
    .update({ status: "active", plan: "FREE" })
    .eq("workspace_id", membership.workspace_id)
    .eq("plan", "FREE");
  if (error) throw error;
  try {
    const { OnboardingPreviewService } =
      await import("@/lib/onboarding/preview-service");
    await new OnboardingPreviewService(admin).unlockForWorkspace(
      membership.workspace_id,
    );
  } catch {
    // best-effort unlock for test accounts
  }
  await admin
    .from("workspace_onboarding")
    .update({
      status: "CORE_COMPLETE",
      core_completed_at: new Date().toISOString(),
    })
    .eq("workspace_id", membership.workspace_id)
    .is("core_completed_at", null);
  redirect(safeBillingReturnPath(String(formData.get("returnTo") ?? "")));
}

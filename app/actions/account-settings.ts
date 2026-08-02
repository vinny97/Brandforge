"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const supportedTimezones = new Set([
  "Europe/London",
  "Europe/Paris",
  "Europe/Berlin",
  "America/New_York",
  "America/Chicago",
  "America/Los_Angeles",
  "Australia/Sydney",
  "Asia/Singapore",
  "Asia/Tokyo",
  "UTC",
]);

export type AccountSettingsActionState = {
  error?: string;
  success?: string;
};

export async function updateAccountProfile(
  _: AccountSettingsActionState,
  formData: FormData,
): Promise<AccountSettingsActionState> {
  const user = await requireUser();
  const displayName = String(formData.get("displayName") ?? "").trim();
  const timezone = String(formData.get("timezone") ?? "").trim();

  if (displayName.length < 2 || displayName.length > 120)
    return { error: "Enter a name between 2 and 120 characters." };
  if (!supportedTimezones.has(timezone))
    return { error: "Choose a supported timezone." };

  const { error } = await createSupabaseAdminClient()
    .from("profiles")
    .update({ display_name: displayName, timezone })
    .eq("id", user.id);
  if (error) {
    console.error("Account profile update failed", { userId: user.id, error });
    return { error: "We couldn’t save your profile. Please try again." };
  }
  revalidatePath("/app/settings/account");
  revalidatePath("/app", "layout");
  return { success: "Profile saved." };
}
export async function updateNotificationPreference(
  input: {
    notificationType: string;
    emailEnabled: boolean;
    inAppEnabled: boolean;
  },
): Promise<AccountSettingsActionState> {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  const validTypes = new Set([
    "PUBLISHING_FAILURES",
    "APPROVAL_REQUESTS",
    "SOCIAL_ACCOUNT_DISCONNECTED",
    "AUTOPILOT_PAUSED",
    "CAMPAIGN_COMPLETED",
    "CREDITS_RUNNING_LOW",
    "WEEKLY_PERFORMANCE_SUMMARY",
    "NEW_CONTENT_OPPORTUNITIES",
    "PRODUCT_UPDATES",
  ]);
  if (!membership || !validTypes.has(input.notificationType))
    return { error: "We couldn’t update that preference." };

  const { error } = await createSupabaseAdminClient()
    .from("user_notification_preferences")
    .upsert(
      {
        user_id: user.id,
        workspace_id: membership.workspace_id,
        notification_type: input.notificationType,
        email_enabled: input.emailEnabled,
        in_app_enabled: input.inAppEnabled,
      },
      { onConflict: "user_id,workspace_id,notification_type" },
    );
  if (error) {
    console.error("Notification preference update failed", {
      userId: user.id,
      error,
    });
    return { error: "We couldn’t save that preference. Please try again." };
  }
  return { success: "Notification preference saved." };
}

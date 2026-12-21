import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getWorkspaceBilling } from "@/lib/billing/stripe";
import { getWorkspaceCreditBalance } from "@/lib/billing/credits";
import { isPlanKey, PLAN_CONFIG } from "@/lib/billing/plans";
import { AccountSettings } from "@/components/settings/account-settings";

const notificationTypes = [
  "PUBLISHING_FAILURES",
  "APPROVAL_REQUESTS",
  "SOCIAL_ACCOUNT_DISCONNECTED",
  "AUTOPILOT_PAUSED",
  "CAMPAIGN_COMPLETED",
  "CREDITS_RUNNING_LOW",
  "WEEKLY_PERFORMANCE_SUMMARY",
  "NEW_CONTENT_OPPORTUNITIES",
  "PRODUCT_UPDATES",
];

export default async function AccountSettingsPage() {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  const admin = createSupabaseAdminClient();
  const workspaceId = membership?.workspace_id;

  const [
    profileResult,
    billingResult,
    creditResult,
    transactionsResult,
    preferencesResult,
  ] = await Promise.allSettled([
    admin
      .from("profiles")
      .select("display_name, timezone, locale")
      .eq("id", user.id)
      .maybeSingle(),
    workspaceId ? getWorkspaceBilling(workspaceId) : Promise.resolve(null),
    workspaceId
      ? getWorkspaceCreditBalance(workspaceId)
      : Promise.resolve(null),
    workspaceId
      ? admin
          .from("credit_transactions")
          .select(
            "id, description, transaction_type, amount, monthly_balance_after, purchased_balance_after, created_at",
          )
          .eq("workspace_id", workspaceId)
          .order("created_at", { ascending: false })
          .limit(5)
      : Promise.resolve({ data: [] }),
    workspaceId
      ? admin
          .from("user_notification_preferences")
          .select("notification_type, email_enabled, in_app_enabled")
          .eq("user_id", user.id)
          .eq("workspace_id", workspaceId)
      : Promise.resolve({ data: [] }),
  ]);

  const profile =
    profileResult.status === "fulfilled" ? profileResult.value.data : null;
  const billing =
    billingResult.status === "fulfilled" ? billingResult.value : null;
  const creditBalance =
    creditResult.status === "fulfilled" ? creditResult.value : null;
  const transactions =
    transactionsResult.status === "fulfilled"
      ? (transactionsResult.value.data ?? [])
      : [];
  const storedPreferences =
    preferencesResult.status === "fulfilled"
      ? (preferencesResult.value.data ?? [])
      : [];
  const billingPlan: unknown = billing?.plan;
  const plan = isPlanKey(billingPlan) ? billingPlan : "FREE";
  const canManage = membership
    ? ["OWNER", "ADMIN"].includes(membership.role)
    : false;

  return (
    <AccountSettings
      email={user.email ?? ""}
      emailConfirmed={Boolean(user.email_confirmed_at)}
      displayName={
        profile?.display_name ||
        (typeof user.user_metadata?.display_name === "string"
          ? user.user_metadata.display_name
          : user.email?.split("@")[0] || "")
      }
      timezone={profile?.timezone || "Europe/London"}
      locale={profile?.locale || "en-GB"}
      workspace={
        membership
          ? {
              id: membership.workspace_id,
              name: membership.workspaces[0]?.name ?? "Workspace",
              role: membership.role,
            }
          : null
      }
      subscription={
        billingResult.status === "rejected"
          ? null
          : {
              planName: PLAN_CONFIG[plan].name,
              price:
                billing?.billing_interval === "ANNUAL"
                  ? `${PLAN_CONFIG[plan].priceDisplay.replace(" per month", "")} annually`
                  : PLAN_CONFIG[plan].priceDisplay,
              status: billing?.status
                ? String(billing.status).replaceAll("_", " ")
                : plan === "FREE"
                  ? "Free"
                  : "No active subscription",
              periodEndsAt: billing?.current_period_ends_at ?? null,
              cancelAtPeriodEnd: Boolean(billing?.cancel_at_period_end),
              hasPortal: Boolean(billing?.stripe_customer_id),
              canManage,
            }
      }
      credits={
        creditBalance
          ? {
              total:
                creditBalance.monthly_credits_remaining +
                creditBalance.purchased_credits_remaining,
              allowance: creditBalance.monthly_credits_allowance,
              remainingMonthly: creditBalance.monthly_credits_remaining,
              nextRefresh: creditBalance.billing_period_end ?? null,
              transactions: transactions.map((transaction) => ({
                id: transaction.id,
                description: transaction.description,
                type: transaction.transaction_type,
                amount: transaction.amount,
                balance:
                  transaction.monthly_balance_after +
                  transaction.purchased_balance_after,
                createdAt: transaction.created_at,
              })),
            }
          : null
      }
      preferences={notificationTypes.map((notificationType) => {
        const existing = storedPreferences.find(
          (preference) => preference.notification_type === notificationType,
        );
        return {
          notificationType,
          inAppEnabled: existing?.in_app_enabled ?? true,
          emailEnabled:
            existing?.email_enabled ??
            [
              "PUBLISHING_FAILURES",
              "APPROVAL_REQUESTS",
              "SOCIAL_ACCOUNT_DISCONNECTED",
              "AUTOPILOT_PAUSED",
            ].includes(notificationType),
        };
      })}
    />
  );
}

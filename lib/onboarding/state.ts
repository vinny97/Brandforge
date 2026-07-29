import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";

export const workspaceOnboardingStates = [
  "NOT_STARTED",
  "BASIC_DETAILS",
  "FAST_SCAN_RUNNING",
  "REVIEW_REQUIRED",
  "CORE_COMPLETE",
  "DEEP_SCAN_RUNNING",
  "COMPLETE",
  "FAILED_RECOVERABLE",
] as const;

export type WorkspaceOnboardingState =
  (typeof workspaceOnboardingStates)[number];

export type WorkspaceOnboardingRecord = {
  workspace_id: string;
  brand_id: string | null;
  owner_user_id: string;
  status: WorkspaceOnboardingState;
  core_completed_at: string | null;
};

const dashboardStates = new Set<WorkspaceOnboardingState>([
  "CORE_COMPLETE",
  "DEEP_SCAN_RUNNING",
  "COMPLETE",
]);

export function onboardingAllowsDashboard(status: WorkspaceOnboardingState) {
  return dashboardStates.has(status);
}

export function onboardingRouteFor(input: {
  featureEnabled: boolean;
  membershipRole: string | null | undefined;
  userId: string;
  onboarding: WorkspaceOnboardingRecord | null;
}) {
  if (!input.featureEnabled || input.membershipRole !== "OWNER") return null;
  if (!input.onboarding || input.onboarding.owner_user_id !== input.userId)
    return "/app/onboarding";
  return onboardingAllowsDashboard(input.onboarding.status)
    ? null
    : `/app/onboarding?brandId=${encodeURIComponent(input.onboarding.brand_id ?? "")}`;
}

export async function getWorkspaceOnboarding(
  database: SupabaseClient,
  workspaceId: string,
) {
  const { data, error } = await database
    .from("workspace_onboarding")
    .select("workspace_id,brand_id,owner_user_id,status,core_completed_at")
    .eq("workspace_id", workspaceId)
    .maybeSingle();
  if (error) throw error;
  return data as WorkspaceOnboardingRecord | null;
}

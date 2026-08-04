import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { safeAppReturnPath } from "@/lib/auth/return-path";

export const workspaceOnboardingStates = [
  "NOT_STARTED",
  // BASIC_DETAILS is retained while existing rows are migrated.
  "BASIC_DETAILS",
  "BASIC_DETAILS_REQUIRED",
  "FAST_SCAN_QUEUED",
  "FAST_SCAN_RUNNING",
  "CREATING_CONTENT_PLAN",
  "GENERATING_PREVIEW_POSTS",
  "PREVIEW_READY",
  "AWAITING_UPGRADE",
  "REVIEW_REQUIRED",
  "CORE_COMPLETE",
  "DEEP_SCAN_QUEUED",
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

/**
 * States where /app (dashboard) is allowed.
 * PREVIEW_READY / AWAITING_UPGRADE still need channels + mode in the wizard —
 * do not force users off /app/onboarding for those.
 */
const dashboardStates = new Set<WorkspaceOnboardingState>([
  "PREVIEW_READY",
  "AWAITING_UPGRADE",
  "CORE_COMPLETE",
  "DEEP_SCAN_QUEUED",
  "DEEP_SCAN_RUNNING",
  "COMPLETE",
]);

/** Wizard finished: stale /app/onboarding URLs may leave for returnTo or /app. */
const wizardFinishedStates = new Set<WorkspaceOnboardingState>([
  "CORE_COMPLETE",
  "DEEP_SCAN_QUEUED",
  "DEEP_SCAN_RUNNING",
  "COMPLETE",
]);

const onboardingSteps = new Set([
  "workspace",
  "analyse",
  "scan",
  "review",
  "preferences",
  "creating",
  "competitors",
  "preview",
  "generate",
  "channels",
  "mode",
]);

export function onboardingAllowsDashboard(status: WorkspaceOnboardingState) {
  return dashboardStates.has(status);
}

/** True after confirm/automation step — not merely when preview posts exist. */
export function onboardingWizardFinished(status: WorkspaceOnboardingState) {
  return wizardFinishedStates.has(status);
}

export function safeOnboardingReturnPath(value: string | null | undefined) {
  return safeAppReturnPath(value);
}

function defaultStepForOnboarding(status: WorkspaceOnboardingState) {
  if (
    status === "FAST_SCAN_QUEUED" ||
    status === "FAST_SCAN_RUNNING" ||
    status === "CREATING_CONTENT_PLAN" ||
    status === "GENERATING_PREVIEW_POSTS" ||
    status === "PREVIEW_READY" ||
    status === "AWAITING_UPGRADE" ||
    status === "REVIEW_REQUIRED" ||
    status === "FAILED_RECOVERABLE"
  ) {
    return status === "PREVIEW_READY" || status === "AWAITING_UPGRADE"
      ? "preview"
      : "review";
  }
  return "workspace";
}

function isCurrentOnboardingPath(
  requestedPath: string,
  brandId: string | null,
  defaultStep: string,
) {
  const url = new URL(requestedPath, "https://brandforge.local");
  if (url.pathname !== "/app/onboarding") return false;
  if (brandId && url.searchParams.get("brandId") !== brandId) return false;
  const step = url.searchParams.get("step");
  if (!step) return defaultStep === "workspace";
  return Boolean(step && onboardingSteps.has(step));
}

function onboardingUrl(
  brandId: string | null,
  requestedPath?: string,
  step = "workspace",
) {
  const params = new URLSearchParams();
  if (brandId) params.set("brandId", brandId);
  if (step !== "workspace") params.set("step", step);
  const returnTo = safeOnboardingReturnPath(requestedPath);
  if (returnTo !== "/app" && !returnTo.startsWith("/app/onboarding"))
    params.set("returnTo", returnTo);
  const query = params.toString();
  return `/app/onboarding${query ? `?${query}` : ""}`;
}

export function onboardingRouteFor(input: {
  featureEnabled: boolean;
  membershipRole: string | null | undefined;
  userId: string;
  onboarding: WorkspaceOnboardingRecord | null;
  requestedPath?: string;
}) {
  if (!input.featureEnabled || input.membershipRole !== "OWNER") return null;
  if (!input.onboarding || input.onboarding.owner_user_id !== input.userId)
    return onboardingUrl(null, input.requestedPath);
  const requestedPath = safeOnboardingReturnPath(input.requestedPath);
  const defaultStep = defaultStepForOnboarding(input.onboarding.status);
  if (
    isCurrentOnboardingPath(
      requestedPath,
      input.onboarding.brand_id,
      defaultStep,
    )
  )
    return null;

  // Dashboard is open at PREVIEW_READY, but channels/mode still belong in the
  // wizard. Only skip the forced onboarding URL once the wizard is finished.
  if (onboardingAllowsDashboard(input.onboarding.status)) {
    if (onboardingWizardFinished(input.onboarding.status)) return null;
    const url = new URL(requestedPath, "https://brandforge.local");
    // Bare or invalid onboarding URL → canonical preview step.
    if (url.pathname === "/app/onboarding") {
      return onboardingUrl(
        input.onboarding.brand_id,
        requestedPath,
        defaultStep,
      );
    }
    // /app and other app routes are allowed while preview is ready.
    return null;
  }

  return onboardingUrl(input.onboarding.brand_id, requestedPath, defaultStep);
}

export function resolvePostAuthDestination(input: {
  featureEnabled: boolean;
  membershipRole: string | null | undefined;
  userId: string;
  onboarding: WorkspaceOnboardingRecord | null;
  requestedPath?: string;
}) {
  const requestedPath = safeOnboardingReturnPath(input.requestedPath);
  const onboardingRoute = onboardingRouteFor({ ...input, requestedPath });
  if (onboardingRoute) return onboardingRoute;
  // Only leave the wizard after confirm/automation — not when previews unlock.
  if (
    input.onboarding &&
    onboardingWizardFinished(input.onboarding.status)
  ) {
    const requestedUrl = new URL(requestedPath, "https://brandforge.local");
    if (requestedUrl.pathname === "/app/onboarding")
      return safeOnboardingReturnPath(
        requestedUrl.searchParams.get("returnTo"),
      );
  }
  return requestedPath;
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

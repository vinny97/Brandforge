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
  "PROFILE_CONFIRMED",
  "SUBSCRIPTION_ACTIVE",
  "CHANNEL_SETUP",
  "MODE_SETUP",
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
 * Dashboard / main product access only after wizard completes (post-pay mode step).
 * PREVIEW_READY and AWAITING_UPGRADE deliberately do NOT allow the dashboard.
 */
const dashboardStates = new Set<WorkspaceOnboardingState>([
  "CORE_COMPLETE",
  "DEEP_SCAN_QUEUED",
  "DEEP_SCAN_RUNNING",
  "COMPLETE",
]);

/** Wizard finished: user may leave /app/onboarding for returnTo or /app. */
const wizardFinishedStates = new Set<WorkspaceOnboardingState>([
  "CORE_COMPLETE",
  "DEEP_SCAN_QUEUED",
  "DEEP_SCAN_RUNNING",
  "COMPLETE",
]);

/** Pre-payment wizard steps (no subscription required). */
export const prePaymentOnboardingSteps = new Set([
  "workspace",
  "analyse",
  "scan",
  "review",
  "photos",
  "preferences",
  "creating",
  "preview",
  "generate",
]);

/** Post-payment wizard steps (subscription required). */
export const postPaymentOnboardingSteps = new Set(["channels", "mode"]);

const onboardingSteps = new Set([
  ...prePaymentOnboardingSteps,
  ...postPaymentOnboardingSteps,
  "competitors", // legacy URL — redirected away in conversion path
  "subscribe",
]);

export function onboardingAllowsDashboard(status: WorkspaceOnboardingState) {
  return dashboardStates.has(status);
}

/** True after confirm/automation step — not merely when preview posts exist. */
export function onboardingWizardFinished(status: WorkspaceOnboardingState) {
  return wizardFinishedStates.has(status);
}

/** Steps that require an active subscription before rendering. */
export function onboardingStepRequiresSubscription(step: string) {
  return postPaymentOnboardingSteps.has(step);
}

export function safeOnboardingReturnPath(value: string | null | undefined) {
  return safeAppReturnPath(value);
}

export function defaultStepForOnboarding(status: WorkspaceOnboardingState) {
  // Preview generation statuses only after the customer has finished preferences.
  // Scan synthesis must leave status at REVIEW_REQUIRED, not jump here early.
  if (status === "PREVIEW_READY" || status === "AWAITING_UPGRADE") {
    return "preview";
  }
  if (
    status === "GENERATING_PREVIEW_POSTS" ||
    status === "CREATING_CONTENT_PLAN"
  ) {
    return "creating";
  }
  if (status === "SUBSCRIPTION_ACTIVE" || status === "CHANNEL_SETUP")
    return "channels";
  if (status === "MODE_SETUP") return "mode";
  if (
    status === "FAST_SCAN_QUEUED" ||
    status === "FAST_SCAN_RUNNING" ||
    status === "REVIEW_REQUIRED" ||
    status === "PROFILE_CONFIRMED" ||
    status === "FAILED_RECOVERABLE"
  ) {
    return "review";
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
  /** When false, post-pay steps redirect to preview. */
  hasActiveSubscription?: boolean;
}) {
  if (!input.featureEnabled || input.membershipRole !== "OWNER") return null;
  if (!input.onboarding || input.onboarding.owner_user_id !== input.userId)
    return onboardingUrl(null, input.requestedPath);

  const requestedPath = safeOnboardingReturnPath(input.requestedPath);
  const defaultStep = defaultStepForOnboarding(input.onboarding.status);
  const url = new URL(requestedPath, "https://brandforge.local");
  const requestedStep = url.searchParams.get("step") || "workspace";
  const subscribed = input.hasActiveSubscription !== false;

  // Post-pay steps without an active subscription → force preview.
  if (
    url.pathname === "/app/onboarding" &&
    onboardingStepRequiresSubscription(requestedStep) &&
    !subscribed
  ) {
    return onboardingUrl(
      input.onboarding.brand_id,
      requestedPath,
      "preview",
    );
  }

  // Legacy competitors step → resume at business review (never jump to creating).
  if (
    url.pathname === "/app/onboarding" &&
    requestedStep === "competitors"
  ) {
    return onboardingUrl(
      input.onboarding.brand_id,
      requestedPath,
      "review",
    );
  }

  if (
    isCurrentOnboardingPath(
      requestedPath,
      input.onboarding.brand_id,
      defaultStep,
    )
  )
    return null;

  // Only leave the wizard once fully complete (mode confirmed).
  if (onboardingAllowsDashboard(input.onboarding.status)) {
    if (onboardingWizardFinished(input.onboarding.status)) return null;
  }

  // Incomplete users always forced back to onboarding (never bare /app).
  if (!onboardingAllowsDashboard(input.onboarding.status)) {
    if (url.pathname === "/app/onboarding") {
      // Bare onboarding URL (no step) → canonical step for status.
      if (!url.searchParams.get("step")) {
        return onboardingUrl(
          input.onboarding.brand_id,
          requestedPath,
          defaultStep,
        );
      }
      // Stay on valid pre-pay steps; otherwise canonical default.
      if (
        prePaymentOnboardingSteps.has(requestedStep) ||
        (postPaymentOnboardingSteps.has(requestedStep) && subscribed)
      ) {
        return null;
      }
      return onboardingUrl(
        input.onboarding.brand_id,
        requestedPath,
        defaultStep,
      );
    }
    return onboardingUrl(
      input.onboarding.brand_id,
      requestedPath,
      defaultStep,
    );
  }

  return onboardingUrl(input.onboarding.brand_id, requestedPath, defaultStep);
}

export function resolvePostAuthDestination(input: {
  featureEnabled: boolean;
  membershipRole: string | null | undefined;
  userId: string;
  onboarding: WorkspaceOnboardingRecord | null;
  requestedPath?: string;
  hasActiveSubscription?: boolean;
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

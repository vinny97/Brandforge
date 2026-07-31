export const ACCESSIBLE_BILLING_STATUSES = ["trialing", "active"] as const;

export const BILLING_TRIAL_DAYS = 3;

export function billingStatusAllowsAccess(status?: string | null) {
  return ACCESSIBLE_BILLING_STATUSES.includes(
    status as (typeof ACCESSIBLE_BILLING_STATUSES)[number],
  );
}

/** Production is always subscription-gated; local development may opt in. */
export function billingGateIsRequired(billingEnabled: boolean) {
  return process.env.NODE_ENV === "production" || billingEnabled;
}

export function safeBillingReturnPath(value?: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/app";
  const parsed = new URL(value, "https://brandforge.local");
  if (parsed.origin !== "https://brandforge.local") return "/app";
  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

export function unixToIso(value?: number | null) {
  return value ? new Date(value * 1000).toISOString() : null;
}

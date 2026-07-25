export const ACCESSIBLE_BILLING_STATUSES = [
  "not_started",
  "trialing",
  "active",
] as const;

export function billingStatusAllowsAccess(status?: string | null) {
  return ACCESSIBLE_BILLING_STATUSES.includes(
    status as (typeof ACCESSIBLE_BILLING_STATUSES)[number],
  );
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

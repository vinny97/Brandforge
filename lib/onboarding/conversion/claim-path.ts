/**
 * Helpers for carrying anonymous scan claim tokens through signup/login.
 * Safe for client and server (no secrets, no server-only).
 */

export function buildOnboardingClaimNextPath(claimToken: string) {
  const token = claimToken.trim();
  if (!token || token.length > 128 || !/^[a-zA-Z0-9_-]+$/.test(token))
    return "/app/onboarding";
  return `/app/onboarding?onboardingClaim=${encodeURIComponent(token)}`;
}

export function extractOnboardingClaim(
  searchParams: Record<string, string | string[] | undefined> | URLSearchParams,
) {
  const get = (key: string) => {
    if (searchParams instanceof URLSearchParams)
      return searchParams.get(key) ?? undefined;
    const value = searchParams[key];
    return Array.isArray(value) ? value[0] : value;
  };
  const claim =
    get("onboardingClaim") ?? get("claimToken") ?? get("claim") ?? "";
  return claim.trim() || null;
}

const LOCAL_ORIGIN = "https://brandforge.local";

/**
 * Accept only absolute BrandForge application paths as post-auth destinations.
 * Keeping this in one place prevents OAuth, password sign-in, and onboarding
 * from drifting into different open-redirect policies.
 */
export function safeAppReturnPath(value: string | null | undefined) {
  if (
    !value ||
    (value !== "/app" && !value.startsWith("/app/")) ||
    value.startsWith("//")
  )
    return "/app";

  const url = new URL(value, LOCAL_ORIGIN);
  if (url.origin !== LOCAL_ORIGIN) return "/app";

  return `${url.pathname}${url.search}${url.hash}`;
}

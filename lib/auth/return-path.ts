const LOCAL_ORIGIN = "https://brandforge.local";

/**
 * Accept only absolute BrandForge application paths as post-auth destinations.
 * Keeping this in one place prevents OAuth, password sign-in, and onboarding
 * from drifting into different open-redirect policies.
 */
export function safeAppReturnPath(value: string | null | undefined) {
  if (!value || !value.startsWith("/") || value.startsWith("//"))
    return "/app";

  let url: URL;
  try {
    url = new URL(value, LOCAL_ORIGIN);
  } catch {
    return "/app";
  }
  if (
    url.origin !== LOCAL_ORIGIN ||
    (url.pathname !== "/app" && !url.pathname.startsWith("/app/"))
  )
    return "/app";

  return `${url.pathname}${url.search}${url.hash}`;
}

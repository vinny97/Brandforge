import { safeAppReturnPath } from "@/lib/auth/return-path";

export type OAuthCallbackFailure =
  | "oauth_cancelled"
  | "oauth_invalid_callback"
  | "oauth_failed";

export function googleOAuthCallbackUrl(origin: string, nextPath?: string) {
  const callbackUrl = new URL("/auth/callback", origin);
  callbackUrl.searchParams.set("next", safeAppReturnPath(nextPath));
  return callbackUrl.toString();
}

export function oauthCallbackFailure(input: {
  code: string | null;
  providerError: string | null;
}): OAuthCallbackFailure | null {
  if (input.providerError === "access_denied") return "oauth_cancelled";
  if (input.providerError) return "oauth_failed";
  if (!input.code) return "oauth_invalid_callback";
  return null;
}

export function oauthFailureMessage(failure?: string) {
  switch (failure) {
    case "oauth_cancelled":
      return "Google sign-in was cancelled. You can try again whenever you’re ready.";
    case "oauth_invalid_callback":
      return "That Google sign-in link is invalid or has expired. Please try again.";
    case "oauth_failed":
      return "We couldn’t complete Google sign-in. Please try again.";
    default:
      return null;
  }
}

import { describe, expect, it } from "vitest";
import {
  googleOAuthCallbackUrl,
  oauthCallbackFailure,
  oauthFailureMessage,
} from "@/lib/auth/oauth";
import { resolvePostAuthDestination } from "@/lib/onboarding/state";

const incompleteOnboarding = {
  workspace_id: "workspace-1",
  brand_id: "brand-1",
  owner_user_id: "user-1",
  status: "BASIC_DETAILS" as const,
  core_completed_at: null,
};

describe("Google OAuth authentication", () => {
  it("sends a new OAuth user to onboarding", () => {
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "user-1",
        onboarding: null,
        requestedPath: "/app",
      }),
    ).toBe("/app/onboarding");
  });

  it("sends a returning, onboarded OAuth user to their requested app route", () => {
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "user-1",
        onboarding: {
          ...incompleteOnboarding,
          status: "COMPLETE",
          core_completed_at: "2026-08-03T10:00:00.000Z",
        },
        requestedPath: "/app/settings",
      }),
    ).toBe("/app/settings");
  });

  it("preserves a safe requested destination while onboarding is incomplete", () => {
    expect(
      resolvePostAuthDestination({
        featureEnabled: true,
        membershipRole: "OWNER",
        userId: "user-1",
        onboarding: incompleteOnboarding,
        requestedPath: "/app/create?source=google",
      }),
    ).toBe(
      "/app/onboarding?brandId=brand-1&returnTo=%2Fapp%2Fcreate%3Fsource%3Dgoogle",
    );
  });

  it("reports rejected Google consent without exposing provider details", () => {
    expect(
      oauthCallbackFailure({ code: null, providerError: "access_denied" }),
    ).toBe("oauth_cancelled");
    expect(oauthFailureMessage("oauth_cancelled")).toContain("cancelled");
  });

  it("rejects an invalid callback with no authorization code", () => {
    expect(oauthCallbackFailure({ code: null, providerError: null })).toBe(
      "oauth_invalid_callback",
    );
  });

  it("only preserves safe in-app destinations in the callback URL", () => {
    expect(
      googleOAuthCallbackUrl("https://brand-forge.co.uk", "//evil.example"),
    ).toBe("https://brand-forge.co.uk/auth/callback?next=%2Fapp");
    expect(
      googleOAuthCallbackUrl(
        "https://brand-forge.co.uk",
        "/app/create?source=google",
      ),
    ).toBe(
      "https://brand-forge.co.uk/auth/callback?next=%2Fapp%2Fcreate%3Fsource%3Dgoogle",
    );
    expect(
      googleOAuthCallbackUrl("https://brand-forge.co.uk", "/application"),
    ).toBe("https://brand-forge.co.uk/auth/callback?next=%2Fapp");
  });
});

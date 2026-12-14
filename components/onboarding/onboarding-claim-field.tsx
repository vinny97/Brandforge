"use client";

import { useSyncExternalStore } from "react";

const noopSubscribe = () => () => {};

function getClientClaimToken() {
  try {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get("onboardingClaim");
    const fromStorage = window.sessionStorage.getItem(
      "brandforge_onboarding_claim",
    );
    return fromQuery || fromStorage || "";
  } catch {
    return "";
  }
}

/** Injects pre-signup claim token from sessionStorage into the workspace form. */
export function OnboardingClaimField() {
  const token = useSyncExternalStore(
    noopSubscribe,
    getClientClaimToken,
    () => "",
  );
  if (!token) return null;
  return <input type="hidden" name="onboardingClaim" value={token} />;
}

"use client";

import { useEffect, useState } from "react";

/** Injects pre-signup claim token from sessionStorage into the workspace form. */
export function OnboardingClaimField() {
  const [token, setToken] = useState("");
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const fromQuery = params.get("onboardingClaim");
      const fromStorage = window.sessionStorage.getItem(
        "brandforge_onboarding_claim",
      );
      setToken(fromQuery || fromStorage || "");
    } catch {
      setToken("");
    }
  }, []);
  if (!token) return null;
  return <input type="hidden" name="onboardingClaim" value={token} />;
}

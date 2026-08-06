"use client";

import { OnboardingLoadingButton } from "@/components/ui/loading-button";

/**
 * Standard onboarding form submit with immediate loading feedback.
 * Must be rendered inside a <form> that uses a server action.
 */
export function OnboardingSubmitButton({
  label,
  pendingLabel,
  className,
  variant = "default",
}: {
  label: string;
  pendingLabel: string;
  className?: string;
  variant?: "default" | "secondary" | "outline" | "ghost";
}) {
  return (
    <OnboardingLoadingButton
      label={label}
      loadingLabel={pendingLabel}
      variant={variant}
      className={className}
    />
  );
}

"use client";

import * as React from "react";
import { LoaderCircle } from "lucide-react";
import { useFormStatus } from "react-dom";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type ButtonVariant = "default" | "secondary" | "outline" | "ghost";
type ButtonSize = "default" | "sm" | "lg";

export type LoadingButtonProps = Omit<
  React.ButtonHTMLAttributes<HTMLButtonElement>,
  "children"
> & {
  /** Idle label */
  label: string;
  /** Label while pending (defaults to “Working…”) */
  loadingLabel?: string;
  /** External pending (useTransition / useActionState) — OR use form status */
  isLoading?: boolean;
  /** Prefer form pending from nearest form (default true for type=submit) */
  useFormPending?: boolean;
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  showSpinner?: boolean;
};

/**
 * Shared loading CTA: immediate feedback, disabled while pending, spinner + label.
 * Prefer this over bare submit buttons so every click responds instantly.
 */
export function LoadingButton({
  label,
  loadingLabel = "Working…",
  isLoading = false,
  useFormPending,
  variant = "default",
  size = "default",
  fullWidth = false,
  showSpinner = true,
  className,
  type = "submit",
  disabled,
  ...props
}: LoadingButtonProps) {
  const formStatus = useFormStatus();
  const trackForm =
    useFormPending ?? (type === "submit" || type === undefined);
  const pending = Boolean(isLoading || (trackForm && formStatus.pending));
  const busy = pending;

  return (
    <Button
      type={type}
      variant={variant}
      size={size}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      aria-disabled={disabled || busy || undefined}
      aria-live="polite"
      className={cn(
        fullWidth && "w-full",
        busy && "cursor-wait",
        className,
      )}
      {...props}
    >
      {busy && showSpinner ? (
        <LoaderCircle
          size={size === "sm" ? 16 : 18}
          className="animate-spin motion-reduce:animate-none"
          aria-hidden
        />
      ) : null}
      <span>{busy ? loadingLabel : label}</span>
    </Button>
  );
}

/**
 * Onboarding-oriented alias with full-width defaults on small screens.
 */
export function OnboardingLoadingButton({
  className,
  size = "lg",
  fullWidth = true,
  ...props
}: LoadingButtonProps) {
  return (
    <LoadingButton
      size={size}
      fullWidth={fullWidth}
      className={cn("sm:w-fit", className)}
      {...props}
    />
  );
}

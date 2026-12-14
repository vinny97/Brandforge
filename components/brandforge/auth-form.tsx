"use client";

import Link from "next/link";
import { useActionState, useEffect, useState, useSyncExternalStore } from "react";
import {
  requestPasswordReset,
  resetPassword,
  signIn,
  signUp,
  type AuthActionState,
} from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { safeAppReturnPath } from "@/lib/auth/return-path";
import { googleOAuthCallbackUrl, oauthFailureMessage } from "@/lib/auth/oauth";
import { toast } from "@/lib/notifications/toast";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

const initialState: AuthActionState = {};
type AuthMode = "login" | "signup" | "forgot-password" | "reset-password";
const noopSubscribe = () => () => {};

function getStoredOnboardingClaim() {
  try {
    const stored = window.sessionStorage.getItem("brandforge_onboarding_claim");
    return stored && /^[a-zA-Z0-9_-]+$/.test(stored) ? stored : "";
  } catch {
    return "";
  }
}

export function AuthForm({
  mode,
  nextPath = "",
  oauthError,
}: {
  mode: AuthMode;
  nextPath?: string;
  oauthError?: string;
}) {
  const actionForMode =
    mode === "login"
      ? signIn
      : mode === "signup"
        ? signUp
        : mode === "forgot-password"
          ? requestPasswordReset
          : resetPassword;
  const [state, action, pending] = useActionState(actionForMode, initialState);
  const [googlePending, setGooglePending] = useState(false);
  const isSignup = mode === "signup";
  const isReset = mode === "reset-password";

  useEffect(() => {
    const message = oauthFailureMessage(oauthError);
    if (message) toast.error(message, { id: "error:google-oauth" });
  }, [oauthError]);

  // Persist anonymous website-scan claim across auth for conversion onboarding.
  const storedClaim = useSyncExternalStore(
    noopSubscribe,
    getStoredOnboardingClaim,
    () => "",
  );
  const resolvedNextPath = nextPath?.includes("onboardingClaim=")
    ? nextPath
    : storedClaim
      ? `/app/onboarding?onboardingClaim=${encodeURIComponent(storedClaim)}`
      : nextPath;

  async function continueWithGoogle() {
    setGooglePending(true);
    const { error } = await createSupabaseBrowserClient().auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: googleOAuthCallbackUrl(
          window.location.origin,
          safeAppReturnPath(resolvedNextPath || nextPath),
        ),
      },
    });
    if (error) {
      setGooglePending(false);
      toast.error("We couldn’t start Google sign-in. Please try again.", {
        id: "error:google-oauth",
      });
    }
  }

  if (isSignup && state.confirmationEmailSent) {
    return (
      <div className="grid gap-4 text-center">
        <h2 className="text-2xl font-semibold tracking-[-.04em]">
          Check your email
        </h2>
        <p className="text-[#6c6962]">
          We&apos;ve sent you an email. Check your inbox for the confirmation
          link to finish creating your account.
        </p>
        <Link
          className="text-sm font-semibold text-[#171716] underline underline-offset-4"
          href="/login"
        >
          Already confirmed? Sign in
        </Link>
      </div>
    );
  }
  if (mode === "forgot-password" && state.passwordResetEmailSent) {
    return (
      <div className="grid gap-4 text-center">
        <h2 className="text-2xl font-semibold tracking-[-.04em]">
          Check your email
        </h2>
        <p className="text-[#6c6962]">
          If there is an account for that email address, we&apos;ve sent a
          secure link to choose a new password.
        </p>
        <Link
          className="text-sm font-semibold text-[#171716] underline underline-offset-4"
          href="/login"
        >
          Back to sign in
        </Link>
      </div>
    );
  }

  return (
    <form action={action} className={`grid ${isSignup ? "gap-3" : "gap-4"}`}>
      {(resolvedNextPath || nextPath) && (
        <input
          type="hidden"
          name="next"
          value={resolvedNextPath || nextPath}
        />
      )}
      {isSignup && (
        <FormField label="Your name" htmlFor="displayName">
          <Input
            id="displayName"
            name="displayName"
            autoComplete="name"
            className="h-10"
            required
          />
        </FormField>
      )}
      {!isReset && (
        <FormField label="Email address" htmlFor="email">
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            className={isSignup ? "h-10" : undefined}
            required
          />
        </FormField>
      )}
      {mode !== "forgot-password" && (
        <FormField
          label={isReset ? "New password" : "Password"}
          htmlFor="password"
          hint={isSignup || isReset ? "8+ characters" : undefined}
        >
          <Input
            id="password"
            name="password"
            type="password"
            autoComplete={
              mode === "login" ? "current-password" : "new-password"
            }
            className={isSignup || isReset ? "h-10" : undefined}
            minLength={8}
            required
          />
        </FormField>
      )}
      {(isSignup || isReset) && (
        <FormField label="Confirm password" htmlFor="confirmPassword">
          <Input
            id="confirmPassword"
            name="confirmPassword"
            type="password"
            autoComplete="new-password"
            className="h-10"
            minLength={8}
            required
          />
        </FormField>
      )}
      {state.error && (
        <p
          role="alert"
          className="rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#9f3219]"
        >
          {state.error}
        </p>
      )}
      <Button
        type="submit"
        size={isSignup ? "default" : "lg"}
        disabled={pending || googlePending}
      >
        {pending
          ? "One moment…"
          : mode === "login"
            ? "Sign in"
            : isSignup
              ? "Create account"
              : mode === "forgot-password"
                ? "Send reset link"
                : "Save new password"}
      </Button>
      {!isReset && mode !== "forgot-password" && (
        <>
          <div
            className="flex items-center gap-3 text-xs text-[#77736a]"
            aria-hidden="true"
          >
            <span className="h-px flex-1 bg-[#e0ded7]" />
            or
            <span className="h-px flex-1 bg-[#e0ded7]" />
          </div>
          <Button
            type="button"
            variant="outline"
            size={isSignup ? "default" : "lg"}
            disabled={pending || googlePending}
            onClick={() => void continueWithGoogle()}
          >
            {googlePending ? "Opening Google…" : "Continue with Google"}
          </Button>
        </>
      )}
      {mode === "login" && (
        <Link
          className="text-center text-sm font-semibold text-[#171716] underline underline-offset-4"
          href="/forgot-password"
        >
          Forgot password?
        </Link>
      )}
      <p className="text-center text-sm text-[#6c6962]">
        {isSignup ? "Already have an account?" : "New to BrandForge?"}{" "}
        <Link
          className="font-semibold text-[#171716] underline underline-offset-4"
          href={isSignup ? "/login" : "/signup"}
        >
          {isSignup ? "Sign in" : "Create an account"}
        </Link>
      </p>
    </form>
  );
}

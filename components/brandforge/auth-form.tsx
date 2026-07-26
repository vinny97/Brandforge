"use client";

import { useActionState } from "react";
import Link from "next/link";
import { signIn, signUp, type AuthActionState } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";

const initialState: AuthActionState = {};

export function AuthForm({
  mode,
  nextPath = "",
}: {
  mode: "login" | "signup";
  nextPath?: string;
}) {
  const [state, action, pending] = useActionState(
    mode === "login" ? signIn : signUp,
    initialState,
  );

  if (mode === "signup" && state.confirmationEmailSent) {
    return (
      <div className="grid gap-4 text-center">
        <h2 className="text-2xl font-semibold tracking-[-.04em]">
          Check your email
        </h2>
        <p className="text-[#6c6962]">
          We&apos;ve sent you an email. Check your inbox for the confirmation
          link to finish creating your account.
        </p>
        <p className="text-sm text-[#6c6962]">
          Already confirmed?{" "}
          <Link
            className="font-semibold text-[#171716] underline underline-offset-4"
            href="/login"
          >
            Sign in
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form
      action={action}
      className={`grid ${mode === "signup" ? "gap-3" : "gap-4"}`}
    >
      {nextPath && <input type="hidden" name="next" value={nextPath} />}
      {mode === "signup" && (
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
      <FormField label="Email address" htmlFor="email">
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          className={mode === "signup" ? "h-10" : undefined}
          required
        />
      </FormField>
      <FormField
        label="Password"
        htmlFor="password"
        hint={mode === "signup" ? "8+ characters" : undefined}
      >
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          className={mode === "signup" ? "h-10" : undefined}
          minLength={8}
          required
        />
      </FormField>
      {mode === "signup" && (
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
        size={mode === "signup" ? "default" : "lg"}
        disabled={pending}
      >
        {pending
          ? "One moment…"
          : mode === "login"
            ? "Sign in"
            : "Create account"}
      </Button>
      <p className="text-center text-sm text-[#6c6962]">
        {mode === "login" ? "New to BrandForge?" : "Already have an account?"}{" "}
        <Link
          className="font-semibold text-[#171716] underline underline-offset-4"
          href={mode === "login" ? "/signup" : "/login"}
        >
          {mode === "login" ? "Create an account" : "Sign in"}
        </Link>
      </p>
    </form>
  );
}

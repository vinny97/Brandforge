"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  sendPasswordResetEmail,
  sendSignupConfirmationEmail,
} from "@/lib/email/resend";
import { resolvePostAuthDestinationForUser } from "@/lib/onboarding/destination";

export type AuthActionState = {
  error?: string;
  confirmationEmailSent?: boolean;
  passwordResetEmailSent?: boolean;
};

export async function signIn(
  _: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const nextPath = safeReturnPath(String(formData.get("next") ?? ""));
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error) return { error: "Email or password is incorrect." };
  redirect(
    await resolvePostAuthDestinationForUser({
      userId: data.user.id,
      requestedPath: nextPath,
    }),
  );
}

export async function signUp(
  _: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const displayName = String(formData.get("displayName") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  const nextPath = safeReturnPath(String(formData.get("next") ?? ""));
  if (displayName.length < 2) return { error: "Enter your name." };
  if (password.length < 8)
    return { error: "Use at least 8 characters for your password." };
  if (password !== confirmPassword) return { error: "Passwords do not match." };
  const { data, error } =
    await createSupabaseAdminClient().auth.admin.generateLink({
      type: "signup",
      email,
      password,
      options: {
        data: { display_name: displayName },
        redirectTo: `${await getApplicationOrigin()}/auth/complete?next=${encodeURIComponent(nextPath)}`,
      },
    });
  if (error) return { error: error.message };
  try {
    await sendSignupConfirmationEmail({
      email,
      confirmationUrl: data.properties.action_link,
    });
  } catch (emailError) {
    console.error("Signup email delivery failed", { emailError });
    return {
      error: "We could not send the confirmation email. Please try again.",
    };
  }
  return { confirmationEmailSent: true };
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/");
}

export async function requestPasswordReset(
  _: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return { error: "Enter your email address." };
  const { data, error } =
    await createSupabaseAdminClient().auth.admin.generateLink({
      type: "recovery",
      email,
      options: {
        redirectTo: `${await getApplicationOrigin()}/auth/complete?next=/reset-password`,
      },
    });
  if (!error && data.properties.action_link) {
    try {
      await sendPasswordResetEmail({
        email,
        resetUrl: data.properties.action_link,
      });
    } catch (emailError) {
      console.error("Password reset email delivery failed", { emailError });
      return { error: "We could not send that reset email. Please try again." };
    }
  }
  return { passwordResetEmailSent: true };
}

export async function resetPassword(
  _: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const password = String(formData.get("password") ?? "");
  const confirmPassword = String(formData.get("confirmPassword") ?? "");
  if (password.length < 8)
    return { error: "Use at least 8 characters for your password." };
  if (password !== confirmPassword) return { error: "Passwords do not match." };
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error)
    return { error: "That reset link has expired. Request a new reset email." };
  redirect("/login?reset=success");
}

function safeReturnPath(value: string) {
  if (!value.startsWith("/") || value.startsWith("//")) return "/app";

  const url = new URL(value, "https://brandforge.local");
  if (url.origin === "https://brandforge.local")
    return `${url.pathname}${url.search}${url.hash}`;
  return "/app";
}

async function getApplicationOrigin() {
  const configuredUrl = process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL;
  if (configuredUrl) {
    const origin = new URL(configuredUrl).origin;
    if (
      process.env.NODE_ENV === "production" &&
      origin === "https://brandforge-q23p.onrender.com"
    ) {
      return "https://brand-forge.co.uk";
    }
    return origin;
  }

  const requestHeaders = await headers();
  const forwardedHost = requestHeaders
    .get("x-forwarded-host")
    ?.split(",")[0]
    ?.trim();
  const host = forwardedHost ?? requestHeaders.get("host");
  const forwardedProtocol = requestHeaders
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim();
  const protocol =
    forwardedProtocol === "http" || forwardedProtocol === "https"
      ? forwardedProtocol
      : host?.includes("localhost")
        ? "http"
        : "https";

  return `${protocol}://${host ?? "brand-forge.co.uk"}`;
}

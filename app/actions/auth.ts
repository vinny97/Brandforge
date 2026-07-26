"use server";

import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type AuthActionState = {
  error?: string;
  confirmationEmailSent?: boolean;
};

export async function signIn(
  _: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const nextPath = safeReturnPath(String(formData.get("next") ?? ""));
  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "Email or password is incorrect." };
  redirect(nextPath);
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
  if (password !== confirmPassword)
    return { error: "Passwords do not match." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: displayName },
      emailRedirectTo: `${await getApplicationOrigin()}/auth/callback?next=${encodeURIComponent(nextPath)}`,
    },
  });
  if (error) return { error: error.message };
  if (!data.session) return { confirmationEmailSent: true };
  redirect(nextPath);
}

export async function signOut() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect("/");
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
  if (configuredUrl) return new URL(configuredUrl).origin;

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

  return `${protocol}://${host ?? "brandforge-q23p.onrender.com"}`;
}

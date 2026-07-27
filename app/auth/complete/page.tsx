"use client";

import { useEffect, useState } from "react";
import { BrandMark } from "@/components/brandforge/brand-mark";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

function safeReturnPath(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//"))
    return "/app/onboarding";
  return value;
}

export default function AuthCompletePage() {
  const [message, setMessage] = useState("Confirming your account…");

  useEffect(() => {
    async function completeAuthentication() {
      const hash = new URLSearchParams(window.location.hash.slice(1));
      const accessToken = hash.get("access_token");
      const refreshToken = hash.get("refresh_token");
      const next = safeReturnPath(
        new URLSearchParams(window.location.search).get("next"),
      );
      if (!accessToken || !refreshToken) {
        window.location.replace("/login?error=confirmation_failed");
        return;
      }
      const { error } = await createSupabaseBrowserClient().auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error) {
        window.location.replace("/login?error=confirmation_failed");
        return;
      }
      setMessage("All set — taking you to BrandForge…");
      window.location.replace(next);
    }
    void completeAuthentication();
  }, []);

  return (
    <main className="grid min-h-screen place-items-center bg-[#f6f5f0] p-6">
      <div className="w-full max-w-md text-center">
        <div className="flex justify-center">
          <BrandMark />
        </div>
        <h1 className="mt-14 text-3xl font-semibold tracking-[-.05em]">
          {message}
        </h1>
      </div>
    </main>
  );
}

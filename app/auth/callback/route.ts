import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnvironment } from "@/lib/config/env";
import { getPublicOrigin } from "@/lib/http/public-origin";

export async function GET(request: NextRequest) {
  const next = safeReturnPath(request.nextUrl.searchParams.get("next"));
  const response = NextResponse.redirect(
    new URL(next, getPublicOrigin(request)),
  );
  const env = getPublicEnvironment();
  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const code = request.nextUrl.searchParams.get("code");
  const { error } = code
    ? await supabase.auth.exchangeCodeForSession(code)
    : {
        error: new Error("The confirmation link is missing its session code."),
      };

  if (!error) return response;

  const loginUrl = new URL("/login", getPublicOrigin(request));
  loginUrl.searchParams.set("error", "confirmation_failed");
  return NextResponse.redirect(loginUrl);
}

function safeReturnPath(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//"))
    return "/app/onboarding";

  const url = new URL(value, "https://brandforge.local");
  if (url.origin === "https://brandforge.local")
    return `${url.pathname}${url.search}${url.hash}`;
  return "/app/onboarding";
}

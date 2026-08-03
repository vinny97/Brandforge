import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getPublicEnvironment } from "@/lib/config/env";
import { getPublicOrigin } from "@/lib/http/public-origin";
import { safeAppReturnPath } from "@/lib/auth/return-path";
import {
  oauthCallbackFailure,
  type OAuthCallbackFailure,
} from "@/lib/auth/oauth";
import { resolvePostAuthDestinationForUser } from "@/lib/onboarding/destination";

export async function GET(request: NextRequest) {
  const origin = getPublicOrigin(request);
  const next = safeAppReturnPath(request.nextUrl.searchParams.get("next"));
  const callbackFailure = oauthCallbackFailure({
    code: request.nextUrl.searchParams.get("code"),
    providerError: request.nextUrl.searchParams.get("error"),
  });
  if (callbackFailure) return redirectToLogin(origin, callbackFailure, next);

  const response = NextResponse.redirect(new URL(next, origin));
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

  const { error } = await supabase.auth.exchangeCodeForSession(
    request.nextUrl.searchParams.get("code")!,
  );
  if (error) return redirectToLogin(origin, "oauth_failed", next);

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return redirectToLogin(origin, "oauth_failed", next);

  const destination = await resolvePostAuthDestinationForUser({
    userId: user.id,
    requestedPath: next,
  });
  response.headers.set("location", new URL(destination, origin).toString());
  return response;
}

function redirectToLogin(
  origin: string,
  failure: OAuthCallbackFailure,
  next: string,
) {
  const loginUrl = new URL("/login", origin);
  loginUrl.searchParams.set("error", failure);
  loginUrl.searchParams.set("next", next);
  return NextResponse.redirect(loginUrl);
}

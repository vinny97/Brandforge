import { NextRequest, NextResponse } from "next/server";
import { updateSupabaseSession } from "@/lib/supabase/proxy";

export function middleware(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/admin/testing")) {
    const redirectUrl = request.nextUrl.clone();
    redirectUrl.pathname = request.nextUrl.pathname.replace(
      "/admin/testing",
      "/app/testing",
    );
    return NextResponse.redirect(redirectUrl);
  }
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set(
    "x-brandforge-request-path",
    `${request.nextUrl.pathname}${request.nextUrl.search}`,
  );
  return updateSupabaseSession(
    new NextRequest(request, { headers: requestHeaders }),
  );
}

export const config = {
  matcher: ["/app/:path*", "/admin/testing/:path*", "/login", "/signup"],
};

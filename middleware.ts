import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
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
  return updateSupabaseSession(request);
}

export const config = {
  matcher: ["/app/:path*", "/admin/testing/:path*", "/login", "/signup"],
};

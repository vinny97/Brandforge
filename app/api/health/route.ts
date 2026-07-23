import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function GET() {
  try {
    const { error } = await createSupabaseAdminClient()
      .from("workspaces")
      .select("id", { head: true, count: "exact" })
      .limit(1);
    if (error) throw error;
    return NextResponse.json({
      status: "healthy",
      service: "brandforge-web",
      checkedAt: new Date().toISOString(),
    });
  } catch {
    return NextResponse.json(
      {
        status: "unhealthy",
        service: "brandforge-web",
        reason: "database_unavailable",
      },
      { status: 503 },
    );
  }
}

import { NextResponse } from "next/server";
import { getServerEnvironment } from "@/lib/config/env";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const runtime = "nodejs";

export async function GET() {
  try {
    const environment = getServerEnvironment();
    if (!environment.CRON_SECRET)
      throw new Error("CRON_SECRET is not configured.");
    const { error } = await createSupabaseAdminClient()
      .from("worker_heartbeats")
      .select("worker_id", { head: true, count: "exact" })
      .limit(1);
    if (error) throw error;
    return NextResponse.json({
      status: "ready",
      mockMode: environment.AI_MOCK_MODE === "true",
    });
  } catch {
    return NextResponse.json(
      { status: "not_ready", reason: "configuration_or_database" },
      { status: 503 },
    );
  }
}

import { NextResponse } from "next/server";
import { getServerEnvironment } from "@/lib/config/env";
import { runDailyOutreachBatch } from "@/lib/outreach/daily-runner";

export const maxDuration = 120;

async function run(request: Request) {
  const secret = getServerEnvironment().CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "Outreach daily cron is not configured." },
      { status: 503 },
    );
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  }

  const url = new URL(request.url);
  const limitParam = Number(url.searchParams.get("limit") ?? "10");
  const dailyLimit = Number.isFinite(limitParam) && limitParam > 0 ? limitParam : 10;
  const dryRun = url.searchParams.get("dryRun") === "true";

  const summary = await runDailyOutreachBatch({ dailyLimit, dryRun });
  return NextResponse.json(summary);
}

export const GET = run;
export const POST = run;

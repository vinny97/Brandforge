import { NextResponse } from "next/server";
import { getServerEnvironment } from "@/lib/config/env";
import { isInstagramHarvestEnabled } from "@/lib/config/features";
import { runDailyInstagramHarvest } from "@/lib/instagram/daily-harvest";

async function run(request: Request) {
  if (!isInstagramHarvestEnabled()) {
    return NextResponse.json({ enabled: false });
  }
  const secret = getServerEnvironment().CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "Instagram harvest cron is not configured." },
      { status: 503 },
    );
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  }
  const result = await runDailyInstagramHarvest();
  return NextResponse.json(result);
}

export const GET = run;
export const POST = run;

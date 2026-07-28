import { NextResponse } from "next/server";
import { isUnifiedCampaignsDomainEnabled } from "@/lib/config/features";
import { getServerEnvironment } from "@/lib/config/env";
import { scheduleActiveCampaigns } from "@/lib/campaigns/scheduler";

async function run(request: Request) {
  if (!isUnifiedCampaignsDomainEnabled())
    return NextResponse.json({ enabled: false }, { status: 404 });
  const secret = getServerEnvironment().CRON_SECRET;
  if (!secret)
    return NextResponse.json(
      { error: "Campaign scheduler is not configured." },
      { status: 503 },
    );
  if (request.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  const results = await scheduleActiveCampaigns();
  return NextResponse.json({
    campaigns: results.length,
    created: results.reduce((total, result) => total + result.created, 0),
    blocked: results.reduce((total, result) => total + result.blocked, 0),
    results,
  });
}

export const GET = run;
export const POST = run;

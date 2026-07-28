import { NextResponse } from "next/server";
import { isUnifiedCampaignsDomainEnabled } from "@/lib/config/features";
import { getServerEnvironment } from "@/lib/config/env";
import { materializeDueCampaignGeneration } from "@/lib/campaigns/generation";

async function run(request: Request) {
  if (!isUnifiedCampaignsDomainEnabled())
    return NextResponse.json({ enabled: false }, { status: 404 });
  const secret = getServerEnvironment().CRON_SECRET;
  if (!secret)
    return NextResponse.json(
      { error: "Campaign generation is not configured." },
      { status: 503 },
    );
  if (request.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  const results = await materializeDueCampaignGeneration();
  return NextResponse.json({
    processed: results.length,
    queued: results.filter((result) => result.status === "QUEUED").length,
    blocked: results.filter((result) => result.status === "BLOCKED").length,
    failed: results.filter((result) => result.status === "FAILED").length,
    results,
  });
}

export const GET = run;
export const POST = run;

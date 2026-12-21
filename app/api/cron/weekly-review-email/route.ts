import { NextResponse } from "next/server";
import { isUnifiedCampaignsDomainEnabled } from "@/lib/config/features";
import { getServerEnvironment } from "@/lib/config/env";
import { notifyWeeklyReviewOwners } from "@/lib/email/weekly-review";

async function run(request: Request) {
  if (!isUnifiedCampaignsDomainEnabled())
    return NextResponse.json({ enabled: false }, { status: 404 });
  const { CRON_SECRET: secret, APP_URL } = getServerEnvironment();
  if (!secret)
    return NextResponse.json(
      { error: "Campaign generation is not configured." },
      { status: 503 },
    );
  if (request.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  if (!APP_URL)
    return NextResponse.json({ error: "APP_URL is required" }, { status: 503 });
  const result = await notifyWeeklyReviewOwners(APP_URL);
  return NextResponse.json(result, { status: result.failed ? 503 : 200 });
}

export const POST = run;

import { NextResponse } from "next/server";

import { getServerEnvironment } from "@/lib/config/env";
import { isCreativeIntelligenceEnabled } from "@/lib/config/features";
import { queueDueCreativeSourceRefreshes } from "@/lib/creative-intelligence/service";

async function run(request: Request) {
  if (!isCreativeIntelligenceEnabled())
    return NextResponse.json({ skipped: "creative-intelligence-disabled" });
  const secret = getServerEnvironment().CRON_SECRET;
  if (!secret)
    return NextResponse.json(
      { error: "Creative Intelligence cron is not configured." },
      { status: 503 },
    );
  if (request.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  return NextResponse.json(await queueDueCreativeSourceRefreshes());
}

export const GET = run;
export const POST = run;

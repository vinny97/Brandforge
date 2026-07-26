import { NextResponse } from "next/server";
import { getServerEnvironment } from "@/lib/config/env";
import { isOpportunityEngineV1Enabled } from "@/lib/config/features";
import { OpportunityEngine } from "@/lib/opportunities/engine";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

async function run(request: Request) {
  if (!isOpportunityEngineV1Enabled())
    return NextResponse.json({ error: "Not found." }, { status: 404 });
  const secret = getServerEnvironment().CRON_SECRET;
  if (!secret)
    return NextResponse.json(
      { error: "Opportunity cron is not configured." },
      { status: 503 },
    );
  if (request.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  const results = await new OpportunityEngine(
    createSupabaseAdminClient(),
  ).refreshAll();
  return NextResponse.json({ results });
}

export const GET = run;
export const POST = run;

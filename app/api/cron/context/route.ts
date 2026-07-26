import { NextResponse } from "next/server";
import { getServerEnvironment } from "@/lib/config/env";
import { isContextHubEnabled } from "@/lib/config/features";
import { ContextService } from "@/lib/context-hub/context-service";
import { createContextProviders } from "@/lib/context-hub/providers";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

async function run(request: Request) {
  if (!isContextHubEnabled())
    return NextResponse.json(
      { error: "Context Hub is not enabled." },
      { status: 404 },
    );
  const secret = getServerEnvironment().CRON_SECRET;
  if (!secret)
    return NextResponse.json(
      { error: "Context Hub cron is not configured." },
      { status: 503 },
    );
  if (request.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });

  const database = createSupabaseAdminClient();
  const results = await new ContextService(
    database,
    createContextProviders(database),
  ).refresh();
  return NextResponse.json({ results });
}

export const GET = run;
export const POST = run;

import { NextResponse } from "next/server";
import { getServerEnvironment } from "@/lib/config/env";
import { isInboxEnabled } from "@/lib/config/features";
import { syncAllInbox } from "@/lib/inbox/sync";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

async function run(request: Request) {
  if (!isInboxEnabled())
    return NextResponse.json(
      { error: "Inbox is not enabled." },
      { status: 503 },
    );
  const secret = getServerEnvironment().CRON_SECRET;
  if (!secret)
    return NextResponse.json(
      { error: "Inbox cron is not configured." },
      { status: 503 },
    );
  if (request.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });

  const results = await syncAllInbox(createSupabaseAdminClient());
  return NextResponse.json({
    connections: results.length,
    newThreads: results.reduce((total, item) => total + item.newThreads, 0),
    messagesAdded: results.reduce(
      (total, item) => total + item.messagesAdded,
      0,
    ),
    errors: results.flatMap((item) => item.errors),
    results,
  });
}

export const GET = run;
export const POST = run;

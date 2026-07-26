import { NextResponse } from "next/server";
import { getServerEnvironment } from "@/lib/config/env";
import { planAutopilotContent } from "@/lib/content/autopilot-planner";

async function run(request: Request) {
  const secret = getServerEnvironment().CRON_SECRET;
  if (!secret)
    return NextResponse.json(
      { error: "Autopilot cron is not configured." },
      { status: 503 },
    );
  if (request.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });

  const results = await planAutopilotContent();
  return NextResponse.json({
    workspaces: results.length,
    created: results.reduce((total, item) => total + item.created, 0),
    results,
  });
}

export const GET = run;
export const POST = run;

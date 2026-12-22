import { NextResponse } from "next/server";

import { getServerEnvironment } from "@/lib/config/env";
import { generateDailyStudioTemplates } from "@/lib/studio/daily-template-generator";

/**
 * Google Cloud Scheduler endpoint that generates 5 fresh, deduplicated
 * Studio templates (Slideshows, Video + Text, Static Ads, AI Creators)
 * and publishes them to public.studio_templates.
 */
async function run(request: Request) {
  const secret = getServerEnvironment().CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: "Studio templates cron is not configured." },
      { status: 503 },
    );
  }
  if (request.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  }

  const url = new URL(request.url);
  const countParam = Number(url.searchParams.get("count") ?? "5");
  const count = Number.isFinite(countParam)
    ? Math.max(1, Math.min(10, Math.round(countParam)))
    : 5;
  const autoPublish = url.searchParams.get("autoPublish") !== "false";

  const result = await generateDailyStudioTemplates({
    count,
    autoPublish,
  });

  return NextResponse.json(result);
}

export const GET = run;
export const POST = run;

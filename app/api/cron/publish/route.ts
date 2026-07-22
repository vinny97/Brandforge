import { NextResponse } from "next/server";
import { getServerEnvironment } from "@/lib/config/env";
import { publishDueSocialPosts } from "@/lib/social/instagram-publisher";

async function run(request: Request) {
  const secret = getServerEnvironment().CRON_SECRET;
  if (!secret)
    return NextResponse.json(
      { error: "Publishing cron is not configured." },
      { status: 503 },
    );
  if (request.headers.get("authorization") !== `Bearer ${secret}`)
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  const results = await publishDueSocialPosts();
  return NextResponse.json({ processed: results.length, results });
}

export const GET = run;
export const POST = run;

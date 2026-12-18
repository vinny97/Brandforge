import { NextRequest, NextResponse } from "next/server";
import { getServerEnvironment } from "@/lib/config/env";
import { pollPendingAiMediaVideos } from "@/lib/ai-media/video-service";

function isAuthorized(request: NextRequest) {
  const secret = getServerEnvironment().CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  return header === `Bearer ${secret}`;
}

export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const results = await pollPendingAiMediaVideos(25);
  return NextResponse.json({ polled: results.length, results });
}

export async function GET(request: NextRequest) {
  return POST(request);
}

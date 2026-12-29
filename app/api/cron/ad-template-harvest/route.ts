import { NextResponse } from "next/server";
import { getServerEnvironment } from "@/lib/config/env";
import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestAdmin } from "@/lib/internal-testing/access";
import { runDailyAdTemplateHarvest } from "@/lib/templates/daily-ad-template-harvest";

export const maxDuration = 300;

async function authorize(request: Request): Promise<boolean> {
  const secret = getServerEnvironment().CRON_SECRET;
  if (secret && request.headers.get("authorization") === `Bearer ${secret}`) {
    return true;
  }
  try {
    const user = await requireUser();
    await requireInternalTestAdmin(user.id);
    return true;
  } catch {
    return false;
  }
}

async function handle(request: Request) {
  const ok = await authorize(request);
  if (!ok) {
    return NextResponse.json({ error: "Unauthorised." }, { status: 401 });
  }

  const url = new URL(request.url);
  const limitParam = Number(url.searchParams.get("limit") ?? "10");
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? limitParam : 10;
  const sourceParam = url.searchParams.get("source");
  const source =
    sourceParam === "references_only" || sourceParam === "meta_only"
      ? sourceParam
      : "both";
  const industry = url.searchParams.get("industry");
  const country = url.searchParams.get("country") || "GB";

  try {
    const result = await runDailyAdTemplateHarvest({
      limit,
      source,
      industry,
      country,
    });
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Daily ad template harvest failed.",
      },
      { status: 500 },
    );
  }
}

export const GET = handle;
export const POST = handle;

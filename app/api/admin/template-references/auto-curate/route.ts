import { NextResponse } from "next/server";
import { getServerEnvironment } from "@/lib/config/env";
import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestAdmin } from "@/lib/internal-testing/access";
import { autoCurateTemplateReferences } from "@/lib/templates/auto-curate-references";

export const maxDuration = 120;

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
  const limitParam = Number(url.searchParams.get("limit") ?? "40");
  const limit = Number.isFinite(limitParam) && limitParam > 0 ? limitParam : 40;
  const rescore = url.searchParams.get("rescore") === "true";

  try {
    const summary = await autoCurateTemplateReferences({ limit, rescore });
    return NextResponse.json(summary);
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to curate template references.",
      },
      { status: 500 },
    );
  }
}

export const GET = handle;
export const POST = handle;

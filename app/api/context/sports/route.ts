import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { isContextHubEnabled } from "@/lib/config/features";
import { SportsProvider } from "@/lib/context-hub/providers/sports-provider";
import { contextSports } from "@/lib/context-hub/types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  if (!isContextHubEnabled())
    return NextResponse.json(
      { error: "Context Hub is not enabled." },
      { status: 404 },
    );
  const user = await requireUser();
  if (!(await getCurrentWorkspace(user.id)))
    return NextResponse.json(
      { error: "Workspace not found." },
      { status: 404 },
    );
  const url = new URL(request.url);
  const query = url.searchParams.get("q")?.trim() ?? "";
  const sport = url.searchParams.get("sport")?.toUpperCase() ?? "";
  if (query.length < 2 || query.length > 120)
    return NextResponse.json(
      { error: "Enter at least two characters." },
      { status: 400 },
    );
  if (!contextSports.includes(sport as (typeof contextSports)[number]))
    return NextResponse.json({ error: "Invalid sport." }, { status: 400 });
  const results = await new SportsProvider(createSupabaseAdminClient()).search(
    query,
    sport as (typeof contextSports)[number],
  );
  return NextResponse.json({ results });
}

import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { isContextHubEnabled } from "@/lib/config/features";
import { searchLocations } from "@/lib/context-hub/location-search";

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
  const query = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (query.length < 2 || query.length > 120)
    return NextResponse.json(
      { error: "Enter at least two characters." },
      { status: 400 },
    );
  return NextResponse.json({ results: await searchLocations(query) });
}

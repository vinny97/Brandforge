import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { isContextHubEnabled } from "@/lib/config/features";
import { ContextService } from "@/lib/context-hub/context-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  if (!isContextHubEnabled())
    return NextResponse.json(
      { error: "Context Hub is not enabled." },
      { status: 404 },
    );
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership)
    return NextResponse.json(
      { error: "Workspace not found." },
      { status: 404 },
    );
  const database = createSupabaseAdminClient();
  const url = new URL(request.url);
  const requestedBrandId = url.searchParams.get("brandId");
  let brandQuery = database
    .from("brands")
    .select("id")
    .eq("workspace_id", membership.workspace_id);
  if (requestedBrandId) brandQuery = brandQuery.eq("id", requestedBrandId);
  const { data: brand, error } = await brandQuery
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!brand)
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });

  const fromValue = url.searchParams.get("from");
  const toValue = url.searchParams.get("to");
  const from = fromValue ? new Date(fromValue) : undefined;
  const to = toValue ? new Date(toValue) : undefined;
  if (
    (from && Number.isNaN(from.getTime())) ||
    (to && Number.isNaN(to.getTime()))
  )
    return NextResponse.json(
      { error: "Invalid context window." },
      { status: 400 },
    );
  const result = await new ContextService(database).getContext(brand.id, {
    from,
    to,
    limit: 100,
  });
  return NextResponse.json(result);
}

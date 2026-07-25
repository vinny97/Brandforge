import { NextRequest, NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function GET(request: NextRequest) {
  const user = await requireUser();
  const workspaceId = request.nextUrl.searchParams.get("workspaceId");
  const membership = workspaceId
    ? await requireWorkspaceAccess(user.id, workspaceId)
    : await getCurrentWorkspace(user.id);
  if (!membership)
    return NextResponse.json({ error: "No workspace found." }, { status: 404 });
  const page = Math.max(
    1,
    Number.parseInt(request.nextUrl.searchParams.get("page") ?? "1", 10) || 1,
  );
  const pageSize = 25;
  const from = (page - 1) * pageSize;
  const { data, error, count } = await createSupabaseAdminClient()
    .from("credit_transactions")
    .select("*", { count: "exact" })
    .eq("workspace_id", membership.workspace_id)
    .order("created_at", { ascending: false })
    .range(from, from + pageSize - 1);
  if (error) throw error;
  return NextResponse.json({
    data: data ?? [],
    page,
    pageSize,
    total: count ?? 0,
  });
}

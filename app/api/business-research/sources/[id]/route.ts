import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace, requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const schema = z.object({ status: z.enum(["CONFIRMED", "REJECTED"]) });

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  await requireWorkspaceAccess(user.id, membership.workspace_id, ["OWNER", "ADMIN"]);
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid source decision." }, { status: 400 });
  const { id } = await params;
  const database = createSupabaseAdminClient();
  const { data, error } = await database.from("business_source_records").update({
    status: parsed.data.status,
    confirmed_by_user_id: parsed.data.status === "CONFIRMED" ? user.id : null,
    confirmed_at: parsed.data.status === "CONFIRMED" ? new Date().toISOString() : null,
  }).eq("id", id).eq("workspace_id", membership.workspace_id).select("id,status").maybeSingle();
  if (error) throw error;
  if (!data) return NextResponse.json({ error: "Source not found." }, { status: 404 });
  return NextResponse.json(data);
}

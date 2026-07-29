import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace, requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { isFirecrawlAdminBenchmarkEnabled } from "@/lib/config/features";
import { getInternalTestWorkspaceForWorkspace } from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const schema = z.object({ outcome: z.enum(["PREFERRED", "USABLE", "NEEDS_WORK", "UNUSABLE"]), notes: z.string().max(2_000).optional() });

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!isFirecrawlAdminBenchmarkEnabled()) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership || !(await getInternalTestWorkspaceForWorkspace(membership.workspace_id))) return NextResponse.json({ error: "Internal testing workspace required." }, { status: 403 });
  await requireWorkspaceAccess(user.id, membership.workspace_id, ["OWNER", "ADMIN"]);
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid benchmark outcome." }, { status: 400 });
  const { id } = await params;
  const { data, error } = await createSupabaseAdminClient().from("business_research_runs").update({ internal_outcome: parsed.data.outcome, internal_notes: parsed.data.notes ?? null }).eq("id", id).eq("workspace_id", membership.workspace_id).select("id,internal_outcome").maybeSingle();
  if (error) throw error;
  if (!data) return NextResponse.json({ error: "Benchmark run not found." }, { status: 404 });
  return NextResponse.json(data);
}

import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace, requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { isFirecrawlAdminBenchmarkEnabled } from "@/lib/config/features";
import { getInternalTestWorkspaceForWorkspace } from "@/lib/internal-testing/access";
import { BusinessResearchService } from "@/lib/business-research/service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

const schema = z.object({
  url: z.string().min(4).max(2_048),
  provider: z.enum(["LEGACY_ANALYZER", "FIRECRAWL"]),
  forceVersion: z.string().max(80).optional(),
});

export async function POST(request: Request) {
  if (!isFirecrawlAdminBenchmarkEnabled()) return NextResponse.json({ error: "Not found." }, { status: 404 });
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) return NextResponse.json({ error: "Workspace not found." }, { status: 404 });
  await requireWorkspaceAccess(user.id, membership.workspace_id, ["OWNER", "ADMIN"]);
  if (!(await getInternalTestWorkspaceForWorkspace(membership.workspace_id))) return NextResponse.json({ error: "Internal testing workspace required." }, { status: 403 });
  const parsed = schema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid benchmark request." }, { status: 400 });
  const database = createSupabaseAdminClient();
  const { data: brand, error } = await database.from("brands").select("id").eq("workspace_id", membership.workspace_id).order("updated_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw error;
  if (!brand) return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  const run = await new BusinessResearchService(database).startFastScan({
    workspaceId: membership.workspace_id,
    brandId: brand.id,
    userId: user.id,
    requestedUrl: parsed.data.url,
    forceVersion: parsed.data.forceVersion ?? `benchmark-${parsed.data.provider.toLowerCase()}`,
    providerOverride: parsed.data.provider,
  });
  return NextResponse.json(run, { status: 202 });
}

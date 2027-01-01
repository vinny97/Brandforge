import { NextResponse } from "next/server";
import { createCreativeDNASchema } from "@/lib/creative-dna/schemas";
import { getSupabaseServer } from "@/lib/auth/supabase-server";
import { logger } from "@/lib/logger";

/**
 * POST /api/brand/create-dna — Save CreativeDNA profile for a workspace.
 * Also writes into brand_knowledge.creative_dna column so it's accessible
 * alongside business facts during content generation.
 */
export async function POST(req: Request) {
  const authHeader = req.headers.get("authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return NextResponse.json({ error: "Missing token" }, { status: 401 });
  }

  try {
    const supabase = await getSupabaseServer();
    if (supabase.error) throw new Error(supabase.error);

    const { data: { user } } = await supabase.client.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await req.json();
    const validated = createCreativeDNASchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { errors: validated.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const { workspaceId, selections } = validated.data;

    // Verify workspace belongs to this user
    const { data: workspace, error: wErr } = await supabase.client
      .from("workspaces")
      .select("id")
      .eq("id", workspaceId)
      .eq("owner_user_id", user.id)
      .single();

    if (wErr || !workspace) {
      logger.warn("CreativeDNA write rejected — workspace not found or unauthorized", {
        userId: user.id,
        workspaceId,
      });
      return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    }

    // Upsert creative_dna into brand_knowledge table
    const { error: dbErr } = await supabase.client
      .from("brand_knowledge")
      .upsert(
        {
          workspace_id: workspaceId,
          creative_dna: selections,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "workspace_id" },
      );

    if (dbErr) {
      logger.error("Failed to save CreativeDNA", { userId: user.id, workspaceId, err: dbErr.message });
      return NextResponse.json({ error: "Failed to save preferences" }, { status: 500 });
    }

    logger.info("CreativeDNA saved", { userId: user.id, workspaceId, attributes: Object.keys(selections).length });

    return NextResponse.json({ success: true, selections });
  } catch (err) {
    logger.error("CreativeDNA POST unexpected error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

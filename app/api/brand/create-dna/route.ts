import { NextResponse } from "next/server";
import { createCreativeDNASchema } from "@/lib/creative-dna/schemas";
import { getSupabaseServer } from "@/lib/auth/supabase-server";
import { logger } from "@/lib/logger";

/**
 * POST /api/brand/create-dna — Save CreativeDNA profile for a brand.
 * Stored in brands.creative_dna (JSONB) column so it feeds directly
 * into image/video generation prompts and autopilot strategy.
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
    const { data: _workspace, error: wErr } = await supabase.client
      .from("workspaces")
      .select("id")
      .eq("id", workspaceId)
      .eq("owner_user_id", user.id)
      .single();

    if (wErr || !_workspace) {
      logger.warn("CreativeDNA write rejected — workspace not found or unauthorized", {
        userId: user.id,
        workspaceId,
      });
      return NextResponse.json({ error: "Workspace not found" }, { status: 404 });
    }

    // Find the brand for this workspace (one brand per workspace)
    const { data: brand, error: bErr } = await supabase.client
      .from("brands")
      .select("id")
      .eq("workspace_id", workspaceId)
      .maybeSingle();

    if (bErr) {
      logger.error("Failed to lookup brand for workspace", { userId: user.id, workspaceId, err: bErr.message });
      return NextResponse.json({ error: "Could not find brand" }, { status: 500 });
    }

    if (!brand) {
      // Brand doesn't exist yet — this means onboarding hasn't created it.
      // Create the brand record first, then set creative_dna.
      const now = new Date().toISOString();
      const { data: newBrand, error: cErr } = await supabase.client
        .from("brands")
        .insert({
          workspace_id: workspaceId,
          name: "My Business",
          primary_colour: "#6F4E37",
          secondary_colour: "#F4EDE4",
          accent_colour: "#C45A2D",
          light_background_colour: "#FFFDF9",
          dark_background_colour: "#211A17",
          onboarding_status: "CREATIVE_DNA_SET",
          updated_at: now,
        })
        .select("id")
        .single();

      if (cErr || !newBrand) {
        logger.error("Failed to create brand during CreativeDNA onboarding", {
          userId: user.id,
          workspaceId,
          err: cErr?.message,
        });
        return NextResponse.json({ error: "Failed to initialise brand" }, { status: 500 });
      }

      // Store creative_dna on the newly created brand
      await supabase.client
        .from("brands")
        .update({ creative_dna: selections, updated_at: now })
        .eq("id", newBrand.id);
    } else {
      // Brand exists — just update the creative_dna column
      const { error: dbErr } = await supabase.client
        .from("brands")
        .update({ creative_dna: selections, updated_at: new Date().toISOString() })
        .eq("id", brand.id);

      if (dbErr) {
        logger.error("Failed to save CreativeDNA", { userId: user.id, brandId: brand.id, err: dbErr.message });
        return NextResponse.json({ error: "Failed to save preferences" }, { status: 500 });
      }
    }

    logger.info("CreativeDNA saved", { userId: user.id, workspaceId, brandId: brand.id, attributes: Object.keys(selections).length });

    return NextResponse.json({ success: true, selections });
  } catch (err) {
    logger.error("CreativeDNA POST unexpected error", err);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

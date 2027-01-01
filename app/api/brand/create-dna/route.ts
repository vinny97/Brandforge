import { NextResponse } from "next/server";
import { createCreativeDNASchema } from "@/lib/creative-dna/schemas";
import { getOptionalUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

/**
 * POST /api/brand/create-dna — Save CreativeDNA profile for a brand.
 * Stored in brands.creative_dna (JSONB) column so it feeds directly
 * into image/video generation prompts and autopilot strategy.
 */
export async function POST(req: Request) {
  // Cookie-based session (the onboarding page is a same-origin fetch), so the
  // browser's Supabase auth cookie authenticates the request.
  const user = await getOptionalUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const validated = createCreativeDNASchema.safeParse(body);
    if (!validated.success) {
      return NextResponse.json(
        { errors: validated.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const { workspaceId, selections } = validated.data;
    const database = createSupabaseAdminClient();

    // Verify this user may act on the workspace (membership + role, not a raw
    // owner column — workspaces ownership is tracked via workspace_members).
    try {
      await requireWorkspaceAccess(user.id, workspaceId, ["OWNER", "ADMIN"]);
    } catch {
      console.warn(
        "CreativeDNA write rejected — workspace not found or unauthorized",
        { userId: user.id, workspaceId },
      );
      return NextResponse.json(
        { error: "Workspace not found" },
        { status: 404 },
      );
    }

    // Find the brand for this workspace (one brand per workspace)
    const { data: brand, error: bErr } = await database
      .from("brands")
      .select("id")
      .eq("workspace_id", workspaceId)
      .maybeSingle();

    if (bErr) {
      console.error("Failed to lookup brand for workspace", {
        userId: user.id,
        workspaceId,
        err: bErr.message,
      });
      return NextResponse.json(
        { error: "Could not find brand" },
        { status: 500 },
      );
    }

    let brandId = brand?.id ?? null;

    if (!brand) {
      // Brand doesn't exist yet — this means onboarding hasn't created it.
      // Create the brand record first, then set creative_dna.
      const now = new Date().toISOString();
      const { data: newBrand, error: cErr } = await database
        .from("brands")
        .insert({
          workspace_id: workspaceId,
          name: "My Business",
          primary_colour: "#6F4E37",
          secondary_colour: "#F4EDE4",
          accent_colour: "#C45A2D",
          light_background_colour: "#FFFDF9",
          dark_background_colour: "#211A17",
          updated_at: now,
        })
        .select("id")
        .single();

      if (cErr || !newBrand) {
        console.error("Failed to create brand during CreativeDNA onboarding", {
          userId: user.id,
          workspaceId,
          err: cErr?.message,
        });
        return NextResponse.json(
          { error: "Failed to initialise brand" },
          { status: 500 },
        );
      }

      brandId = newBrand.id;

      // Store creative_dna on the newly created brand
      await database
        .from("brands")
        .update({ creative_dna: selections, updated_at: now })
        .eq("id", newBrand.id);
    } else {
      // Brand exists — just update the creative_dna column
      const { error: dbErr } = await database
        .from("brands")
        .update({
          creative_dna: selections,
          updated_at: new Date().toISOString(),
        })
        .eq("id", brand.id);

      if (dbErr) {
        console.error("Failed to save CreativeDNA", {
          userId: user.id,
          brandId: brand.id,
          err: dbErr.message,
        });
        return NextResponse.json(
          { error: "Failed to save preferences" },
          { status: 500 },
        );
      }
    }

    console.info("CreativeDNA saved", {
      userId: user.id,
      workspaceId,
      brandId,
      attributes: Object.keys(selections).length,
    });

    return NextResponse.json({ success: true, selections });
  } catch (err) {
    console.error("CreativeDNA POST unexpected error", err);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 },
    );
  }
}
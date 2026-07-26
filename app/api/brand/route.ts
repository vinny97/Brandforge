import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { BrandService } from "@/lib/brand-knowledge/brand-service";
import { isBrandKnowledgeV2Enabled } from "@/lib/config/features";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isOpportunityEngineV1Enabled } from "@/lib/config/features";
import { refreshOpportunityBrandSafely } from "@/lib/opportunities/engine";

async function currentBrand() {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) return null;
  const database = createSupabaseAdminClient();
  const { data: brand, error } = await database
    .from("brands")
    .select("*")
    .eq("workspace_id", membership.workspace_id)
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!brand) return null;
  return { user, membership, database, brand };
}

export async function GET() {
  const context = await currentBrand();
  if (!context)
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  if (!isBrandKnowledgeV2Enabled()) {
    return NextResponse.json({ brand: context.brand });
  }
  const knowledge = await new BrandService(context.database).getBrandKnowledge(
    context.brand.id,
  );
  return NextResponse.json({
    brand: context.brand,
    knowledge,
    goals: knowledge.goals,
    contextPreferences: knowledge.contextPreferences,
    primaryLocation: knowledge.primaryLocation,
    sportsInterests: knowledge.sportsInterests,
    seasonalProducts: knowledge.seasonalProducts,
    operatingHours: knowledge.operatingHours,
  });
}

export async function PATCH(request: Request) {
  if (!isBrandKnowledgeV2Enabled()) {
    return NextResponse.json(
      { error: "Brand Knowledge v2 is not enabled." },
      { status: 404 },
    );
  }
  const context = await currentBrand();
  if (!context)
    return NextResponse.json({ error: "Brand not found." }, { status: 404 });
  await requireWorkspaceAccess(
    context.user.id,
    context.membership.workspace_id,
    ["OWNER", "ADMIN"],
  );
  try {
    const service = new BrandService(context.database);
    const knowledge = await service.updateBrandKnowledge({
      brandId: context.brand.id,
      workspaceId: context.membership.workspace_id,
      userId: context.user.id,
      knowledge: await request.json(),
    });
    if (isOpportunityEngineV1Enabled())
      await refreshOpportunityBrandSafely(
        context.database,
        context.brand.id,
        "BRAND_KNOWLEDGE",
      );
    return NextResponse.json({ brand: context.brand, knowledge });
  } catch (error) {
    if (error instanceof ZodError) {
      return NextResponse.json(
        { error: "Invalid brand knowledge.", issues: error.issues },
        { status: 400 },
      );
    }
    throw error;
  }
}

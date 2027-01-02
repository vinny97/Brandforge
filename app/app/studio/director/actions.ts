"use server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  ATTRIBUTES,
  VOICES,
  emptyDNA,
  type CreativeDNAState,
} from "@/lib/creative-dna/schemas";
import { createQuickCreateProposal } from "@/lib/quick-create/planning-service";
import { revalidatePath } from "next/cache";

async function editor() {
  const user = await requireUser();
  const w = await getCurrentWorkspace(user.id);
  if (!w) throw Error("Workspace missing");
  await requireWorkspaceAccess(user.id, w.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  return { workspaceId: w.workspace_id, userId: user.id };
}
export async function saveDirection(id: string, values: CreativeDNAState) {
  const { workspaceId } = await editor();
  const dna = { ...emptyDNA };
  for (const { key } of ATTRIBUTES) {
    const value = values[key];
    if (value !== null && !VOICES[key].some((o) => o.id === value))
      throw Error("Invalid preference");
    dna[key] = value;
  }
  const { error } = await createSupabaseAdminClient()
    .from("brands")
    .update({ creative_dna: dna })
    .eq("workspace_id", workspaceId)
    .eq("id", z.string().uuid().parse(id))
    .select("id")
    .single();
  if (error) throw error;
  revalidatePath("/app/studio/director");
}
export async function direct(id: string, brief: string) {
  const auth = await editor();
  const plan = await createQuickCreateProposal({
    ...auth,
    brandId: z.string().uuid().parse(id),
    prompt: z.string().trim().min(3).max(500).parse(brief),
    format: "IMAGE",
    platform: "INSTAGRAM",
    source: "STUDIO",
    selectedAssetIds: [],
    context: {},
  });
  return {
    headline: plan.headlineDirection,
    caption: plan.caption,
    cta: plan.callToAction,
    idea: plan.creativeAngle,
  };
}

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireInternalAdmin } from "@/lib/brandforge/page-context";

export async function reviewCreativePattern(patternId: string, status: "APPROVED" | "REJECTED") {
  const id = z.string().uuid().parse(patternId);
  const { database } = await requireInternalAdmin();
  const { error } = await database.from("creative_patterns").update({ status }).eq("id", id).eq("status", "PROPOSED");
  if (error) throw error;
  revalidatePath("/internal/creative-intelligence");
  revalidatePath("/app/inspiration");
}

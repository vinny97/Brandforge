"use server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import {
  getCurrentWorkspace,
  requireWorkspaceAccess,
} from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { collect } from "@/lib/marketing-workflows/sources";

async function access(brand: string) {
  const user = await requireUser();
  const w = await getCurrentWorkspace(user.id);
  if (!w) throw Error("Workspace unavailable");
  await requireWorkspaceAccess(user.id, w.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const db = createSupabaseAdminClient();
  const { data } = await db
    .from("brands")
    .select("id")
    .eq("id", z.string().uuid().parse(brand))
    .eq("workspace_id", w.workspace_id)
    .maybeSingle();
  if (!data) throw Error("Brand unavailable");
  return { db, workspace: w.workspace_id };
}
export async function research(brand: string, topic: string) {
  await access(brand);
  return collect(brand, z.string().trim().max(80).parse(topic));
}

export async function brandReferences(
  brand: string,
  text: string,
  mode: "save" | "search",
) {
  const { db, workspace } = await access(brand);
  const note = z.string().trim().min(3).max(500).parse(text);
  z.enum(["save", "search"]).parse(mode);
  const key = process.env.BRAND_REFERENCE_EMBEDDING_KEY;
  if (!key || !process.env.BRAND_REFERENCE_IDS?.split(",").includes(brand))
    throw Error("Search disabled");
  const response = await fetch("https://api.openai.com/v1/embeddings", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + key,
    },
    body: JSON.stringify({
      model: "text-embedding-3-small",
      dimensions: 1536,
      input: note,
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw Error("Embedding unavailable");
  const embedding = z
    .array(z.number())
    .length(1536)
    .parse((await response.json()).data[0].embedding);
  if (mode === "save") {
    const { error } = await db
      .from("brand_references")
      .upsert(
        { workspace_id: workspace, brand_id: brand, note, embedding },
        { onConflict: "workspace_id,brand_id,note", ignoreDuplicates: true },
      );
    if (error) throw Error("Save failed");
    return [note];
  }
  const { data, error } = await db.rpc("related_brand_references", {
    w: workspace,
    b: brand,
    q: embedding,
  });
  if (error) throw Error("Search failed");
  return (data as { note: string }[]).map((x) => x.note);
}

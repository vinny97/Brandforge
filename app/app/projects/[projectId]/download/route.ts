import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";

export async function GET(
  _: Request,
  context: { params: Promise<{ projectId: string }> },
) {
  const user = await requireUser();
  const { projectId } = await context.params;
  const admin = createSupabaseAdminClient();
  const { data: project, error } = await admin
    .from("creative_projects")
    .select("workspace_id, title")
    .eq("id", projectId)
    .single();
  if (error)
    return NextResponse.json({ error: "Creative not found." }, { status: 404 });
  await requireWorkspaceAccess(user.id, project.workspace_id);
  const { data: version } = await admin
    .from("creative_versions")
    .select("final_asset_id")
    .eq("project_id", projectId)
    .order("version_number", { ascending: false })
    .limit(1)
    .single();
  if (!version?.final_asset_id)
    return NextResponse.json(
      { error: "Creative is not ready." },
      { status: 409 },
    );
  const { data: asset } = await admin
    .from("assets")
    .select("storage_path")
    .eq("id", version.final_asset_id)
    .single();
  if (!asset?.storage_path)
    return NextResponse.json(
      { error: "Creative asset not found." },
      { status: 404 },
    );
  const signedUrl = await new SupabaseAssetStorage().createSignedUrl({
    path: asset.storage_path,
    expiresIn: 60,
  });
  return NextResponse.redirect(signedUrl, 302);
}

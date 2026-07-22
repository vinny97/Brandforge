import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { relationOne } from "@/lib/supabase/relations";
import type { SocialPostStatus } from "@/lib/content/scheduling";

export type WorkspacePost = {
  id: string;
  workspace_id: string;
  project_id: string;
  version_id: string;
  status: SocialPostStatus;
  caption: string;
  hashtags: string[];
  scheduled_for: string | null;
  published_at: string | null;
  approved_at: string | null;
  external_permalink: string | null;
  failure_reason: string | null;
  is_autopilot: boolean;
  created_at: string;
  updated_at: string;
  title: string;
  outputFormat: string;
  brandName: string;
  headline: string;
  imageUrl: string | null;
};

export async function listWorkspacePosts(workspaceId: string, limit = 250) {
  const { data, error } = await createSupabaseAdminClient()
    .from("social_posts")
    .select(
      "id,workspace_id,project_id,version_id,status,caption,hashtags,scheduled_for,published_at,approved_at,external_permalink,failure_reason,is_autopilot,created_at,updated_at,creative_projects(title,output_format,brands(name)),creative_versions(headline,assets!creative_versions_final_asset_id_fkey(storage_path))",
    )
    .eq("workspace_id", workspaceId)
    .order("updated_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  const storage = new SupabaseAssetStorage();
  return Promise.all(
    (data ?? []).map(async (post) => {
      const project = relationOne(post.creative_projects);
      const version = relationOne(post.creative_versions);
      const brand = relationOne(project?.brands);
      const asset = relationOne(version?.assets);
      return {
        ...post,
        status: post.status as SocialPostStatus,
        title: project?.title ?? "Untitled post",
        outputFormat: project?.output_format ?? "INSTAGRAM_SQUARE",
        brandName: brand?.name ?? "Brand",
        headline: version?.headline ?? project?.title ?? "Post",
        imageUrl: asset?.storage_path
          ? await storage.createSignedUrl({
              path: asset.storage_path,
              expiresIn: 3600,
            })
          : null,
      } as WorkspacePost;
    }),
  );
}

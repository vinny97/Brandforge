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
  campaign_id: string | null;
  campaign_channel_id: string | null;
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
  brandId: string | null;
  brandName: string;
  headline: string;
  imageUrl: string | null;
  mediaType: "IMAGE" | "VIDEO";
  provider: string;
  campaignName: string | null;
  campaignStatus: string | null;
  projectStatus: string;
  generationStatus: string | null;
  generationError: string | null;
};

export async function listWorkspacePosts(
  workspaceId: string,
  limit = 250,
  ids?: string[],
) {
  if (ids && !ids.length) return [];
  let query = createSupabaseAdminClient()
    .from("social_posts")
    .select(
      "id,workspace_id,project_id,version_id,campaign_id,campaign_channel_id,status,caption,hashtags,scheduled_for,published_at,approved_at,external_permalink,failure_reason,is_autopilot,created_at,updated_at,social_connections(provider),campaigns(id,name,status),campaign_channels!social_posts_campaign_channel_id_fkey(provider),creative_projects(title,output_format,status,brands(id,name)),creative_versions(headline,assets!creative_versions_final_asset_id_fkey(storage_path,mime_type))",
    )
    .eq("workspace_id", workspaceId)
    .order("updated_at", { ascending: false })
    .limit(limit);
  if (ids) query = query.in("id", ids);
  const { data, error } = await query;
  if (error) throw error;
  const projectIds = [...new Set((data ?? []).map((post) => post.project_id))];
  const { data: jobs, error: jobsError } = projectIds.length
    ? await createSupabaseAdminClient()
        .from("generation_jobs")
        .select("project_id,status,user_error_message,updated_at")
        .in("project_id", projectIds)
        .order("updated_at", { ascending: false })
    : { data: [], error: null };
  if (jobsError) throw jobsError;
  const latestJobByProject = new Map<
    string,
    { status: string; user_error_message: string | null }
  >();
  for (const job of jobs ?? []) {
    if (job.project_id && !latestJobByProject.has(job.project_id))
      latestJobByProject.set(job.project_id, job);
  }
  const storage = new SupabaseAssetStorage();
  return Promise.all(
    (data ?? []).map(async (post) => {
      const project = relationOne(post.creative_projects);
      const version = relationOne(post.creative_versions);
      const brand = relationOne(project?.brands);
      const asset = relationOne(version?.assets);
      const connection = relationOne(post.social_connections);
      const campaign = relationOne(post.campaigns);
      const campaignChannel = relationOne(post.campaign_channels);
      const job = latestJobByProject.get(post.project_id);
      return {
        ...post,
        status: post.status as SocialPostStatus,
        title: project?.title ?? "Untitled post",
        outputFormat: project?.output_format ?? "INSTAGRAM_SQUARE",
        provider:
          campaignChannel?.provider ?? connection?.provider ?? "INSTAGRAM",
        campaignName: campaign?.name ?? null,
        campaignStatus: campaign?.status ?? null,
        brandId: brand?.id ?? null,
        brandName: brand?.name ?? "Brand",
        headline: version?.headline ?? project?.title ?? "Post",
        projectStatus: project?.status ?? "QUEUED",
        generationStatus: job?.status ?? null,
        generationError: job?.user_error_message ?? null,
        imageUrl: asset?.storage_path
          ? await storage.createSignedUrl({
              path: asset.storage_path,
              expiresIn: 3600,
            })
          : null,
        mediaType: asset?.mime_type?.startsWith("video/") ? "VIDEO" : "IMAGE",
      } as WorkspacePost;
    }),
  );
}

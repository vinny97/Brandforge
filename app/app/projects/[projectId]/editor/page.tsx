import { CreativeEditorShell } from "@/components/creative-editor/creative-editor-shell";
import { EditorFallback } from "@/components/creative-editor/editor-fallback";
import { requireUser } from "@/lib/auth/require-user";
import { loadCreativeEditor } from "@/lib/creative-editor/editor-loader";
import {
  creativeEditorLaunchContextSchema,
  safeCreativeEditorReturnPath,
} from "@/lib/creative-editor/launch-context";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

export default async function CreativeEditorPage({
  params,
  searchParams,
}: {
  params: Promise<{ projectId: string }>;
  searchParams: Promise<{
    version?: string;
    source?: string;
    returnTo?: string;
    postId?: string;
    campaignItemId?: string;
  }>;
}) {
  const user = await requireUser();
  const { projectId } = await params;
  const { version, source, returnTo, postId, campaignItemId } =
    await searchParams;
  const fallbackPath = `/app/projects/${projectId}`;
  const launch = creativeEditorLaunchContextSchema.safeParse({
    source: source ?? "PROJECT",
    projectId,
    creativeVersionId: version,
    postId,
    campaignItemId,
    returnPath: safeCreativeEditorReturnPath(returnTo, fallbackPath),
  });
  if (!launch.success)
    return (
      <EditorFallback
        eligibility={{
          eligible: false,
          mode: "UNSUPPORTED",
          reasonCode: "EDITOR_NOT_AUTHORIZED",
          capabilities: {
            moveLayers: false,
            editText: false,
            replaceImages: false,
            cropImages: false,
            aiChat: false,
            localizedImageEdit: false,
          },
        }}
        fallbackPath={fallbackPath}
      />
    );
  const result = await loadCreativeEditor({
    userId: user.id,
    projectId,
    creativeVersionId: version,
  });
  if (!result.available)
    return (
      <EditorFallback
        eligibility={result.eligibility}
        fallbackPath={result.fallbackPath}
      />
    );
  if (launch.data.postId || launch.data.campaignItemId) {
    const database = createSupabaseAdminClient();
    const lookup = launch.data.postId
      ? database
          .from("social_posts")
          .select("id")
          .eq("id", launch.data.postId)
          .eq("project_id", projectId)
          .eq("workspace_id", result.payload.workspaceId)
          .maybeSingle()
      : database
          .from("campaign_items")
          .select("id,campaigns!inner(workspace_id)")
          .eq("id", launch.data.campaignItemId!)
          .eq("project_id", projectId)
          .eq("campaigns.workspace_id", result.payload.workspaceId)
          .maybeSingle();
    const checked = await lookup;
    if (checked.error || !checked.data)
      return (
        <EditorFallback
          eligibility={{
            ...result.eligibility,
            eligible: false,
            reasonCode: "EDITOR_NOT_AUTHORIZED",
          }}
          fallbackPath={fallbackPath}
        />
      );
  }
  return (
    <CreativeEditorShell
      payload={result.payload}
      eligibility={result.eligibility}
      launchContext={launch.data}
    />
  );
}

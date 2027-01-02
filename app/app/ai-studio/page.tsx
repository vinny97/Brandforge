import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { AiMediaStudio } from "@/components/ai-media/ai-media-studio";

export default async function AiStudioPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  const ugc = (await searchParams).tab === "ugc";
  const user = await requireUser();
  const workspace = await getCurrentWorkspace(user.id);
  if (!workspace) return <AiMediaStudio />;
  const db = createSupabaseAdminClient();
  const { data } = await db
    .from("brands")
    .select("id,name")
    .eq("workspace_id", workspace.workspace_id)
    .order("updated_at", { ascending: false });
  const { data: images } = await db
    .from("assets")
    .select("id,brand_id,storage_path")
    .eq("workspace_id", workspace.workspace_id)
    .like("mime_type", "image/%")
    .order("created_at", { ascending: false })
    .limit(16);
  const storage = new SupabaseAssetStorage();
  const refs = await Promise.all(
    (images ?? []).map(async (a) => ({
      id: a.id,
      brand: a.brand_id,
      url: await storage
        .createSignedUrl({ path: a.storage_path })
        .catch(() => ""),
    })),
  );
  return (
    <AiMediaStudio
      key={workspace.workspace_id}
      startUgc={ugc}
      studio={{
        workspace: workspace.workspace_id,
        brands: data ?? [],
        refs: refs.filter((r) => r.url),
      }}
    />
  );
}

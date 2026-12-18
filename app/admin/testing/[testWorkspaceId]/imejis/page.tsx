import Link from "next/link";

import {
  ImejisTestPlayground,
  type ImejisWorkspaceAsset,
} from "@/components/internal-testing/imejis-test-playground";
import { requireUser } from "@/lib/auth/require-user";
import { getServerEnvironment } from "@/lib/config/env";
import { isImejisRendererEnabled } from "@/lib/config/features";
import { requireInternalTestWorkspaceAccess } from "@/lib/internal-testing/access";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export default async function ImejisTestingPage({
  params,
}: {
  params: Promise<{ testWorkspaceId: string }>;
}) {
  const { testWorkspaceId } = await params;
  const user = await requireUser();
  const testWorkspace = await requireInternalTestWorkspaceAccess(
    user.id,
    testWorkspaceId,
  );
  const database = createSupabaseAdminClient();
  const [brandResult, assetsResult] = await Promise.all([
    database
      .from("brands")
      .select("id,name,primary_colour,accent_colour")
      .eq("id", testWorkspace.brand_id)
      .single(),
    database
      .from("assets")
      .select("id,label,storage_path,width,height,source")
      .eq("workspace_id", testWorkspace.workspace_id)
      .eq("brand_id", testWorkspace.brand_id)
      .eq("approval_status", "APPROVED")
      .eq("eligibility_status", "READY_TO_USE")
      .eq("do_not_use", false)
      .in("source", ["UPLOAD", "WEBSITE_IMPORT", "AI_GENERATED"])
      .order("created_at", { ascending: false })
      .limit(12),
  ]);
  if (brandResult.error) throw brandResult.error;
  const brand = brandResult.data;

  const storage = new SupabaseAssetStorage();
  const assets: ImejisWorkspaceAsset[] = await Promise.all(
    (assetsResult.data ?? []).map(async (asset) => ({
      id: asset.id,
      label: asset.label || asset.source.replaceAll("_", " ").toLowerCase(),
      signedUrl: await storage.createSignedUrl({
        path: asset.storage_path,
        expiresIn: 900,
      }),
      width: asset.width ?? 1080,
      height: asset.height ?? 1080,
    })),
  );

  const env = getServerEnvironment();
  const apiKeyConfigured = Boolean(env.IMEJIS_API_KEY?.trim());
  const rendererFlagEnabled = isImejisRendererEnabled();

  return (
    <div className="pb-10">
      <Link
        href={`/app/testing/${testWorkspaceId}`}
        className="text-sm font-semibold text-[#6a655c]"
      >
        ← {brand.name} test workspace
      </Link>
      <div className="mt-6">
        <p className="text-xs font-bold uppercase tracking-[.16em] text-[#75479a]">
          External template renderer
        </p>
        <h1 className="mt-2 text-4xl font-semibold tracking-[-.05em]">
          Imejis Renderer Playground
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#67625a]">
          Test live renders against <code>render.imejis.io/v1</code> using your{" "}
          <code>IMEJIS_API_KEY</code> environment variable, inspect latency and
          usage, and optionally save the output as a real post in this
          workspace.
        </p>
      </div>

      <ImejisTestPlayground
        testWorkspaceId={testWorkspaceId}
        apiKeyConfigured={apiKeyConfigured}
        rendererFlagEnabled={rendererFlagEnabled}
        brandName={brand.name}
        primaryColour={brand.primary_colour}
        accentColour={brand.accent_colour}
        assets={assets}
      />
    </div>
  );
}

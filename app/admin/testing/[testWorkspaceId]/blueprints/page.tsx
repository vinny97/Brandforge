import Link from "next/link";

import {
  BlueprintConverterPlayground,
  type BlueprintReferenceItem,
  type BlueprintWorkspaceAsset,
} from "@/components/internal-testing/blueprint-converter-playground";
import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestWorkspaceAccess } from "@/lib/internal-testing/access";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export default async function BlueprintConverterTestingPage({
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

  const [brandResult, refsResult, refsCountResult, assetsResult] =
    await Promise.all([
      database
        .from("brands")
        .select("id,name")
        .eq("id", testWorkspace.brand_id)
        .single(),
      database
        .from("template_references")
        .select(
          "id,source_label,storage_path,thumbnail_path,status,reference_family",
        )
        .order("updated_at", { ascending: false })
        .limit(48),
      database
        .from("template_references")
        .select("id", { count: "exact", head: true }),
      database
        .from("assets")
        .select("id,label,storage_path,source")
        .eq("workspace_id", testWorkspace.workspace_id)
        .eq("brand_id", testWorkspace.brand_id)
        .eq("do_not_use", false)
        .in("source", ["UPLOAD", "WEBSITE_IMPORT", "AI_GENERATED"])
        .order("created_at", { ascending: false })
        .limit(12),
    ]);

  if (brandResult.error) throw brandResult.error;
  const brand = brandResult.data;

  const refRows = refsResult.data ?? [];
  const references: BlueprintReferenceItem[] = await Promise.all(
    refRows.map(async (row) => {
      const thumbPath = row.thumbnail_path || row.storage_path;
      const [thumbSigned, sourceSigned] = await Promise.all([
        database.storage
          .from("template-references")
          .createSignedUrl(thumbPath, 1_800),
        database.storage
          .from("template-references")
          .createSignedUrl(row.storage_path, 1_800),
      ]);
      return {
        id: row.id,
        sourceLabel: row.source_label,
        status: row.status,
        referenceFamily: row.reference_family,
        thumbnailUrl: thumbSigned.data?.signedUrl ?? "",
        sourceUrl: sourceSigned.data?.signedUrl ?? "",
      };
    }),
  );

  const storage = new SupabaseAssetStorage();
  const assets: BlueprintWorkspaceAsset[] = await Promise.all(
    (assetsResult.data ?? []).map(async (asset) => ({
      id: asset.id,
      label: asset.label || asset.source.replaceAll("_", " ").toLowerCase(),
      signedUrl: await storage.createSignedUrl({
        path: asset.storage_path,
        expiresIn: 1_800,
      }),
    })),
  );

  return (
    <div className="pb-10">
      <Link
        href={`/app/testing/${testWorkspaceId}`}
        className="text-sm font-medium text-[#71717A] hover:text-[#18181B]"
      >
        ← {brand.name} test workspace
      </Link>
      <div className="mt-5">
        <p className="text-xs font-medium text-[#EA5837]">
          Vision-to-JSON Blueprint Converter
        </p>
        <h1 className="mt-1.5 text-3xl font-semibold tracking-[-0.03em] text-[#18181B]">
          Convert Reference Ads to Editable JSON
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#52525B]">
          Select any ad from your 901 Supabase references, extract its exact
          layer geometry with Gemini Vision into{" "}
          <code>stored_layered</code> JSON, preview the live render side-by-side,
          and open it directly in BrandForge&apos;s drag-and-drop editor.
        </p>
      </div>

      <BlueprintConverterPlayground
        testWorkspaceId={testWorkspaceId}
        brandName={brand.name}
        references={references.filter((r) => r.thumbnailUrl && r.sourceUrl)}
        totalReferenceCount={refsCountResult.count ?? references.length}
        assets={assets}
      />
    </div>
  );
}

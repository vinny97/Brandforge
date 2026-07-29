import Link from "next/link";
import { ExternalLink, ImageIcon } from "lucide-react";

import { updateBrandAssetPreferences } from "@/app/actions/asset-management";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestWorkspaceAccess } from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

function state(asset: {
  approval_status: string;
  eligibility_status: string;
  do_not_use: boolean;
  is_preferred: boolean;
}) {
  if (asset.do_not_use) return "Do not use";
  if (asset.approval_status !== "APPROVED") return asset.approval_status;
  if (asset.eligibility_status !== "READY_TO_USE")
    return asset.eligibility_status;
  return asset.is_preferred ? "Preferred" : "Ready to use";
}

export default async function TestAssetsPage({
  params,
}: {
  params: Promise<{ testWorkspaceId: string }>;
}) {
  const { testWorkspaceId } = await params;
  const user = await requireUser();
  const testWorkspace = await requireInternalTestWorkspaceAccess(
    user.id,
    testWorkspaceId,
    { write: true },
  );
  const database = createSupabaseAdminClient();
  const [{ data: brand }, { data: assets }] = await Promise.all([
    database
      .from("brands")
      .select("id,name")
      .eq("id", testWorkspace.brand_id)
      .single(),
    database
      .from("assets")
      .select(
        "id,type,source,mime_type,width,height,approval_status,eligibility_status,is_preferred,do_not_use,subject_tags,metadata,created_at",
      )
      .eq("workspace_id", testWorkspace.workspace_id)
      .eq("brand_id", testWorkspace.brand_id)
      .order("created_at", { ascending: false }),
  ]);
  return (
    <div className="pb-10">
      <Link
        href={`/app/testing/${testWorkspaceId}`}
        className="text-sm font-semibold text-[#6a655c]"
      >
        ← {brand?.name ?? "Test workspace"}
      </Link>
      <div className="mt-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#c35435]">
            Real asset policy
          </p>
          <h1 className="mt-2 text-4xl font-semibold tracking-[-.05em]">
            Assets available to test
          </h1>
          <p className="mt-3 text-[#67625a]">
            Eligibility, ranking, preferred state and hard exclusions are shared
            with customer generation.
          </p>
        </div>
        <Link
          href={`/app/brand/assets?brandId=${testWorkspace.brand_id}`}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#9a503b]"
        >
          Upload through existing asset flow <ExternalLink size={15} />
        </Link>
      </div>
      <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {assets?.map((asset) => (
          <Card key={asset.id} className="p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <span className="rounded-full bg-[#f2eee7] px-2 py-1 text-xs font-semibold">
                  {state(asset)}
                </span>
                <p className="mt-3 font-semibold">
                  {asset.subject_tags?.[0] ?? asset.type}
                </p>
                <p className="mt-1 text-xs text-[#756f67]">
                  {asset.source} · {asset.mime_type}
                </p>
              </div>
              <ImageIcon size={20} className="text-[#9a503b]" />
            </div>
            <p className="mt-4 text-sm text-[#67625a]">
              {asset.width ?? "?"} × {asset.height ?? "?"} ·{" "}
              {asset.eligibility_status}
            </p>
            <form
              action={updateBrandAssetPreferences}
              className="mt-5 flex flex-wrap gap-2"
            >
              <input type="hidden" name="assetId" value={asset.id} />
              <input
                type="hidden"
                name="brandId"
                value={testWorkspace.brand_id}
              />
              <input
                type="hidden"
                name="approvalStatus"
                value={
                  asset.approval_status === "PENDING"
                    ? "APPROVED"
                    : asset.approval_status
                }
              />
              <Button
                size="sm"
                variant="outline"
                name="isPreferred"
                value={asset.is_preferred ? "false" : "true"}
              >
                {asset.is_preferred ? "Remove preferred" : "Prefer"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                name="doNotUse"
                value={asset.do_not_use ? "false" : "true"}
              >
                {asset.do_not_use ? "Restore" : "Do not use"}
              </Button>
            </form>
          </Card>
        ))}{" "}
      </div>
      {!assets?.length && (
        <Card className="mt-7 p-8 text-center text-sm text-[#6b665e]">
          No assets yet. Run the existing website analysis or upload
          customer-style media before testing.
        </Card>
      )}
    </div>
  );
}

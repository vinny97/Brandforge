import { ImagePlus } from "lucide-react";

import { updateBrandAssetPreferences, uploadBrandAsset } from "@/app/actions/asset-management";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";

function labelForAsset(asset: { approval_status: string; eligibility_status: string; is_preferred: boolean; do_not_use: boolean }) {
  if (asset.do_not_use) return "Do not use";
  if (asset.approval_status !== "APPROVED") return "Needs review";
  if (asset.eligibility_status !== "READY_TO_USE") return "Needs review";
  return asset.is_preferred ? "Preferred" : "Ready to use";
}

export default async function BrandAssetsPage() {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) return null;
  const database = createSupabaseAdminClient();
  const { data: brands } = await database.from("brands").select("id,name").eq("workspace_id", membership.workspace_id).order("updated_at", { ascending: false }).limit(1);
  const brand = brands?.[0];
  if (!brand) return null;
  const { data: assets } = await database
    .from("assets")
    .select("id,type,source,mime_type,width,height,approval_status,eligibility_status,is_preferred,do_not_use,subject_tags,created_at,metadata")
    .eq("workspace_id", membership.workspace_id)
    .eq("brand_id", brand.id)
    .order("created_at", { ascending: false });
  return (
    <div className="mx-auto max-w-6xl">
      <p className="eyebrow mb-3">Brand media</p>
      <h1 className="text-4xl font-semibold tracking-[-.05em]">What BrandForge can use</h1>
      <p className="mt-2 max-w-2xl text-[#6c6962]">Real business media is selected first. Preferred raises priority; Do not use is a hard exclusion.</p>
      <Card className="mt-7 p-5 sm:p-6">
        <form action={uploadBrandAsset} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <input type="hidden" name="brandId" value={brand.id} />
          <FormField label="Upload customer media" htmlFor="file">
            <input id="file" name="file" type="file" accept="image/png,image/jpeg,image/webp" className="block max-w-full text-sm" />
          </FormField>
          <Button type="submit"><ImagePlus size={16} /> Upload</Button>
        </form>
      </Card>
      <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {(assets ?? []).map((asset) => (
          <Card key={asset.id} className="p-5">
            <div className="flex items-start justify-between gap-3"><div><p className="font-semibold">{labelForAsset(asset)}</p><p className="mt-1 text-xs text-[#77736b]">{asset.source === "UPLOAD" ? "Customer upload" : asset.source === "WEBSITE_IMPORT" ? "Website asset" : asset.source === "AI_GENERATED" ? "AI supporting visual" : "Brand asset"}</p></div><span className="rounded-full bg-[#f4f2ed] px-2 py-1 text-xs">{asset.width} × {asset.height}</span></div>
            <p className="mt-4 text-sm text-[#5f5c55]">{asset.mime_type} · {asset.type}</p>
            <form action={updateBrandAssetPreferences} className="mt-5 flex flex-wrap gap-2">
              <input type="hidden" name="assetId" value={asset.id} /><input type="hidden" name="brandId" value={brand.id} /><input type="hidden" name="approvalStatus" value={asset.approval_status} />
              <Button size="sm" variant="outline" name="isPreferred" value={asset.is_preferred ? "false" : "true"}>{asset.is_preferred ? "Remove preferred" : "Prefer"}</Button>
              <Button size="sm" variant="outline" name="doNotUse" value={asset.do_not_use ? "false" : "true"}>{asset.do_not_use ? "Allow use" : "Do not use"}</Button>
            </form>
          </Card>
        ))}
      </div>
    </div>
  );
}

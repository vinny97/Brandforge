import Link from "next/link";
import { ArrowRight } from "lucide-react";

import { BrandImageLibrary } from "@/components/brand/brand-image-library";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { getBrandLibraryData } from "@/lib/brand-library/data";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export default async function BrandAssetsPage({
  searchParams,
}: {
  searchParams: Promise<{ brandId?: string }>;
}) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) return null;
  const query = await searchParams;
  const database = createSupabaseAdminClient();
  let brandQuery = database
    .from("brands")
    .select("id,name")
    .eq("workspace_id", membership.workspace_id);
  if (query.brandId) brandQuery = brandQuery.eq("id", query.brandId);
  const { data: brands, error } = await brandQuery
    .order("updated_at", { ascending: false })
    .limit(1);
  if (error) throw error;
  const brand = brands?.[0];
  if (!brand) return null;
  const library = await getBrandLibraryData({
    workspaceId: membership.workspace_id,
    brandId: brand.id,
  });

  return (
    <div className="mx-auto max-w-6xl pb-12">
      <div className="mb-7 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="eyebrow mb-3">{brand.name}</p>
          <h1 className="text-4xl font-semibold tracking-[-.05em]">
            Images BrandForge can use
          </h1>
          <p className="mt-2 max-w-2xl text-[#6c6962]">
            Uploaded images are approved for creative use straight away. Prefer
            the strongest options or exclude anything that should never appear.
          </p>
        </div>
        <Link
          href={`/app/brands/${brand.id}`}
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#7145b7]"
        >
          Open full brand <ArrowRight size={15} />
        </Link>
      </div>
      <BrandImageLibrary brandId={brand.id} assets={library.assets} />
    </div>
  );
}

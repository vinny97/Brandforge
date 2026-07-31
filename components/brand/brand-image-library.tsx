import { Camera, ImagePlus, ShieldCheck, Star } from "lucide-react";

import {
  updateBrandAssetPreferences,
  uploadBrandAssets,
} from "@/app/actions/asset-management";
import {
  brandAssetLibraryCategories,
  brandAssetLibraryCategoryFromAsset,
} from "@/lib/assets/library-categories";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type LibraryAsset = {
  id: string;
  type: string;
  source: string;
  width: number | null;
  height: number | null;
  approval_status: string;
  eligibility_status: string;
  is_preferred: boolean;
  do_not_use: boolean;
  subject_tags: string[] | null;
  metadata: unknown;
  imageUrl: string | null;
};

export function BrandImageLibrary({
  brandId,
  assets,
}: {
  brandId: string;
  assets: LibraryAsset[];
}) {
  return (
    <section aria-labelledby="brand-image-library-title">
      <div className="flex items-start gap-3">
        <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#fff0eb] text-[#e7451f]">
          <Camera size={21} />
        </div>
        <div>
          <h2
            id="brand-image-library-title"
            className="text-2xl font-semibold tracking-[-.04em]"
          >
            Brand image library
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-[#6c6962]">
            Organise the real images BrandForge should reach for when it creates
            posts, campaigns and ads.
          </p>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2 text-xs font-semibold text-[#6c6962]">
        <span className="rounded-full bg-[#edf5eb] px-3 py-1 text-[#4d6948]">
          Ready to use
        </span>
        <span className="rounded-full bg-[#fff5df] px-3 py-1 text-[#8a641d]">
          Needs review
        </span>
        <span className="rounded-full bg-[#f6ece9] px-3 py-1 text-[#8a4b40]">
          Do not use
        </span>
      </div>

      <div className="mt-6 grid gap-4">
        {brandAssetLibraryCategories.map((category) => {
          const categoryAssets = assets.filter(
            (asset) =>
              brandAssetLibraryCategoryFromAsset(asset) === category.value,
          );
          return (
            <Card key={category.value} className="overflow-hidden p-5 sm:p-6">
              <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                <div className="max-w-xl">
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-semibold">{category.label}</h3>
                    {categoryAssets.length > 0 && (
                      <span className="rounded-full bg-[#f2f0ea] px-2 py-0.5 text-xs font-semibold text-[#716e66]">
                        {categoryAssets.length}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm leading-6 text-[#77736b]">
                    {category.description}
                  </p>
                </div>
                <form
                  action={uploadBrandAssets}
                  className="flex shrink-0 flex-col gap-2 sm:flex-row sm:items-center"
                >
                  <input type="hidden" name="brandId" value={brandId} />
                  <input type="hidden" name="category" value={category.value} />
                  <label className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 rounded-full border border-dashed border-[#cfcac0] bg-[#fbfaf7] px-4 text-sm font-semibold text-[#514e48] transition hover:border-[#ff8d70] hover:bg-[#fff7f4] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#ff5c35]">
                    <ImagePlus size={16} /> Choose images
                    <input
                      name="files"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      className="sr-only"
                    />
                  </label>
                  <Button type="submit" size="sm">
                    Upload selected
                  </Button>
                </form>
              </div>

              {categoryAssets.length ? (
                <div className="mt-5 flex gap-3 overflow-x-auto pb-2">
                  {categoryAssets.map((asset) => (
                    <article
                      key={asset.id}
                      className={`w-44 shrink-0 overflow-hidden rounded-2xl border bg-white ${
                        asset.do_not_use
                          ? "border-[#e4d4d0] opacity-60"
                          : asset.is_preferred
                            ? "border-[#ff8d70]"
                            : "border-[#e4e1d9]"
                      }`}
                    >
                      <div className="relative aspect-square bg-[#f2f0ea]">
                        {asset.imageUrl ? (
                          // Signed, workspace-scoped Supabase URLs are not compatible with a static Next image host allowlist.
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={asset.imageUrl}
                            alt={`${category.label} brand asset`}
                            className="size-full object-cover"
                          />
                        ) : (
                          <div className="grid size-full place-items-center text-[#aaa59c]">
                            <Camera size={24} />
                          </div>
                        )}
                        <div className="absolute left-2 top-2 flex gap-1">
                          {asset.is_preferred && !asset.do_not_use && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-1 text-[10px] font-bold text-[#e7451f] shadow-sm">
                              <Star size={11} fill="currentColor" /> Preferred
                            </span>
                          )}
                          {!asset.do_not_use &&
                            asset.approval_status === "APPROVED" &&
                            asset.eligibility_status === "READY_TO_USE" &&
                            !asset.is_preferred && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2 py-1 text-[10px] font-bold text-[#4d6948] shadow-sm">
                                <ShieldCheck size={11} /> Ready
                              </span>
                            )}
                        </div>
                      </div>
                      <div className="p-2.5">
                        <p className="truncate text-[11px] font-medium text-[#77736b]">
                          {asset.source === "UPLOAD"
                            ? "Customer upload"
                            : "Found on your website"}
                          {asset.width && asset.height
                            ? ` · ${asset.width} × ${asset.height}`
                            : ""}
                        </p>
                        <form
                          action={updateBrandAssetPreferences}
                          className="mt-2 flex gap-1.5"
                        >
                          <input
                            type="hidden"
                            name="assetId"
                            value={asset.id}
                          />
                          <input type="hidden" name="brandId" value={brandId} />
                          <input
                            type="hidden"
                            name="approvalStatus"
                            value={asset.approval_status}
                          />
                          <button
                            name="isPreferred"
                            value={asset.is_preferred ? "false" : "true"}
                            className="rounded-full border border-[#dedbd3] px-2 py-1 text-[10px] font-semibold text-[#57544e] hover:bg-[#f7f5f0]"
                          >
                            {asset.is_preferred ? "Unstar" : "Prefer"}
                          </button>
                          <button
                            name="doNotUse"
                            value={asset.do_not_use ? "false" : "true"}
                            className="rounded-full border border-[#dedbd3] px-2 py-1 text-[10px] font-semibold text-[#57544e] hover:bg-[#f7f5f0]"
                          >
                            {asset.do_not_use ? "Allow" : "Exclude"}
                          </button>
                        </form>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="mt-5 rounded-2xl border border-dashed border-[#ddd8cd] bg-[#fbfaf7] px-5 py-6 text-sm text-[#8a867e]">
                  No {category.label.toLowerCase()} images yet. Add a few
                  whenever they will make the brand feel more recognisable.
                </div>
              )}
            </Card>
          );
        })}
      </div>
    </section>
  );
}

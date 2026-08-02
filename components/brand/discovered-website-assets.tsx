import { ExternalLink, Globe2, ShieldAlert, Sparkles } from "lucide-react";
import { reviewDiscoveredWebsiteAsset } from "@/app/actions/asset-management";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const classifications = [
  ["product_photo", "Product photo"],
  ["service_photo", "Service photo"],
  ["product_screenshot", "Product screenshot"],
  ["founder_photo", "Founder photo"],
  ["team_photo", "Team photo"],
  ["location_photo", "Location photo"],
  ["packaging_photo", "Packaging photo"],
  ["customer_evidence", "Customer evidence"],
  ["testimonial_evidence", "Testimonial evidence"],
  ["background", "Background"],
  ["illustration", "Illustration"],
  ["logo", "Logo"],
  ["decorative", "Decorative only"],
  ["unknown", "Other / unknown"],
] as const;

export type DiscoveredWebsiteAsset = {
  id: string;
  approval_status: string;
  inferred_asset_type: string;
  classification: string | null;
  is_preferred: boolean;
  do_not_use: boolean;
  page_url: string | null;
  page_title: string | null;
  nearby_heading: string | null;
  width: number | null;
  height: number | null;
  metadata: unknown;
  imageUrl: string | null;
};

function metadataRecord(value: unknown) {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

export function DiscoveredWebsiteAssets({
  brandId,
  assets,
}: {
  brandId: string;
  assets: DiscoveredWebsiteAsset[];
}) {
  if (!assets.length) return null;
  const pendingCount = assets.filter(
    (asset) => asset.approval_status === "PENDING" && !asset.do_not_use,
  ).length;
  return (
    <section className="mb-9" aria-labelledby="website-assets-title">
      <div className="flex items-start gap-3">
        <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#eee7fa] text-[#75479a]">
          <Globe2 size={21} />
        </div>
        <div>
          <h2
            id="website-assets-title"
            className="text-2xl font-semibold tracking-[-.04em]"
          >
            Images found on your website
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-[#6c6962]">
            These are private copies from pages on your confirmed website. You
            can review, prefer, or exclude each one at any time.
          </p>
        </div>
        {pendingCount > 0 && (
          <span className="ml-auto rounded-full bg-[#fff5df] px-3 py-1 text-xs font-semibold text-[#8a641d]">
            {pendingCount} to review
          </span>
        )}
      </div>

      <div className="mt-5 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {assets.map((asset) => {
          const metadata = metadataRecord(asset.metadata);
          const qualityWarning =
            typeof metadata.quality_warning === "string"
              ? metadata.quality_warning
              : null;
          const classification =
            asset.classification ?? asset.inferred_asset_type ?? "unknown";
          return (
            <Card key={asset.id} className="overflow-hidden p-0">
              <div className="relative aspect-[4/3] bg-[#f1eee8]">
                {asset.imageUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={asset.imageUrl}
                    alt={asset.page_title ?? "Website image awaiting review"}
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="grid size-full place-items-center text-[#98938b]">
                    <Globe2 />
                  </div>
                )}
                <span
                  className={`absolute left-3 top-3 rounded-full px-2.5 py-1 text-[10px] font-bold shadow-sm ${
                    asset.approval_status === "APPROVED"
                      ? "bg-[#edf5eb] text-[#4d6948]"
                      : asset.approval_status === "REJECTED"
                        ? "bg-[#f6ece9] text-[#8a4b40]"
                        : "bg-white text-[#8a641d]"
                  }`}
                >
                  {asset.approval_status === "PENDING"
                    ? "Needs approval"
                    : asset.approval_status.toLowerCase()}
                </span>
              </div>
              <div className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {asset.nearby_heading ||
                        asset.page_title ||
                        "Website image"}
                    </p>
                    <p className="mt-1 text-xs text-[#77736b]">
                      Suggested: {classification.replaceAll("_", " ")}
                      {asset.width && asset.height
                        ? ` · ${asset.width} × ${asset.height}`
                        : ""}
                    </p>
                  </div>
                  {asset.page_url && (
                    <a
                      href={asset.page_url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Open source page"
                      className="text-[#75479a]"
                    >
                      <ExternalLink size={16} />
                    </a>
                  )}
                </div>
                {qualityWarning && (
                  <p className="mt-3 flex items-center gap-1.5 rounded-lg bg-[#fff5df] px-2.5 py-2 text-[11px] font-semibold text-[#8a641d]">
                    <ShieldAlert size={14} /> Low resolution. It may need a
                    smaller crop or replacement.
                  </p>
                )}
                <form action={reviewDiscoveredWebsiteAsset} className="mt-4">
                  <input type="hidden" name="candidateId" value={asset.id} />
                  <input type="hidden" name="brandId" value={brandId} />
                  <label className="grid gap-1.5 text-xs font-semibold text-[#625d55]">
                    Classification
                    <select
                      name="classification"
                      defaultValue={classification}
                      className="h-10 rounded-xl border border-[#ddd8cf] bg-white px-3 text-sm font-normal"
                    >
                      {classifications.map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {asset.approval_status !== "APPROVED" && (
                      <Button name="intent" value="approve" size="sm">
                        Approve
                      </Button>
                    )}
                    <button
                      name="intent"
                      value="classify"
                      className="rounded-full border border-[#dedbd3] px-3 py-1.5 text-xs font-semibold"
                    >
                      Save type
                    </button>
                    <button
                      name="intent"
                      value="prefer"
                      className="inline-flex items-center gap-1 rounded-full border border-[#dedbd3] px-3 py-1.5 text-xs font-semibold"
                    >
                      <Sparkles size={13} /> Preferred
                    </button>
                    <button
                      name="intent"
                      value="decorative"
                      className="rounded-full border border-[#dedbd3] px-3 py-1.5 text-xs font-semibold"
                    >
                      Decorative only
                    </button>
                    <button
                      name="intent"
                      value={
                        asset.approval_status === "PENDING"
                          ? "reject"
                          : "exclude"
                      }
                      className="rounded-full border border-[#ead9d4] px-3 py-1.5 text-xs font-semibold text-[#8a4b40]"
                    >
                      {asset.approval_status === "PENDING"
                        ? "Reject"
                        : "Do not use"}
                    </button>
                  </div>
                </form>
              </div>
            </Card>
          );
        })}
      </div>
    </section>
  );
}

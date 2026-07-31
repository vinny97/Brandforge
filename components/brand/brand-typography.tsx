import { Type } from "lucide-react";

import { updateBrandTypography } from "@/app/actions/brand-library";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export function BrandTypography({
  brandId,
  headingFont,
  bodyFont,
  websiteUrl,
}: {
  brandId: string;
  headingFont: string | null;
  bodyFont: string | null;
  websiteUrl: string | null;
}) {
  const heading = headingFont || "BrandForge default";
  const body = bodyFont || headingFont || "BrandForge default";
  return (
    <Card className="p-5 sm:p-6">
      <div className="flex items-start gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-2xl bg-[#e9f3ef] text-[#3c6c5a]">
          <Type size={19} />
        </div>
        <div>
          <h2 className="text-xl font-semibold tracking-[-.03em]">
            Brand typography
          </h2>
          <p className="mt-1 text-sm leading-6 text-[#77736b]">
            {websiteUrl
              ? "Detected from your website and used as direction for new designs."
              : "Choose the type styles BrandForge should follow in new designs."}
          </p>
        </div>
      </div>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#e4e1d9] bg-[#fbfaf7] p-4">
          <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#8a867e]">
            Heading
          </p>
          <p
            className="mt-3 text-2xl font-semibold leading-tight"
            style={{ fontFamily: `"${heading}", sans-serif` }}
          >
            Make the brand memorable
          </p>
          <p className="mt-3 truncate text-xs font-semibold text-[#3c6c5a]">
            {heading}
          </p>
        </div>
        <div className="rounded-2xl border border-[#e4e1d9] bg-[#fbfaf7] p-4">
          <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#8a867e]">
            Body
          </p>
          <p
            className="mt-3 text-sm leading-6 text-[#57544e]"
            style={{ fontFamily: `"${body}", sans-serif` }}
          >
            Clear, consistent type helps every post feel like it came from the
            same business.
          </p>
          <p className="mt-3 truncate text-xs font-semibold text-[#3c6c5a]">
            {body}
          </p>
        </div>
      </div>

      <form
        action={updateBrandTypography}
        className="mt-5 grid gap-3 sm:grid-cols-2"
      >
        <input type="hidden" name="brandId" value={brandId} />
        <label className="grid gap-1.5 text-xs font-semibold text-[#57544e]">
          Heading font
          <input
            name="headingFont"
            defaultValue={headingFont ?? ""}
            placeholder="Detected automatically"
            className="h-10 rounded-xl border border-[#d9d6cf] px-3 text-sm font-normal outline-none focus:border-[#70a08a] focus:ring-2 focus:ring-[#dcebe4]"
          />
        </label>
        <label className="grid gap-1.5 text-xs font-semibold text-[#57544e]">
          Body font
          <input
            name="bodyFont"
            defaultValue={bodyFont ?? ""}
            placeholder="Detected automatically"
            className="h-10 rounded-xl border border-[#d9d6cf] px-3 text-sm font-normal outline-none focus:border-[#70a08a] focus:ring-2 focus:ring-[#dcebe4]"
          />
        </label>
        <Button
          type="submit"
          size="sm"
          variant="outline"
          className="w-fit sm:col-span-2"
        >
          Save typography
        </Button>
      </form>
    </Card>
  );
}

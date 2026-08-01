import { replaceSlideshowSlideSource } from "@/app/actions/slideshow-sources";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const sourceLabels: Record<string, string> = {
  brand_asset: "Brand image",
  customer_upload: "Uploaded image",
  approved_website_asset: "Website image",
  website_capture: "Website capture",
  product_screenshot: "Product screenshot",
  asset_variation: "Brand variation",
  licensed_stock: "Licensed stock",
  ai_supporting_visual: "AI supporting image",
  structured_visual: "Branded graphic",
  typography: "Typography",
};

export function SlideshowSourceControls({
  projectId,
  creativeVersionId,
  slides,
}: {
  projectId: string;
  creativeVersionId: string;
  slides: Array<{
    id: string;
    slideNumber: number;
    role: string | null;
    selectedSourceType: string | null;
    sourcePreferenceOverride: string;
  }>;
}) {
  return (
    <Card id="slide-sources" className="mt-8 p-6 lg:p-8">
      <p className="eyebrow mb-3">Slideshow sources</p>
      <h2 className="text-2xl font-semibold tracking-[-.04em]">
        Choose the source for each slide
      </h2>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6c6962]">
        Automatic follows the slideshow preference. Product proof still requires
        genuine evidence, even when another source is requested.
      </p>
      <div className="mt-5 grid gap-3 md:grid-cols-2">
        {slides.map((slide) => (
          <form
            key={slide.id}
            action={replaceSlideshowSlideSource.bind(
              null,
              projectId,
              creativeVersionId,
              slide.id,
            )}
            className="rounded-2xl border border-[#e3ded7] bg-white p-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-sm font-semibold">
                  Slide {slide.slideNumber}
                  {slide.role ? ` · ${slide.role.replaceAll("_", " ")}` : ""}
                </p>
                <span className="mt-1 inline-flex rounded-full bg-[#f2ebf5] px-2.5 py-1 text-[11px] font-semibold text-[#674877]">
                  {sourceLabels[slide.selectedSourceType ?? ""] ??
                    "Source needed"}
                </span>
              </div>
            </div>
            <div className="mt-4 flex gap-2">
              <label className="sr-only" htmlFor={`slide-source-${slide.id}`}>
                Source for slide {slide.slideNumber}
              </label>
              <select
                id={`slide-source-${slide.id}`}
                name="sourcePreference"
                defaultValue={slide.sourcePreferenceOverride}
                className="h-10 min-w-0 flex-1 rounded-xl border border-[#d9d4cc] bg-white px-3 text-sm"
              >
                <option value="automatic">Automatic</option>
                <option value="real_asset">Real business image</option>
                <option value="website">Website image</option>
                <option value="screenshot">Product screenshot</option>
                <option value="stock">Licensed stock</option>
                <option value="structured">Branded graphic</option>
                <option value="ai">AI supporting image</option>
              </select>
              <Button type="submit" size="sm">
                Replace
              </Button>
            </div>
          </form>
        ))}
      </div>
    </Card>
  );
}

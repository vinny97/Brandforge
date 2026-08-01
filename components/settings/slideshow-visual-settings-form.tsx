import { Image, Images, Sparkles } from "lucide-react";
import { saveSlideshowVisualSettings } from "@/app/actions/creative-settings";
import type { CreativeVisualSettings } from "@/lib/creatives/settings";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

const options = [
  {
    value: "real_assets" as const,
    title: "Mostly my real business images",
    description:
      "Uses your product photos, app screenshots, website images, team photos and other approved business assets.",
    example: "Best for product-led and local business stories",
    icon: Image,
  },
  {
    value: "balanced" as const,
    title: "A balanced mix",
    description:
      "Uses your real business images where they matter, with licensed supporting images for variety and visual hooks.",
    example: "Real proof plus varied supporting visuals",
    recommended: true,
    icon: Images,
  },
  {
    value: "general_images" as const,
    title: "Mostly general supporting images",
    description:
      "Uses licensed lifestyle and editorial images for a more faceless content style, while still using real evidence when required.",
    example: "Best for editorial and educational stories",
    icon: Sparkles,
  },
];

export function SlideshowVisualSettingsForm({
  workspaceId,
  settings,
}: {
  workspaceId: string;
  settings: CreativeVisualSettings;
}) {
  return (
    <section className="mt-9" aria-labelledby="slideshow-visuals-heading">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#9a5537]">
          Creative Generation
        </p>
        <h2
          id="slideshow-visuals-heading"
          className="mt-2 text-2xl font-semibold tracking-[-.04em]"
        >
          Slideshow visuals
        </h2>
        <p className="mt-2 text-sm text-[#6c6962]">
          What kind of images should BrandForge use in slideshows?
        </p>
      </div>
      <form action={saveSlideshowVisualSettings} className="mt-5 grid gap-5">
        <input type="hidden" name="workspaceId" value={workspaceId} />
        <fieldset className="grid gap-3 lg:grid-cols-3">
          <legend className="sr-only">Slideshow image style</legend>
          {options.map((option) => {
            const Icon = option.icon;
            return (
              <label key={option.value} className="group cursor-pointer">
                <input
                  className="peer sr-only"
                  type="radio"
                  name="slideshowVisualPreference"
                  value={option.value}
                  defaultChecked={
                    settings.slideshowVisualPreference === option.value
                  }
                  required
                />
                <Card className="h-full border-2 p-5 transition group-hover:border-[#d5c8bf] peer-checked:border-[#e7451f] peer-checked:bg-[#fff8f5]">
                  <div className="flex items-start justify-between gap-3">
                    <span className="grid size-10 place-items-center rounded-xl bg-[#f3efe9] text-[#6f625a] peer-checked:text-[#e7451f]">
                      <Icon size={19} />
                    </span>
                    {option.recommended && (
                      <span className="rounded-full bg-[#1f1c1d] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-white">
                        Recommended
                      </span>
                    )}
                  </div>
                  <h3 className="mt-4 font-semibold">{option.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-[#6c6962]">
                    {option.description}
                  </p>
                  <p className="mt-4 border-t border-[#e8e2dc] pt-3 text-xs font-semibold text-[#8a8179]">
                    {option.example}
                  </p>
                </Card>
              </label>
            );
          })}
        </fieldset>
        <Card className="p-5">
          <h3 className="font-semibold">Supporting image permissions</h3>
          <div className="mt-4 grid gap-4">
            <label className="flex items-start gap-3">
              <input
                type="checkbox"
                name="allowStockSupportingImages"
                value="true"
                defaultChecked={settings.allowStockSupportingImages}
                className="mt-1 size-4 accent-[#e7451f]"
              />
              <span>
                <span className="block text-sm font-semibold">
                  Use licensed supporting images
                </span>
                <span className="mt-1 block text-xs leading-5 text-[#77736b]">
                  Adds licensed lifestyle or editorial imagery where it supports
                  the story without pretending to show your real business.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-3 border-t border-[#e8e2dc] pt-4">
              <input
                type="checkbox"
                name="allowAiSupportingImages"
                value="true"
                defaultChecked={settings.allowAiSupportingImages}
                className="mt-1 size-4 accent-[#e7451f]"
              />
              <span>
                <span className="block text-sm font-semibold">
                  Allow AI-generated supporting images
                </span>
                <span className="mt-1 block text-xs leading-5 text-[#77736b]">
                  Allows conceptual backgrounds and supporting visuals. It will
                  not generate fake products, screenshots, staff, testimonials
                  or results.
                </span>
              </span>
            </label>
          </div>
        </Card>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-2xl text-xs leading-5 text-[#77736b]">
            BrandForge always uses genuine product images, screenshots and
            verified evidence where accuracy matters, regardless of this
            preference. Saving does not change existing posts.
          </p>
          <Button type="submit">Save slideshow visuals</Button>
        </div>
      </form>
    </section>
  );
}

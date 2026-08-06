"use client";

import { useMemo, useState } from "react";
import { ImagePlus, Upload, X } from "lucide-react";
import { uploadOnboardingPhotos } from "@/app/actions/onboarding-photos";
import { Card } from "@/components/ui/card";
import { OnboardingSubmitButton } from "@/components/onboarding/onboarding-submit-button";

type Preview = {
  id: string;
  name: string;
  url: string;
};

/**
 * Ask the customer for real business photos so posts feel owned, not stock.
 */
export function OnboardingPhotosStep({
  brandId,
  returnTo,
  nextStep = "preferences",
  existingCount = 0,
}: {
  brandId: string;
  returnTo?: string;
  nextStep?: string;
  existingCount?: number;
}) {
  const [previews, setPreviews] = useState<Preview[]>([]);

  const filesInputKey = useMemo(
    () => previews.map((item) => item.id).join("-") || "empty",
    [previews],
  );

  function onFilesSelected(fileList: FileList | null) {
    if (!fileList?.length) return;
    const next: Preview[] = [];
    for (const file of Array.from(fileList).slice(0, 8)) {
      if (!file.type.startsWith("image/")) continue;
      next.push({
        id: `${file.name}-${file.size}-${file.lastModified}`,
        name: file.name,
        url: URL.createObjectURL(file),
      });
    }
    setPreviews((current) => {
      current.forEach((item) => URL.revokeObjectURL(item.url));
      return next;
    });
  }

  function removePreview(id: string) {
    setPreviews((current) => {
      const target = current.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return current.filter((item) => item.id !== id);
    });
  }

  return (
    <div>
      {existingCount > 0 ? (
        <p className="mb-3 text-center text-xs font-medium text-[#2f7046]">
          You already have {existingCount} uploaded image
          {existingCount === 1 ? "" : "s"} on this brand.
        </p>
      ) : null}

      <Card className="p-4 shadow-[0_12px_40px_rgba(35,31,49,.05)] sm:p-5">
        <form action={uploadOnboardingPhotos} className="grid gap-4">
          <input type="hidden" name="brandId" value={brandId} />
          <input type="hidden" name="nextStep" value={nextStep} />
          {returnTo ? (
            <input type="hidden" name="returnTo" value={returnTo} />
          ) : null}
          <input type="hidden" name="category" value="LIFESTYLE" />

          <label className="flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#e0d9cf] bg-[#fbfaf6] px-4 py-8 text-center transition hover:border-[#ffb39f] hover:bg-[#fff8f5]">
            <span className="grid size-12 place-items-center rounded-2xl bg-[#fff0eb] text-[#ff5c35]">
              <ImagePlus size={22} />
            </span>
            <span className="mt-3 text-sm font-semibold text-[#171716]">
              Drop photos here or click to browse
            </span>
            <span className="mt-1 text-xs text-[#8a8490]">
              Up to 8 images · PNG, JPEG or WebP · max 12 MB each
            </span>
            <input
              key={filesInputKey}
              type="file"
              name="files"
              accept="image/png,image/jpeg,image/webp"
              multiple
              className="sr-only"
              onChange={(event) => onFilesSelected(event.target.files)}
            />
          </label>

          {previews.length > 0 ? (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {previews.map((item) => (
                <li
                  key={item.id}
                  className="relative aspect-square overflow-hidden rounded-xl bg-[#f0ebe3]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={item.url}
                    alt=""
                    className="size-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removePreview(item.id)}
                    className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-black/55 text-white"
                    aria-label={`Remove ${item.name}`}
                  >
                    <X size={12} />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <OnboardingSubmitButton
            label={
              previews.length
                ? `Upload ${previews.length} photo${previews.length === 1 ? "" : "s"} & continue`
                : "Continue without photos"
            }
            pendingLabel={
              previews.length
                ? "Saving your photos…"
                : "Continuing…"
            }
          />
          <p className="text-center text-[11px] leading-5 text-[#8a8490]">
            <Upload size={11} className="mr-1 inline" />
            You can always add more photos later from Brand → Assets.
          </p>
        </form>
      </Card>
    </div>
  );
}

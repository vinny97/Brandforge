"use client";

import { useCallback, useRef, useState } from "react";
import { ImagePlus, Upload, X } from "lucide-react";
import { uploadOnboardingPhotos } from "@/app/actions/onboarding-photos";
import { Card } from "@/components/ui/card";
import { OnboardingSubmitButton } from "@/components/onboarding/onboarding-submit-button";

type SelectedPhoto = {
  id: string;
  file: File;
  url: string;
};

const MAX_PHOTOS = 8;

function photoId(file: File) {
  return `${file.name}-${file.size}-${file.lastModified}`;
}

/**
 * Ask the customer for real business photos so posts feel owned, not stock.
 * Selections accumulate (up to 8) so picking more files does not replace earlier ones.
 */
export function OnboardingPhotosStep({
  brandId,
  returnTo,
  runId,
  nextStep = "preferences",
  existingCount = 0,
}: {
  brandId: string;
  returnTo?: string;
  runId?: string;
  nextStep?: string;
  existingCount?: number;
}) {
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [dragActive, setDragActive] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = useCallback((fileList: FileList | File[] | null) => {
    if (!fileList || (fileList as FileList).length === 0) return;
    const incoming = Array.from(fileList as ArrayLike<File>);
    setPhotos((current) => {
      const next = [...current];
      const seen = new Set(next.map((item) => item.id));
      for (const file of incoming) {
        if (next.length >= MAX_PHOTOS) break;
        if (!file.type.startsWith("image/")) continue;
        const id = photoId(file);
        if (seen.has(id)) continue;
        seen.add(id);
        next.push({
          id,
          file,
          url: URL.createObjectURL(file),
        });
      }
      return next;
    });
  }, []);

  function onFilesSelected(fileList: FileList | null) {
    addFiles(fileList);
    // Clear native input so the same file can be re-picked after remove,
    // and so each browse only contributes the newly chosen files.
    if (inputRef.current) inputRef.current.value = "";
  }

  function removePhoto(id: string) {
    setPhotos((current) => {
      const target = current.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return current.filter((item) => item.id !== id);
    });
  }

  async function submitPhotos(formData: FormData) {
    // Native <input type="file"> only holds the last picker selection.
    // Rebuild from accumulated File objects so multi-add uploads work.
    formData.delete("files");
    for (const photo of photos) {
      formData.append("files", photo.file);
    }
    await uploadOnboardingPhotos(formData);
  }

  const remaining = Math.max(0, MAX_PHOTOS - photos.length);

  return (
    <div>
      {existingCount > 0 ? (
        <p className="mb-3 text-center text-xs font-medium text-[#2f7046]">
          You already have {existingCount} uploaded image
          {existingCount === 1 ? "" : "s"} on this brand.
        </p>
      ) : null}

      <Card className="p-4 shadow-[0_12px_40px_rgba(35,31,49,.05)] sm:p-5">
        <form action={submitPhotos} className="grid gap-4">
          <input type="hidden" name="brandId" value={brandId} />
          <input type="hidden" name="nextStep" value={nextStep} />
          {runId ? <input type="hidden" name="runId" value={runId} /> : null}
          {returnTo ? (
            <input type="hidden" name="returnTo" value={returnTo} />
          ) : null}
          <input type="hidden" name="category" value="LIFESTYLE" />

          <label
            className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-4 py-8 text-center transition ${
              dragActive
                ? "border-[#ff5c35] bg-[#fff0eb]"
                : "border-[#e0d9cf] bg-[#fbfaf6] hover:border-[#ffb39f] hover:bg-[#fff8f5]"
            } ${remaining === 0 ? "pointer-events-none opacity-60" : ""}`}
            onDragEnter={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setDragActive(true);
            }}
            onDragOver={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setDragActive(true);
            }}
            onDragLeave={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setDragActive(false);
            }}
            onDrop={(event) => {
              event.preventDefault();
              event.stopPropagation();
              setDragActive(false);
              if (remaining === 0) return;
              addFiles(event.dataTransfer.files);
            }}
          >
            <span className="grid size-12 place-items-center rounded-2xl bg-[#fff0eb] text-[#ff5c35]">
              <ImagePlus size={22} />
            </span>
            <span className="mt-3 text-sm font-semibold text-[#171716]">
              {photos.length
                ? remaining
                  ? `Add more photos (${photos.length}/${MAX_PHOTOS})`
                  : `Maximum ${MAX_PHOTOS} photos selected`
                : "Drop photos here or click to browse"}
            </span>
            <span className="mt-1 text-xs text-[#8a8490]">
              Up to {MAX_PHOTOS} images · PNG, JPEG or WebP · max 12 MB each
              {photos.length ? " · selecting more adds to your list" : ""}
            </span>
            <input
              ref={inputRef}
              type="file"
              name="files"
              accept="image/png,image/jpeg,image/webp"
              multiple
              disabled={remaining === 0}
              className="sr-only"
              onChange={(event) => onFilesSelected(event.target.files)}
            />
          </label>

          {photos.length > 0 ? (
            <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
              {photos.map((item) => (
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
                    onClick={() => removePhoto(item.id)}
                    className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-black/55 text-white"
                    aria-label={`Remove ${item.file.name}`}
                  >
                    <X size={12} />
                  </button>
                </li>
              ))}
            </ul>
          ) : null}

          <OnboardingSubmitButton
            label={
              photos.length
                ? `Upload ${photos.length} photo${photos.length === 1 ? "" : "s"} & continue`
                : "Continue without photos"
            }
            pendingLabel={photos.length ? "Saving your photos…" : "Continuing…"}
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

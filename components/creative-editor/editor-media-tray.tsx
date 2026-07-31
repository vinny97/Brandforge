"use client";

import { useRef, useState } from "react";
import { Check, ImagePlus, LoaderCircle, Upload } from "lucide-react";

import { getUserErrorMessage } from "@/lib/errors/get-user-error-message";
import { toast } from "@/lib/notifications/toast";
import type { EditorAssetOption } from "@/lib/creative-editor/fabric/types";

type Tab = "ALL" | "UPLOAD" | "WEBSITE_IMPORT" | "AI_GENERATED";

export function EditorMediaTray({
  projectId,
  assets,
  selectedAssetId,
  onSelect,
  onUploaded,
}: {
  projectId: string;
  assets: EditorAssetOption[];
  selectedAssetId: string;
  onSelect: (asset: EditorAssetOption) => void;
  onUploaded: (asset: EditorAssetOption) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<Tab>("ALL");
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const visible =
    tab === "ALL" ? assets : assets.filter((asset) => asset.source === tab);

  async function upload(file?: File) {
    if (!file) return;
    setUploading(true);
    setError(null);
    const body = new FormData();
    body.set("projectId", projectId);
    body.set("file", file);
    try {
      const result = await toast
        .promise(
          (async () => {
            const response = await fetch("/api/creative-editor/assets", {
              method: "POST",
              body,
            });
            const result = (await response.json()) as {
              asset?: EditorAssetOption;
              error?: string;
            };
            if (!response.ok || !result.asset)
              throw new Error(result.error ?? "Upload failed.");
            return result.asset;
          })(),
          {
            id: "creative-editor-upload",
            loading: "Uploading your image…",
            success: "Image uploaded.",
            error: (error) => {
              console.error("BrandForge creative-editor upload failed", error);
              return getUserErrorMessage(error);
            },
          },
        )
        .unwrap();
      onUploaded(result);
      onSelect(result);
    } catch (uploadError) {
      setError(getUserErrorMessage(uploadError));
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <section
      className="mt-4 rounded-xl border border-[#dfdcd4] bg-white p-3"
      aria-label="Replace image"
    >
      <div className="flex gap-1 overflow-x-auto" role="tablist">
        {[
          ["ALL", "All"],
          ["UPLOAD", "Uploads"],
          ["WEBSITE_IMPORT", "Website"],
          ["AI_GENERATED", "Generated"],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value as Tab)}
            className={`min-h-9 shrink-0 rounded-full px-3 text-[11px] font-bold ${
              tab === value
                ? "bg-[#171716] text-white"
                : "bg-[#f3f1ec] text-[#68655e]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {visible.map((asset) => (
          <button
            key={asset.id}
            type="button"
            onClick={() => onSelect(asset)}
            className={`relative aspect-square overflow-hidden rounded-xl border-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5c35] ${
              selectedAssetId === asset.id
                ? "border-[#ff5c35]"
                : "border-transparent"
            }`}
            aria-label={`Use ${asset.label}`}
          >
            {/* Short-lived private preview URL; never persisted in the document. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={asset.url} alt="" className="size-full object-cover" />
            {selectedAssetId === asset.id ? (
              <span className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-[#ff5c35] text-white">
                <Check size={13} />
              </span>
            ) : null}
          </button>
        ))}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="grid aspect-square min-h-11 place-items-center rounded-xl border border-dashed border-[#cfcac0] text-center text-[10px] font-semibold text-[#6c6962] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5c35]"
        >
          {uploading ? (
            <LoaderCircle className="animate-spin" size={18} />
          ) : (
            <span>
              <Upload className="mx-auto mb-1" size={17} />
              Upload new
            </span>
          )}
        </button>
      </div>
      {!visible.length ? (
        <p className="mt-3 flex items-center gap-2 text-xs text-[#77746d]">
          <ImagePlus size={14} /> No approved images in this category.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-xs text-[#a33f28]">
          {error}
        </p>
      ) : null}
      <input
        ref={inputRef}
        className="sr-only"
        type="file"
        accept="image/png,image/jpeg,image/webp"
        aria-label="Upload replacement image"
        onChange={(event) => void upload(event.target.files?.[0])}
      />
    </section>
  );
}

"use client";

import Image from "next/image";
import {
  Camera,
  Check,
  FileImage,
  LoaderCircle,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import type { QuickCreateMediaAsset } from "./quick-create-types";

type MediaTab = "RECOMMENDED" | "UPLOADS" | "WEBSITE" | "UPLOAD_NEW";
type UploadItem = {
  id: string;
  file: File;
  progress: number;
  status: "UPLOADING" | "COMPLETE" | "FAILED" | "CANCELLED";
  error?: string;
};

export function QuickCreateMediaTray({
  workspaceId,
  assets,
  recommendedAssetIds,
  selectedAssetIds,
  status,
  error,
  onToggleAsset,
  onAssetUploaded,
  onRetryMedia,
  onUploadFailed,
}: {
  workspaceId: string;
  assets: QuickCreateMediaAsset[];
  recommendedAssetIds: string[];
  selectedAssetIds: string[];
  status: "IDLE" | "LOADING" | "READY" | "ERROR";
  error?: string;
  onToggleAsset: (assetId: string) => void;
  onAssetUploaded: (asset: QuickCreateMediaAsset) => void;
  onRetryMedia: () => void;
  onUploadFailed: (message: string) => void;
}) {
  const [tab, setTab] = useState<MediaTab>("RECOMMENDED");
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const requestsRef = useRef(new Map<string, XMLHttpRequest>());

  const visibleAssets = assets.filter((asset) => {
    if (tab === "RECOMMENDED") return recommendedAssetIds.includes(asset.id);
    if (tab === "UPLOADS") return asset.source === "CUSTOMER_UPLOAD";
    if (tab === "WEBSITE") return asset.source === "WEBSITE";
    return false;
  });

  function updateUpload(id: string, update: Partial<UploadItem>) {
    setUploads((current) =>
      current.map((item) => (item.id === id ? { ...item, ...update } : item)),
    );
  }

  function uploadFile(file: File, existingId?: string) {
    const id = existingId ?? crypto.randomUUID();
    if (!existingId)
      setUploads((current) => [
        ...current,
        { id, file, progress: 0, status: "UPLOADING" },
      ]);
    else
      updateUpload(id, {
        progress: 0,
        status: "UPLOADING",
        error: undefined,
      });

    const request = new XMLHttpRequest();
    requestsRef.current.set(id, request);
    request.open("POST", "/api/quick-create/assets");
    request.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable)
        updateUpload(id, {
          progress: Math.min(
            99,
            Math.round((event.loaded / event.total) * 100),
          ),
        });
    });
    request.addEventListener("load", () => {
      requestsRef.current.delete(id);
      let response: {
        asset?: QuickCreateMediaAsset;
        error?: string;
      } = {};
      try {
        response = JSON.parse(request.responseText) as typeof response;
      } catch {
        response = {};
      }
      if (request.status >= 200 && request.status < 300 && response.asset) {
        updateUpload(id, { progress: 100, status: "COMPLETE" });
        onAssetUploaded(response.asset);
      } else {
        const message = response.error ?? "Upload failed. Try again.";
        updateUpload(id, {
          status: "FAILED",
          error: message,
        });
        onUploadFailed(message);
      }
    });
    request.addEventListener("error", () => {
      requestsRef.current.delete(id);
      const message = "Upload failed. Check your connection and try again.";
      updateUpload(id, {
        status: "FAILED",
        error: message,
      });
      onUploadFailed(message);
    });
    request.addEventListener("abort", () => {
      requestsRef.current.delete(id);
      updateUpload(id, { status: "CANCELLED", progress: 0 });
    });
    const formData = new FormData();
    formData.set("workspaceId", workspaceId);
    formData.set("file", file);
    request.send(formData);
  }

  function addFiles(files: FileList | null) {
    if (!files) return;
    Array.from(files).forEach((file) => uploadFile(file));
  }

  function cancelUpload(id: string) {
    requestsRef.current.get(id)?.abort();
  }

  return (
    <section
      className="border-t border-[#e7e1dc] bg-[#f8f5f1] px-4 py-5 sm:px-7"
      aria-label="Choose media"
    >
      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist">
        {[
          ["RECOMMENDED", "Recommended"],
          ["UPLOADS", "Approved uploads"],
          ["WEBSITE", "Website images"],
          ["UPLOAD_NEW", "Upload new"],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            role="tab"
            aria-selected={tab === value}
            onClick={() => setTab(value as MediaTab)}
            className={`shrink-0 rounded-full px-3.5 py-2 text-xs font-bold transition ${
              tab === value
                ? "bg-[#241f26] text-white"
                : "bg-white text-[#625b63] hover:bg-[#f0e9f2]"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "UPLOAD_NEW" ? (
        <div className="mt-4">
          <div
            className="rounded-2xl border border-dashed border-[#cfc4ce] bg-white p-5 text-center sm:p-7"
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              addFiles(event.dataTransfer.files);
            }}
          >
            <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-[#f2e8f5] text-[#70438c]">
              <Upload size={20} />
            </span>
            <p className="mt-3 text-sm font-semibold text-[#302b30]">
              Add photos without leaving your post
            </p>
            <p className="mt-1 text-xs leading-5 text-[#777078]">
              PNG, JPEG or WebP · up to 12 MB each
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              <Button
                type="button"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <FileImage size={15} /> Choose photos
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="sm:hidden"
                onClick={() => cameraInputRef.current?.click()}
              >
                <Camera size={15} /> Take photo
              </Button>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              className="sr-only"
              aria-label="Choose photos to upload"
              onChange={(event) => {
                addFiles(event.target.files);
                event.target.value = "";
              }}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="sr-only"
              aria-label="Take a photo"
              onChange={(event) => {
                addFiles(event.target.files);
                event.target.value = "";
              }}
            />
          </div>
          {uploads.length > 0 && (
            <div className="mt-4 grid gap-2" aria-live="polite">
              {uploads.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl bg-white px-3 py-3 text-left"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className={`grid size-8 shrink-0 place-items-center rounded-lg ${
                        item.status === "COMPLETE"
                          ? "bg-[#e5f4e8] text-[#347148]"
                          : item.status === "FAILED"
                            ? "bg-[#fff0eb] text-[#ad432a]"
                            : "bg-[#f1e8f5] text-[#70438c]"
                      }`}
                    >
                      {item.status === "UPLOADING" ? (
                        <LoaderCircle size={15} className="animate-spin" />
                      ) : item.status === "COMPLETE" ? (
                        <Check size={15} />
                      ) : (
                        <FileImage size={15} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold">
                        {item.file.name}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#817a82]">
                        {item.status === "UPLOADING"
                          ? `Uploading · ${item.progress}%`
                          : item.status === "COMPLETE"
                            ? "Uploaded and added to this post"
                            : item.status === "CANCELLED"
                              ? "Upload cancelled"
                              : item.error}
                      </p>
                    </div>
                    {item.status === "UPLOADING" && (
                      <button
                        type="button"
                        onClick={() => cancelUpload(item.id)}
                        className="grid size-8 place-items-center rounded-full hover:bg-[#f4f1ed]"
                        aria-label={`Cancel upload of ${item.file.name}`}
                      >
                        <X size={15} />
                      </button>
                    )}
                    {(item.status === "FAILED" ||
                      item.status === "CANCELLED") && (
                      <button
                        type="button"
                        onClick={() => uploadFile(item.file, item.id)}
                        className="grid size-8 place-items-center rounded-full hover:bg-[#f4f1ed]"
                        aria-label={`Retry upload of ${item.file.name}`}
                      >
                        <RefreshCw size={14} />
                      </button>
                    )}
                  </div>
                  {item.status === "UPLOADING" && (
                    <div
                      className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#eee8ee]"
                      role="progressbar"
                      aria-label={`Uploading ${item.file.name}`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={item.progress}
                    >
                      <div
                        className="h-full rounded-full bg-[#75479a] transition-[width]"
                        style={{ width: `${item.progress}%` }}
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : status === "LOADING" ? (
        <div
          className="mt-4 flex min-h-36 items-center justify-center gap-2 text-sm text-[#716a72]"
          role="status"
        >
          <LoaderCircle size={17} className="animate-spin" />
          Finding your strongest images…
        </div>
      ) : status === "ERROR" ? (
        <div className="mt-4 rounded-2xl bg-white p-5 text-center">
          <p className="text-sm font-semibold">
            BrandForge couldn&apos;t load your media.
          </p>
          <p className="mt-1 text-xs text-[#777078]">{error}</p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-3"
            onClick={onRetryMedia}
          >
            <RefreshCw size={14} /> Try again
          </Button>
        </div>
      ) : visibleAssets.length ? (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {visibleAssets.map((asset) => {
            const selected = selectedAssetIds.includes(asset.id);
            return (
              <button
                key={asset.id}
                type="button"
                aria-pressed={selected}
                onClick={() => onToggleAsset(asset.id)}
                className={`group relative aspect-square overflow-hidden rounded-2xl bg-[#e8e1e7] text-left outline-none transition focus-visible:ring-2 focus-visible:ring-[#ff5c35] focus-visible:ring-offset-2 ${
                  selected
                    ? "ring-3 ring-[#75479a] ring-offset-2"
                    : "hover:-translate-y-0.5"
                }`}
              >
                <Image
                  src={asset.url}
                  alt={asset.label}
                  fill
                  unoptimized
                  sizes="(min-width: 640px) 180px, 42vw"
                  className="object-cover"
                />
                <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2.5 pb-2.5 pt-8 text-[11px] font-semibold text-white">
                  {asset.label}
                  <span className="mt-0.5 block font-normal text-white/75">
                    {asset.width} × {asset.height}
                    {asset.isPreferred ? " · Preferred" : ""}
                  </span>
                </span>
                <span
                  className={`absolute right-2 top-2 grid size-6 place-items-center rounded-full border text-white ${
                    selected
                      ? "border-[#75479a] bg-[#75479a]"
                      : "border-white/70 bg-black/25"
                  }`}
                >
                  {selected && <Check size={14} />}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <div className="mt-4 rounded-2xl bg-white p-5">
          <p className="text-sm font-semibold">
            {tab === "RECOMMENDED"
              ? "No suitable business photos found."
              : tab === "UPLOADS"
                ? "No approved uploads yet."
                : "No suitable website images found."}
          </p>
          <p className="mt-1 text-xs leading-5 text-[#777078]">
            Upload an image, or continue with a branded text design.
          </p>
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="mt-3"
            onClick={() => setTab("UPLOAD_NEW")}
          >
            <Upload size={14} /> Upload image
          </Button>
        </div>
      )}
    </section>
  );
}

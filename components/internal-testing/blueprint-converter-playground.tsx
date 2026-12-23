"use client";

import Link from "next/link";
import { useState } from "react";
import {
  Check,
  Code2,
  ExternalLink,
  Layers,
  LoaderCircle,
  Wand2,
} from "lucide-react";

export type BlueprintReferenceItem = {
  id: string;
  sourceLabel: string;
  status: string;
  referenceFamily: string | null;
  thumbnailUrl: string;
  sourceUrl: string;
};

export type BlueprintWorkspaceAsset = {
  id: string;
  label: string;
  signedUrl: string;
};

type ConversionResult = {
  latencyMs: number;
  extraction: {
    templateKey: string;
    name: string;
    family: string;
    description: string;
    recommendedMode: "EDITABLE_JSON" | "AI_RECREATE";
    modeRationale: string;
    qualityScore: number;
    reusabilityScore: number;
    sampleCopy: {
      badge?: string;
      headline: string;
      supportingText?: string;
      cta?: string;
    };
    renderSchema: Record<string, unknown>;
  };
  savedTemplate: { templateId: string; templateKey: string } | null;
  createdProject: { id: string; editorUrl: string } | null;
  previewDataUrl: string;
  renderDimensions: { width: number; height: number };
};

export function BlueprintConverterPlayground({
  testWorkspaceId,
  brandName,
  references,
  totalReferenceCount,
  assets,
}: {
  testWorkspaceId: string;
  brandName: string;
  references: BlueprintReferenceItem[];
  totalReferenceCount: number;
  assets: BlueprintWorkspaceAsset[];
}) {
  const [selectedRefId, setSelectedRefId] = useState<string>(
    references[0]?.id ?? "",
  );
  const [selectedAssetId, setSelectedAssetId] = useState<string>(
    assets[0]?.id ?? "",
  );
  const [saveToLibrary, setSaveToLibrary] = useState(true);
  const [createEditablePost, setCreateEditablePost] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ConversionResult | null>(null);
  const [showJson, setShowJson] = useState(false);

  const selectedRef =
    references.find((item) => item.id === selectedRefId) ?? references[0];

  async function handleConvert() {
    if (!selectedRef) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch(
        `/api/admin/testing/${encodeURIComponent(testWorkspaceId)}/blueprints/convert`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            templateReferenceId: selectedRef.id,
            assetId: selectedAssetId || undefined,
            outputFormat: "INSTAGRAM_PORTRAIT",
            saveToLibrary,
            createEditablePost,
          }),
        },
      );
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || `Conversion failed (${response.status})`);
      }
      setResult(data as ConversionResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Conversion failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
      {/* Left rail: Reference ad picker */}
      <div className="rounded-2xl border border-[#18181B]/[0.09] bg-[#FFFFFF] p-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#18181B]">
            Reference Ad Library
          </h2>
          <span className="rounded-md bg-[#F3F1EC] px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#52525B]">
            {totalReferenceCount} in Supabase
          </span>
        </div>
        <p className="mt-1 text-xs leading-5 text-[#71717A]">
          Pick any ad reference from your private bucket to reverse-engineer into
          an editable JSON blueprint.
        </p>

        <div className="mt-3 grid max-h-[420px] grid-cols-3 gap-2 overflow-y-auto pr-1">
          {references.map((ref) => {
            const active = ref.id === selectedRef?.id;
            return (
              <button
                key={ref.id}
                type="button"
                onClick={() => {
                  setSelectedRefId(ref.id);
                  setResult(null);
                  setError(null);
                }}
                className={`group relative aspect-[4/5] overflow-hidden rounded-lg border text-left transition ${
                  active
                    ? "border-[#EA5837] ring-2 ring-[#EA5837]/25"
                    : "border-[#18181B]/[0.09] hover:border-[#18181B]/25"
                }`}
              >
                <img
                  src={ref.thumbnailUrl}
                  alt={ref.sourceLabel}
                  className="size-full object-cover"
                  loading="lazy"
                />
                {ref.status === "CONVERTED" ? (
                  <span className="absolute right-1 top-1 rounded bg-[#246B45] px-1.5 py-0.5 text-[9px] font-semibold text-white">
                    JSON
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>

        {/* Brand photo selector for test preview */}
        {assets.length > 0 ? (
          <div className="mt-4 border-t border-[#18181B]/[0.07] pt-4">
            <label className="block text-xs font-medium text-[#52525B]">
              Test with {brandName} photo
            </label>
            <div className="mt-2 flex gap-2 overflow-x-auto pb-1">
              {assets.slice(0, 6).map((asset) => {
                const active = asset.id === selectedAssetId;
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => setSelectedAssetId(asset.id)}
                    className={`size-12 shrink-0 overflow-hidden rounded-lg border transition ${
                      active
                        ? "border-[#EA5837] ring-2 ring-[#EA5837]/25"
                        : "border-[#18181B]/[0.09]"
                    }`}
                  >
                    <img
                      src={asset.signedUrl}
                      alt={asset.label}
                      className="size-full object-cover"
                    />
                  </button>
                );
              })}
            </div>
          </div>
        ) : null}

        {/* Conversion options */}
        <div className="mt-4 space-y-2 border-t border-[#18181B]/[0.07] pt-4">
          <label className="flex items-center gap-2 text-xs text-[#52525B]">
            <input
              type="checkbox"
              checked={saveToLibrary}
              onChange={(e) => setSaveToLibrary(e.target.checked)}
              className="rounded border-[#18181B]/25 accent-[#EA5837]"
            />
            Save validated JSON into <code>public.templates</code>
          </label>
          <label className="flex items-center gap-2 text-xs text-[#52525B]">
            <input
              type="checkbox"
              checked={createEditablePost}
              onChange={(e) => setCreateEditablePost(e.target.checked)}
              className="rounded border-[#18181B]/25 accent-[#EA5837]"
            />
            Create editable post to test in Fabric.js Editor
          </label>

          <button
            type="button"
            onClick={handleConvert}
            disabled={loading || !selectedRef}
            className="mt-2 inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#EA5837] px-4 text-sm font-semibold text-white transition hover:bg-[#D44828] disabled:opacity-50"
          >
            {loading ? (
              <>
                <LoaderCircle size={15} className="animate-spin" />
                Extracting JSON Blueprint…
              </>
            ) : (
              <>
                <Wand2 size={15} />
                Convert to JSON Blueprint
              </>
            )}
          </button>
        </div>
      </div>

      {/* Right stage: Side-by-side comparison */}
      <div className="rounded-2xl border border-[#18181B]/[0.09] bg-[#FFFFFF] p-5">
        {error ? (
          <div className="mb-4 rounded-xl border border-[#C84B28]/25 bg-[#FFF3EF] px-4 py-3 text-xs text-[#B53D20]">
            {error}
          </div>
        ) : null}

        <div className="grid gap-5 md:grid-cols-2">
          {/* Original ad */}
          <div>
            <p className="text-xs font-medium text-[#71717A]">
              1. Original Reference Ad
            </p>
            <div className="mt-2 overflow-hidden rounded-xl border border-[#18181B]/[0.09] bg-[#FAF9F7]">
              {selectedRef ? (
                <img
                  src={selectedRef.sourceUrl}
                  alt={selectedRef.sourceLabel}
                  className="aspect-[4/5] w-full object-contain"
                />
              ) : (
                <div className="grid aspect-[4/5] place-items-center text-xs text-[#71717A]">
                  Select a reference ad
                </div>
              )}
            </div>
          </div>

          {/* Converted editable blueprint render */}
          <div>
            <p className="text-xs font-medium text-[#71717A]">
              2. BrandForge Editable JSON Render
            </p>
            <div className="mt-2 overflow-hidden rounded-xl border border-[#18181B]/[0.09] bg-[#FAF9F7]">
              {result ? (
                <img
                  src={result.previewDataUrl}
                  alt={result.extraction.name}
                  className="aspect-[4/5] w-full object-contain"
                />
              ) : (
                <div className="grid aspect-[4/5] place-items-center px-6 text-center text-xs text-[#71717A]">
                  {loading
                    ? "Gemini Vision is extracting layers, text slots, and coordinates…"
                    : "Click “Convert to JSON Blueprint” to see the live editable render side-by-side."}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Result details + editor link + raw JSON */}
        {result ? (
          <div className="mt-5 space-y-4 border-t border-[#18181B]/[0.07] pt-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-semibold text-[#18181B]">
                    {result.extraction.name}
                  </h3>
                  <span
                    className={`rounded-md px-2 py-0.5 text-[11px] font-medium ${
                      result.extraction.recommendedMode === "EDITABLE_JSON"
                        ? "bg-[#EAF6EE] text-[#246B45]"
                        : "bg-[#FFF3EF] text-[#EA5837]"
                    }`}
                  >
                    {result.extraction.recommendedMode === "EDITABLE_JSON"
                      ? "Great for Editable JSON"
                      : "Better for AI Recreate"}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-5 text-[#52525B]">
                  {result.extraction.description}
                </p>
                {result.extraction.modeRationale ? (
                  <p className="mt-0.5 text-xs text-[#71717A]">
                    {result.extraction.modeRationale}
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {result.savedTemplate ? (
                  <span className="inline-flex items-center gap-1 rounded-lg bg-[#EAF6EE] px-2.5 py-1.5 text-xs font-medium text-[#246B45]">
                    <Check size={13} />
                    Saved: {result.savedTemplate.templateKey}
                  </span>
                ) : null}

                {result.createdProject ? (
                  <Link
                    href={result.createdProject.editorUrl}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#18181B] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-black"
                  >
                    <Layers size={13} />
                    Open in Creative Editor
                    <ExternalLink size={12} />
                  </Link>
                ) : null}

                <button
                  type="button"
                  onClick={() => setShowJson((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#18181B]/[0.12] bg-[#FAF9F7] px-3 py-1.5 text-xs font-medium text-[#18181B] hover:bg-[#F3F1EC]"
                >
                  <Code2 size={13} />
                  {showJson ? "Hide JSON" : "Inspect JSON"}
                </button>
              </div>
            </div>

            {showJson ? (
              <pre className="max-h-80 overflow-auto rounded-xl border border-[#18181B]/[0.09] bg-[#18181B] p-4 text-[11px] leading-5 text-[#F3F1EC]">
                {JSON.stringify(result.extraction.renderSchema, null, 2)}
              </pre>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}

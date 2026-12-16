"use client";

import { useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  Sparkles,
  TriangleAlert,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export type ImejisWorkspaceAsset = {
  id: string;
  label: string;
  signedUrl: string;
  width: number;
  height: number;
};

type ImejisRenderApiResponse = {
  success?: boolean;
  outputUrl?: string;
  providerTemplateId?: string;
  latencyMs?: number;
  usage?: Record<string, unknown> | null;
  createdProject?: {
    id: string;
    url: string;
    versionId: string;
  } | null;
  error?: string;
  errorCode?: string;
};

export function ImejisTestPlayground({
  testWorkspaceId,
  apiKeyConfigured,
  rendererFlagEnabled,
  brandName,
  primaryColour,
  accentColour,
  assets,
}: {
  testWorkspaceId: string;
  apiKeyConfigured: boolean;
  rendererFlagEnabled: boolean;
  brandName: string;
  primaryColour: string;
  accentColour: string;
  assets: ImejisWorkspaceAsset[];
}) {
  const defaultSlots = JSON.stringify(
    {
      headline: `Fresh from ${brandName}`,
      subheadline: "Crafted with care for our community every day.",
      cta: "Visit us today",
      brand_name: brandName,
      primary_color: primaryColour,
      accent_color: accentColour,
      ...(assets[0] ? { image: assets[0].signedUrl } : {}),
    },
    null,
    2,
  );

  const [templateId, setTemplateId] = useState("");
  const [slotsJson, setSlotsJson] = useState(defaultSlots);
  const [imageFormat, setImageFormat] = useState<"png" | "jpeg" | "webp">(
    "png",
  );
  const [outputFormat, setOutputFormat] = useState<
    "INSTAGRAM_PORTRAIT" | "INSTAGRAM_SQUARE"
  >("INSTAGRAM_PORTRAIT");
  const [postTitle, setPostTitle] = useState("");
  const [postCaption, setPostCaption] = useState("");
  const [loadingMode, setLoadingMode] = useState<
    "preview" | "createPost" | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ImejisRenderApiResponse | null>(null);
  const [copiedAssetId, setCopiedAssetId] = useState<string | null>(null);

  async function runRender(createPost: boolean) {
    setError(null);
    if (!templateId.trim()) {
      setError("Enter an Imejis Design / Template ID first.");
      return;
    }
    let parsedSlots: Record<string, string | number | boolean | null>;
    try {
      const parsed = JSON.parse(slotsJson);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error("Slots must be a JSON object.");
      }
      parsedSlots = parsed as Record<string, string | number | boolean | null>;
    } catch (parseErr) {
      setError(
        parseErr instanceof Error
          ? `Invalid slots JSON: ${parseErr.message}`
          : "Invalid slots JSON.",
      );
      return;
    }

    setLoadingMode(createPost ? "createPost" : "preview");
    try {
      const response = await fetch(
        `/api/admin/testing/${encodeURIComponent(testWorkspaceId)}/imejis/render`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            templateId: templateId.trim(),
            slots: parsedSlots,
            imageFormat,
            outputFormat,
            createPost,
            postTitle: postTitle.trim() || undefined,
            postCaption: postCaption.trim() || undefined,
          }),
        },
      );
      const data = (await response.json()) as ImejisRenderApiResponse;
      if (!response.ok || !data.success) {
        setError(data.error ?? "Imejis render request failed.");
        return;
      }
      setResult(data);
    } catch (fetchErr) {
      setError(
        fetchErr instanceof Error
          ? fetchErr.message
          : "Network error calling Imejis route.",
      );
    } finally {
      setLoadingMode(null);
    }
  }

  function injectAssetUrl(asset: ImejisWorkspaceAsset) {
    try {
      const current = JSON.parse(slotsJson) as Record<string, unknown>;
      current.image = asset.signedUrl;
      setSlotsJson(JSON.stringify(current, null, 2));
      setCopiedAssetId(asset.id);
      setTimeout(() => setCopiedAssetId(null), 1500);
    } catch {
      void navigator.clipboard?.writeText(asset.signedUrl);
      setCopiedAssetId(asset.id);
      setTimeout(() => setCopiedAssetId(null), 1500);
    }
  }

  return (
    <div className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_.9fr]">
      <Card className="p-6">
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              apiKeyConfigured
                ? "bg-[#e7f6ec] text-[#1c6b3a]"
                : "bg-[#fdecea] text-[#a22c29]"
            }`}
          >
            {apiKeyConfigured ? (
              <CheckCircle2 size={14} />
            ) : (
              <TriangleAlert size={14} />
            )}
            IMEJIS_API_KEY: {apiKeyConfigured ? "Configured" : "Missing"}
          </span>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
              rendererFlagEnabled
                ? "bg-[#eee4f5] text-[#75479a]"
                : "bg-[#f2f0eb] text-[#6b665e]"
            }`}
          >
            IMEJIS_RENDERER_ENABLED:{" "}
            {rendererFlagEnabled ? "true" : "false (admin test still works)"}
          </span>
        </div>

        <div className="mt-5 grid gap-4">
          <div>
            <label
              htmlFor="imejis-template-id"
              className="block text-sm font-semibold"
            >
              Imejis Design / Template ID
            </label>
            <input
              id="imejis-template-id"
              type="text"
              value={templateId}
              onChange={(event) => setTemplateId(event.target.value)}
              placeholder="e.g. dsn_abc123... (from your Imejis dashboard)"
              className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cc] bg-white px-3 text-sm"
            />
            <p className="mt-1 text-xs text-[#706b63]">
              Calls <code>POST https://render.imejis.io/v1/:designId</code> with{" "}
              <code>dma-api-key</code> and <code>delivery=hosted</code>.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="imejis-image-format"
                className="block text-sm font-semibold"
              >
                Image format
              </label>
              <select
                id="imejis-image-format"
                value={imageFormat}
                onChange={(event) =>
                  setImageFormat(
                    event.target.value as "png" | "jpeg" | "webp",
                  )
                }
                className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cc] bg-white px-3 text-sm"
              >
                <option value="png">PNG</option>
                <option value="jpeg">JPEG</option>
                <option value="webp">WebP</option>
              </select>
            </div>
            <div>
              <label
                htmlFor="imejis-post-format"
                className="block text-sm font-semibold"
              >
                Saved post format
              </label>
              <select
                id="imejis-post-format"
                value={outputFormat}
                onChange={(event) =>
                  setOutputFormat(
                    event.target.value as
                      | "INSTAGRAM_PORTRAIT"
                      | "INSTAGRAM_SQUARE",
                  )
                }
                className="mt-1.5 h-11 w-full rounded-xl border border-[#d9d4cc] bg-white px-3 text-sm"
              >
                <option value="INSTAGRAM_PORTRAIT">
                  Instagram Portrait (4:5)
                </option>
                <option value="INSTAGRAM_SQUARE">Instagram Square (1:1)</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="imejis-slots-json"
              className="block text-sm font-semibold"
            >
              Dynamic fields / slots (JSON)
            </label>
            <textarea
              id="imejis-slots-json"
              rows={9}
              value={slotsJson}
              onChange={(event) => setSlotsJson(event.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#d9d4cc] bg-white p-3 font-mono text-xs leading-5"
            />
            <p className="mt-1 text-xs text-[#706b63]">
              Keys must match the dynamic field names configured on your Imejis
              design.
            </p>
          </div>

          {assets.length > 0 && (
            <div>
              <p className="text-xs font-semibold uppercase tracking-[.12em] text-[#6a655c]">
                Click a workspace photo to insert its signed URL into{" "}
                <code>slots.image</code>
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {assets.slice(0, 8).map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => injectAssetUrl(asset)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#d9d4cc] bg-[#faf8f4] px-3 py-1.5 text-xs font-medium hover:bg-[#f0ece4]"
                  >
                    <Copy size={12} />
                    {copiedAssetId === asset.id
                      ? "Inserted!"
                      : asset.label.slice(0, 28)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-3 border-t border-[#ece7df] pt-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="imejis-post-title"
                className="block text-xs font-semibold text-[#6a655c]"
              >
                Post title (optional, when saving post)
              </label>
              <input
                id="imejis-post-title"
                type="text"
                value={postTitle}
                onChange={(event) => setPostTitle(event.target.value)}
                placeholder="Defaults to headline"
                className="mt-1 h-10 w-full rounded-xl border border-[#d9d4cc] bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="imejis-post-caption"
                className="block text-xs font-semibold text-[#6a655c]"
              >
                Post caption (optional, when saving post)
              </label>
              <input
                id="imejis-post-caption"
                type="text"
                value={postCaption}
                onChange={(event) => setPostCaption(event.target.value)}
                placeholder="Defaults to headline"
                className="mt-1 h-10 w-full rounded-xl border border-[#d9d4cc] bg-white px-3 text-sm"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-[#f2c6c2] bg-[#fdecea] p-3 text-sm text-[#9c2824]">
              {error}
            </div>
          )}

          <div className="flex flex-wrap gap-3 pt-1">
            <Button
              type="button"
              variant="outline"
              disabled={!apiKeyConfigured || loadingMode !== null}
              onClick={() => void runRender(false)}
            >
              {loadingMode === "preview" ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Sparkles size={16} />
              )}
              Test render only
            </Button>
            <Button
              type="button"
              disabled={!apiKeyConfigured || loadingMode !== null}
              onClick={() => void runRender(true)}
            >
              {loadingMode === "createPost" ? (
                <Loader2 size={16} className="animate-spin" />
              ) : (
                <Sparkles size={16} />
              )}
              Render & create post
            </Button>
          </div>
        </div>
      </Card>

      <Card className="p-6">
        <h2 className="text-lg font-semibold">Render output</h2>
        {!result ? (
          <p className="mt-3 text-sm text-[#706b63]">
            Run a test render to see the live Imejis image, latency, and API
            usage here.
          </p>
        ) : (
          <div className="mt-4 space-y-4">
            {result.outputUrl && (
              <div className="overflow-hidden rounded-2xl border border-[#e4e0d9] bg-[#f7f5f0]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={result.outputUrl}
                  alt="Imejis rendered creative"
                  className="mx-auto max-h-[460px] w-auto object-contain"
                />
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 text-xs text-[#67625a]">
              <span>
                Template: <code>{result.providerTemplateId}</code>
              </span>
              {typeof result.latencyMs === "number" && (
                <span>Latency: {result.latencyMs} ms</span>
              )}
              {result.outputUrl && (
                <a
                  href={result.outputUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#75479a] underline"
                >
                  Open raw URL <ExternalLink size={12} />
                </a>
              )}
            </div>

            {result.createdProject && (
              <div className="rounded-xl border border-[#cce8d5] bg-[#eefaf2] p-4">
                <p className="text-sm font-semibold text-[#1c6b3a]">
                  Post created in this workspace!
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Link
                    href={result.createdProject.url}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#171716] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Open post <ExternalLink size={13} />
                  </Link>
                  <Link
                    href={`/app/projects/${result.createdProject.id}/editor`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#d7d3ca] bg-white px-4 py-2 text-xs font-semibold"
                  >
                    Open in editor
                  </Link>
                </div>
              </div>
            )}

            {result.usage && (
              <pre className="overflow-x-auto rounded-xl bg-[#f7f5f0] p-3 text-xs">
                {JSON.stringify(result.usage, null, 2)}
              </pre>
            )}
          </div>
        )}
      </Card>
    </div>
  );
}

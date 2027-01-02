"use client";

import {Storyboard,type StudioContext} from "./storyboard";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Film,
  History,
  Image as ImageIcon,
  Loader2,
  RotateCcw,
  Sparkles,
  Upload,
  Wand2,
} from "lucide-react";

type CatalogResponse = {
  isAdmin?: boolean;
  imageGenerationModels: Array<{
    key: string;
    label: string;
    purpose: string;
    supportedAspectRatios: string[];
    supportedQualities: string[];
    creditCost: number;
    available: boolean;
  }>;
  imageEditModels: Array<{
    key: string;
    label: string;
    purpose: string;
    creditCost: number;
    available: boolean;
  }>;
  videoGenerationModels: Array<{
    key: string;
    label: string;
    purpose: string;
    supportedModes: string[];
    supportedDurationsSeconds: number[];
    defaultDurationSeconds: number;
    supportedAspectRatios: string[];
    creditCost: number;
    available: boolean;
  }>;
};

type GenerationItem = {
  id: string;
  generation_type: string;
  provider: string;
  model_key: string;
  status: string;
  progress_percent: number;
  prompt: string;
  aspect_ratio: string | null;
  quality: string | null;
  duration_seconds: number | null;
  output_asset_id: string | null;
  credits_charged: number;
  error_message: string | null;
  created_at: string;
  signedUrl: string | null;
};

type EditVersionItem = {
  id: string;
  root_asset_id: string;
  version_number: number;
  asset_id: string;
  edit_instruction: string | null;
  provider: string | null;
  model_key: string | null;
  is_original: boolean;
  is_current: boolean;
  created_at: string;
  signedUrl: string | null;
};

export function AiMediaStudio({studio,startUgc}:{studio?:StudioContext;startUgc?:boolean}={}) {
  const imageRequestKey = useRef<string | null>(null);
  const videoRequestKey = useRef<string | null>(null);
  const [activeTab, setActiveTab] = useState<"images" | "edit" | "video" | "ugc">(
    startUgc ? "ugc" : "images",
  );
  const [catalog, setCatalog] = useState<CatalogResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Model selection is admin-only; regular users are auto-routed server-side.
  const isAdmin = catalog?.isAdmin ?? false;

  // Image Generation state
  const [imgPrompt, setImgPrompt] = useState("");
  const [preferredImgModel, setImgModel] = useState("qwen-image-3");
  const [imgAspect, setImgAspect] = useState("4:5");
  const [imgQuality, setImgQuality] = useState("standard");
  const [imgLoading, setImgLoading] = useState(false);
  const [imgHistory, setImgHistory] = useState<GenerationItem[]>([]);

  // Image Editing state
  const [editSourceAssetId, setEditSourceAssetId] = useState<string>("");
  const [editRootAssetId, setEditRootAssetId] = useState<string>("");
  const [editUploadFile, setEditUploadFile] = useState<File | null>(null);
  const [editInstruction, setEditInstruction] = useState("");
  const [editTaskType, setEditTaskType] = useState("general");
  const [editModel, setEditModel] = useState("");
  const [editQuality, setEditQuality] = useState("standard");
  const [preserveLogos, setPreserveLogos] = useState(true);
  const [editLoading, setEditLoading] = useState(false);
  const [editVersions, setEditVersions] = useState<EditVersionItem[]>([]);

  // Video Generation state
  const [videoMode, setVideoMode] = useState<"image_to_video" | "text_to_video">(
    "image_to_video",
  );
  const [preferredVideoModel, setVideoModel] = useState("veo-3.1-fast");
  const [videoPrompt, setVideoPrompt] = useState("");
  const [preferredVideoAspect, setVideoAspect] = useState("9:16");
  const [preferredVideoDuration, setVideoDuration] = useState(6);
  const [videoSourceAssetId, setVideoSourceAssetId] = useState("");
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoHistory, setVideoHistory] = useState<GenerationItem[]>([]);

  const loadHistory = useCallback(async () => {
    const [catRes, imgRes, vidRes] = await Promise.all([
      fetch("/api/ai-media/catalog"),
      fetch("/api/ai-media/images/history?limit=24"),
      fetch("/api/ai-media/videos/history?limit=20"),
    ]);
    if (catRes.ok) setCatalog(await catRes.json());
    if (imgRes.ok) {
      const data = await imgRes.json();
      setImgHistory(data.generations ?? []);
    }
    if (vidRes.ok) {
      const data = await vidRes.json();
      setVideoHistory(data.generations ?? []);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadHistory().catch(() => setError("Unable to load media history."));
    }, 0);
    return () => clearTimeout(timer);
  }, [loadHistory]);

  const imageChoice = catalog?.imageGenerationModels.find(m => m.available && m.key === preferredImgModel)
    ?? catalog?.imageGenerationModels.find(m => m.available);
  const videoChoice = catalog?.videoGenerationModels.find(m => m.available && m.key === preferredVideoModel)
    ?? catalog?.videoGenerationModels.find(m => m.available);
  const imgModel = imageChoice?.key ?? preferredImgModel;
  const videoModel = videoChoice?.key ?? preferredVideoModel;
  const videoDuration = videoChoice && !videoChoice.supportedDurationsSeconds.includes(preferredVideoDuration)
    ? videoChoice.defaultDurationSeconds : preferredVideoDuration;
  const videoAspect = videoChoice && !videoChoice.supportedAspectRatios.includes(preferredVideoAspect)
    ? videoChoice.supportedAspectRatios[0] ?? "9:16" : preferredVideoAspect;

  useEffect(() => {
    if (![...imgHistory, ...videoHistory].some(item => ["QUEUED", "PROCESSING"].includes(item.status))) return;
    const timer = setInterval(() => { void loadHistory(); }, 5000);
    return () => clearInterval(timer);
  }, [imgHistory, videoHistory, loadHistory]);

  const loadVersions = useCallback(async (rootAssetId: string) => {
    if (!rootAssetId) return;
    const res = await fetch(
      `/api/ai-media/edits/versions?rootAssetId=${encodeURIComponent(rootAssetId)}`,
    );
    if (res.ok) {
      const data = await res.json();
      setEditVersions(data.versions ?? []);
    }
  }, []);

  async function handleGenerateImage(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setImgLoading(true);
    try {
      const res = await fetch("/api/ai-media/images/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelKey: imgModel,
          idempotencyKey: imageRequestKey.current ??= crypto.randomUUID(),
          prompt: imgPrompt,
          aspectRatio: imgAspect,
          quality: imgQuality,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Image generation failed.");
      } else {
        imageRequestKey.current = null;
        setImgPrompt("");
        await loadHistory();
      }
    } finally {
      setImgLoading(false);
    }
  }

  async function handleEditImage(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setEditLoading(true);
    try {
      let res: Response;
      if (editUploadFile) {
        const form = new FormData();
        form.append("file", editUploadFile);
        form.append("instruction", editInstruction);
        form.append("taskType", editTaskType);
        form.append("quality", editQuality);
        form.append("preserveTextAndLogos", String(preserveLogos));
        if (editModel) form.append("modelKey", editModel);
        res = await fetch("/api/ai-media/edits/create", {
          method: "POST",
          body: form,
        });
      } else {
        res = await fetch("/api/ai-media/edits/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sourceAssetId: editSourceAssetId,
            rootAssetId: editRootAssetId || editSourceAssetId,
            instruction: editInstruction,
            taskType: editTaskType,
            quality: editQuality,
            preserveTextAndLogos: preserveLogos,
            ...(editModel ? { modelKey: editModel } : {}),
          }),
        });
      }
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Image editing failed.");
      } else {
        setEditUploadFile(null);
        setEditInstruction("");
        setEditRootAssetId(data.rootAssetId);
        setEditSourceAssetId(data.assetId);
        await loadVersions(data.rootAssetId);
      }
    } finally {
      setEditLoading(false);
    }
  }

  async function handleRevertVersion(versionId: string) {
    if (!editRootAssetId) return;
    setError(null);
    const res = await fetch("/api/ai-media/edits/revert", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ rootAssetId: editRootAssetId, versionId }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.version?.asset_id) {
        setEditSourceAssetId(data.version.asset_id);
      }
      await loadVersions(editRootAssetId);
    }
  }

  async function handleGenerateVideo(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setVideoLoading(true);
    try {
      const res = await fetch("/api/ai-media/videos/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          modelKey: videoModel,
          idempotencyKey: videoRequestKey.current ??= crypto.randomUUID(),
          mode: videoMode,
          prompt: videoPrompt,
          aspectRatio: videoAspect,
          durationSeconds: videoDuration,
          ...(videoMode === "image_to_video" && videoSourceAssetId
            ? { sourceAssetId: videoSourceAssetId }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Video generation failed.");
      } else {
        videoRequestKey.current = null;
        setVideoPrompt("");
        await loadHistory();
      }
    } finally {
      setVideoLoading(false);
    }
  }

  async function handlePollVideo(generationId: string) {
    const res = await fetch(`/api/ai-media/videos/${generationId}`);
    if (res.ok) {
      await loadHistory();
    }
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-[#171716]">
            BrandForge AI Media Studio
          </h1>
          <p className="text-sm text-[#64615a]">
            Generate images, edit visuals with non-destructive version history,
            and create image-to-video or text-to-video clips.
          </p>
        </div>

        <div className="flex gap-2 rounded-full border border-black/10 bg-white p-1">
          <button
            type="button"
            onClick={() => setActiveTab("images")}
            className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold ${
              activeTab === "images"
                ? "bg-[#171716] text-white"
                : "text-[#64615a]"
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" /> Image Generation
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("edit")}
            className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold ${
              activeTab === "edit"
                ? "bg-[#171716] text-white"
                : "text-[#64615a]"
            }`}
          >
            <Wand2 className="h-3.5 w-3.5" /> Image Editing
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("video")}
            className={`flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold ${
              activeTab === "video"
                ? "bg-[#171716] text-white"
                : "text-[#64615a]"
            }`}
          >
            <Film className="h-3.5 w-3.5" /> Video Generation
          </button>
          {studio && <button type="button" aria-pressed={activeTab==="ugc"} className="rounded-full px-4 py-1.5 text-xs font-semibold aria-pressed:bg-black aria-pressed:text-white" onClick={()=>setActiveTab("ugc")}>UGC Studio</button>}
        </div>
      </div>
      {studio && <div hidden={activeTab!=="ugc"}><Storyboard studio={studio} video={catalog?.videoGenerationModels.find(m=>m.key==="ltx-video-modal")} history={videoHistory} refresh={loadHistory}/></div>}

      {error ? (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      ) : null}

      {/* TAB 1: IMAGE GENERATION */}
      {activeTab === "images" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleGenerateImage}
            className="space-y-4 rounded-2xl border border-black/10 bg-white p-5"
          >
            <h2 className="text-base font-semibold">Generate Image</h2>
            <div>
              <label className="text-xs font-medium text-[#64615a]">
                Prompt
              </label>
              <textarea
                required
                rows={4}
                value={imgPrompt}
                onChange={(e) => setImgPrompt(e.target.value)}
                placeholder="Describe the brand image you want to create..."
                className="mt-1 w-full rounded-xl border border-black/15 p-3 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-[#64615a]">
                Model
              </label>
              {isAdmin ? (
                <select
                  value={imgModel}
                  onChange={(e) => setImgModel(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 p-2.5 text-sm"
                >
                  {(catalog?.imageGenerationModels ?? []).map((m) => (
                    <option key={m.key} value={m.key} disabled={!m.available}>
                      {m.label} ({m.creditCost} cr)
                      {!m.available ? " — unavailable" : ""}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="mt-1 rounded-xl border border-black/10 bg-[#faf9f5] px-3 py-2.5 text-sm text-[#64615a]">
                  Auto-selected by BrandForge for the best result.
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-[#64615a]">
                  Aspect Ratio
                </label>
                <select
                  value={imgAspect}
                  onChange={(e) => setImgAspect(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 p-2.5 text-sm"
                >
                  <option value="1:1">Square (1:1)</option>
                  <option value="4:5">Portrait (4:5)</option>
                  <option value="9:16">Vertical (9:16)</option>
                  <option value="16:9">Landscape (16:9)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-[#64615a]">
                  Quality
                </label>
                <select
                  value={imgQuality}
                  onChange={(e) => setImgQuality(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 p-2.5 text-sm"
                >
                  <option value="standard">Standard</option>
                  <option value="high">High</option>
                  <option value="premium">Premium</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={imgLoading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#171716] py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {imgLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {imgLoading ? "Generating..." : "Generate Image"}
            </button>
          </form>

          <div className="rounded-2xl border border-black/10 bg-white p-5 lg:col-span-2">
            <h2 className="text-base font-semibold">Previous Generations</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2 md:grid-cols-3">
              {imgHistory.map((item) => (
                <div
                  key={item.id}
                  className="overflow-hidden rounded-xl border border-black/10 bg-[#faf9f5]"
                >
                  {item.signedUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={item.signedUrl}
                      alt={item.prompt}
                      className="aspect-square w-full object-cover"
                    />
                  ) : (
                    <div className="flex aspect-square items-center justify-center text-xs text-[#64615a]">
                      {item.status}
                    </div>
                  )}
                  <div className="space-y-1 p-3">
                    <p className="line-clamp-2 text-xs text-[#171716]">
                      {item.prompt}
                    </p>
                    <p className="text-[11px] text-[#64615a]">
                      {item.model_key} · {item.aspect_ratio ?? "1:1"} ·{" "}
                      {item.credits_charged} cr
                    </p>
                    {item.output_asset_id ? (
                      <div className="flex gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditSourceAssetId(item.output_asset_id!);
                            setEditRootAssetId(item.output_asset_id!);
                            setActiveTab("edit");
                            void loadVersions(item.output_asset_id!);
                          }}
                          className="text-[11px] font-semibold text-[#171716] underline"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setVideoSourceAssetId(item.output_asset_id!);
                            setVideoMode("image_to_video");
                            setActiveTab("video");
                          }}
                          className="text-[11px] font-semibold text-[#171716] underline"
                        >
                          Animate
                        </button>
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
              {imgHistory.length === 0 ? (
                <p className="col-span-full text-sm text-[#64615a]">
                  No generated images yet.
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 2: IMAGE EDITING & VERSION HISTORY */}
      {activeTab === "edit" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleEditImage}
            className="space-y-4 rounded-2xl border border-black/10 bg-white p-5"
          >
            <h2 className="text-base font-semibold">Edit Image</h2>
            <div>
              <label className="text-xs font-medium text-[#64615a]">
                Upload a new image or select an existing generated image
              </label>
              <label className="mt-1 flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-black/20 p-3 text-xs text-[#64615a] hover:bg-black/5">
                <Upload className="h-4 w-4" />
                {editUploadFile
                  ? editUploadFile.name
                  : "Upload PNG / JPEG / WebP"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0] ?? null;
                    setEditUploadFile(file);
                  }}
                />
              </label>
              {editSourceAssetId && !editUploadFile ? (
                <p className="mt-1 text-[11px] text-[#64615a]">
                  Selected asset: {editSourceAssetId.slice(0, 8)}…
                </p>
              ) : null}
            </div>

            <div>
              <label className="text-xs font-medium text-[#64615a]">
                Editing Instructions
              </label>
              <textarea
                required
                rows={3}
                value={editInstruction}
                onChange={(e) => setEditInstruction(e.target.value)}
                placeholder="e.g. Change background to warm marble countertop, improve soft daylight..."
                className="mt-1 w-full rounded-xl border border-black/15 p-3 text-sm"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-[#64615a]">
                  Edit Task
                </label>
                <select
                  value={editTaskType}
                  onChange={(e) => setEditTaskType(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 p-2 text-xs"
                >
                  <option value="general">General Edit</option>
                  <option value="background_change">Change Background</option>
                  <option value="product_replace">Replace Product</option>
                  <option value="object_removal">Remove Object</option>
                  <option value="object_addition">Add Object</option>
                  <option value="color_change">Change Colours</option>
                  <option value="lighting_improvement">Improve Lighting</option>
                  <option value="style_transfer">Change Visual Style</option>
                  <option value="text_logo_preserving">
                    Preserve Text &amp; Logos
                  </option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-[#64615a]">
                  Quality
                </label>
                <select
                  value={editQuality}
                  onChange={(e) => setEditQuality(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 p-2 text-xs"
                >
                  <option value="standard">Standard</option>
                  <option value="high">High</option>
                  <option value="premium">Premium</option>
                </select>
              </div>
            </div>

            {isAdmin ? (
              <div>
                <label className="text-xs font-medium text-[#64615a]">
                  Model (optional — auto-selected by task &amp; quality)
                </label>
                <select
                  value={editModel}
                  onChange={(e) => setEditModel(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 p-2 text-xs"
                >
                  <option value="">Auto-select best model</option>
                  {(catalog?.imageEditModels ?? []).map((m) => (
                    <option key={m.key} value={m.key} disabled={!m.available}>
                      {m.label} ({m.creditCost} cr)
                      {!m.available ? " — unavailable" : ""}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <label className="flex items-center gap-2 text-xs text-[#171716]">
              <input
                type="checkbox"
                checked={preserveLogos}
                onChange={(e) => setPreserveLogos(e.target.checked)}
              />
              Preserve existing text, logos &amp; branding
            </label>

            <button
              type="submit"
              disabled={editLoading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#171716] py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {editLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Wand2 className="h-4 w-4" />
              )}
              {editLoading ? "Applying Edit..." : "Create New Edited Version"}
            </button>
          </form>

          <div className="rounded-2xl border border-black/10 bg-white p-5 lg:col-span-2">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4" />
              <h2 className="text-base font-semibold">
                Version History (Original Never Overwritten)
              </h2>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {editVersions.map((ver) => (
                <div
                  key={ver.id}
                  className={`overflow-hidden rounded-xl border p-3 ${
                    ver.is_current
                      ? "border-[#171716] bg-[#faf9f5]"
                      : "border-black/10 bg-white"
                  }`}
                >
                  {ver.signedUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={ver.signedUrl}
                      alt={ver.edit_instruction ?? `Version ${ver.version_number}`}
                      className="aspect-square w-full rounded-lg object-cover"
                    />
                  ) : null}
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold">
                        {ver.is_original
                          ? "Original (v0)"
                          : `Version ${ver.version_number}`}
                        {ver.is_current ? " · Current" : ""}
                      </p>
                      <p className="text-[11px] text-[#64615a]">
                        {ver.edit_instruction ?? "Original image"}
                      </p>
                    </div>
                    {!ver.is_current ? (
                      <button
                        type="button"
                        onClick={() => void handleRevertVersion(ver.id)}
                        className="flex items-center gap-1 rounded-lg border border-black/15 px-2.5 py-1 text-xs font-medium hover:bg-black/5"
                      >
                        <RotateCcw className="h-3 w-3" /> Revert
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
              {editVersions.length === 0 ? (
                <p className="col-span-full text-sm text-[#64615a]">
                  Upload an image or click &ldquo;Edit&rdquo; on any generated
                  image to start a versioned editing session.
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}

      {/* TAB 3: VIDEO GENERATION */}
      {activeTab === "video" ? (
        <div className="grid gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleGenerateVideo}
            className="space-y-4 rounded-2xl border border-black/10 bg-white p-5"
          >
            <h2 className="text-base font-semibold">Generate Video</h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setVideoMode("image_to_video")}
                className={`rounded-lg py-2 text-xs font-semibold ${
                  videoMode === "image_to_video"
                    ? "bg-[#171716] text-white"
                    : "border border-black/15 text-[#64615a]"
                }`}
              >
                Image-to-Video
              </button>
              <button
                type="button"
                onClick={() => setVideoMode("text_to_video")}
                className={`rounded-lg py-2 text-xs font-semibold ${
                  videoMode === "text_to_video"
                    ? "bg-[#171716] text-white"
                    : "border border-black/15 text-[#64615a]"
                }`}
              >
                Text-to-Video
              </button>
            </div>

            {videoMode === "image_to_video" ? (
              <div>
                <label className="text-xs font-medium text-[#64615a]">
                  Source Image
                </label>
                <select
                  required
                  value={videoSourceAssetId}
                  onChange={(e) => setVideoSourceAssetId(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 p-2.5 text-xs"
                >
                  <option value="">Select a generated image...</option>
                  {imgHistory
                    .filter((i) => i.output_asset_id)
                    .map((i) => (
                      <option key={i.id} value={i.output_asset_id!}>
                        {i.prompt.slice(0, 50)} ({i.model_key})
                      </option>
                    ))}
                </select>
              </div>
            ) : null}

            <div>
              <label className="text-xs font-medium text-[#64615a]">
                {videoMode === "image_to_video"
                  ? "Animation Direction"
                  : "Scene Description"}
              </label>
              <textarea
                required
                rows={3}
                value={videoPrompt}
                onChange={(e) => setVideoPrompt(e.target.value)}
                placeholder={
                  videoMode === "image_to_video"
                    ? "Describe the camera motion and animation..."
                    : "Describe the scene you want to generate..."
                }
                className="mt-1 w-full rounded-xl border border-black/15 p-3 text-sm"
              />
            </div>

            <div>
              <label className="text-xs font-medium text-[#64615a]">
                Video Model
              </label>
              {isAdmin ? (
                <select
                  value={videoModel}
                  onChange={(e) => setVideoModel(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 p-2.5 text-xs"
                >
                  {(catalog?.videoGenerationModels ?? []).map((m) => (
                    <option key={m.key} value={m.key} disabled={!m.available}>
                      {m.label} ({m.creditCost} cr)
                      {!m.available ? " — unavailable" : ""}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="mt-1 rounded-xl border border-black/10 bg-[#faf9f5] px-3 py-2 text-xs text-[#64615a]">
                  Auto-selected by BrandForge for the best result.
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-[#64615a]">
                  Aspect Ratio
                </label>
                <select
                  value={videoAspect}
                  onChange={(e) => setVideoAspect(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-black/15 p-2 text-xs"
                >
                  <option value="9:16">Vertical (9:16)</option>
                  <option value="16:9">Landscape (16:9)</option>
                  <option value="1:1">Square (1:1)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-[#64615a]">
                  Duration
                </label>
                <select
                  value={videoDuration}
                  onChange={(e) => setVideoDuration(Number(e.target.value))}
                  className="mt-1 w-full rounded-xl border border-black/15 p-2 text-xs"
                >
                  <option value={4}>4 seconds</option>
                  <option value={5}>5 seconds</option>
                  <option value={6}>6 seconds</option>
                  <option value={8}>8 seconds</option>
                  <option value={10}>10 seconds</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={videoLoading}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#171716] py-2.5 text-sm font-semibold text-white disabled:opacity-50"
            >
              {videoLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Film className="h-4 w-4" />
              )}
              {videoLoading ? "Submitting..." : "Generate Video"}
            </button>
          </form>

          <div className="rounded-2xl border border-black/10 bg-white p-5 lg:col-span-2">
            <h2 className="text-base font-semibold">Video Generations</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {videoHistory.map((vid) => (
                <div
                  key={vid.id}
                  className="overflow-hidden rounded-xl border border-black/10 bg-[#faf9f5] p-3"
                >
                  {vid.signedUrl ? (
                    <video
                      src={vid.signedUrl}
                      controls
                      className="aspect-video w-full rounded-lg bg-black"
                    />
                  ) : (
                    <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded-lg bg-black/5 text-xs text-[#64615a]">
                      <span className="font-semibold">
                        {vid.status} ({vid.progress_percent}%)
                      </span>
                      {vid.status === "PROCESSING" ||
                      vid.status === "QUEUED" ? (
                        <button
                          type="button"
                          onClick={() => void handlePollVideo(vid.id)}
                          className="rounded-lg border border-black/15 bg-white px-3 py-1 text-xs font-medium text-[#171716]"
                        >
                          Refresh Status
                        </button>
                      ) : null}
                      {vid.error_message ? (
                        <span className="px-3 text-center text-red-600">
                          {vid.error_message}
                        </span>
                      ) : null}
                    </div>
                  )}
                  <div className="mt-2 space-y-1">
                    <p className="line-clamp-2 text-xs text-[#171716]">
                      {vid.prompt}
                    </p>
                    <div className="flex items-center justify-between text-[11px] text-[#64615a]">
                      <span>
                        {vid.model_key} · {vid.duration_seconds ?? 5}s ·{" "}
                        {vid.credits_charged} cr
                      </span>
                      {vid.signedUrl ? (
                        <a
                          href={vid.signedUrl}
                          download={`brandforge-${vid.id}.mp4`}
                          className="font-semibold text-[#171716] underline"
                        >
                          Download MP4
                        </a>
                      ) : null}
                    </div>
                  </div>
                </div>
              ))}
              {videoHistory.length === 0 ? (
                <p className="col-span-full text-sm text-[#64615a]">
                  No video generations yet.
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

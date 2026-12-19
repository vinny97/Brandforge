export const ADMIN_IMAGE_MODEL_OPTIONS = [
  { value: "ai-media:qwen-image-modal:modal", label: "Qwen Image · Modal GPU", group: "GPU" },
  {
    value: "auto",
    label: "Default (Production routing)",
    group: "Default",
  },
  {
    value: "ai-media:riverflow-v2.5-fast:openrouter",
    label: "Riverflow v2.5 Fast · Primary production (OpenRouter)",
    group: "OpenRouter (AI Media)",
  },
  {
    value: "ai-media:flux-3-1-image:openrouter",
    label: "FLUX 3.1 Image · Cheap draft (OpenRouter)",
    group: "OpenRouter (AI Media)",
  },
  {
    value: "ai-media:recraft-v4.1-flash-v2:openrouter",
    label: "Recraft v4.1 Flash v2 · Graphic/offer (OpenRouter)",
    group: "OpenRouter (AI Media)",
  },
  {
    value: "ai-media:seedream-5-0-flash:openrouter",
    label: "Seedream 5.0 Flash · Edit fallback (OpenRouter)",
    group: "OpenRouter (AI Media)",
  },
  {
    value: "ai-media:qwen-image-3-pro:openrouter",
    label: "Qwen Image 3 Pro · Premium text/detail (OpenRouter)",
    group: "OpenRouter (AI Media)",
  },
  {
    value: "ai-media:qwen-image-3:qwen-cloud",
    label: "Qwen Image 3 · Qwen Cloud",
    group: "Qwen / AI Media",
  },
  {
    value: "ai-media:qwen-image-3:openrouter",
    label: "Qwen Image 3 · OpenRouter",
    group: "Qwen / AI Media",
  },
  {
    value: "ai-media:qwen-image-3-pro:qwen-cloud",
    label: "Qwen Image 3 Pro · Qwen Cloud",
    group: "Qwen / AI Media",
  },
  {
    value: "ai-media:qwen-image-2.1-turbo:openrouter",
    label: "Qwen Image 2.1 Turbo · OpenRouter",
    group: "Qwen / AI Media",
  },
  {
    value: "ai-media:seedream-4.0-t2i:runpod",
    label: "Seedream 4.0 T2I · RunPod",
    group: "RunPod",
  },
  {
    value: "openrouter:sourceful/riverflow-v2.5-fast",
    label: "Riverflow v2.5 Fast · OpenRouter",
    group: "OpenRouter Riverflow",
  },
  {
    value: "openrouter:sourceful/riverflow-v2.5-pro",
    label: "Riverflow v2.5 Pro · OpenRouter",
    group: "OpenRouter Riverflow",
  },
  {
    value: "openrouter:sourceful/riverflow-v2-fast",
    label: "Riverflow v2 Fast · OpenRouter",
    group: "OpenRouter Riverflow",
  },
  {
    value: "openrouter:sourceful/riverflow-v2-pro",
    label: "Riverflow v2 Pro · OpenRouter",
    group: "OpenRouter Riverflow",
  },
  {
    value: "openai",
    label: "OpenAI (GPT Image)",
    group: "Direct",
  },
  {
    value: "gemini",
    label: "Google Gemini (Image)",
    group: "Direct",
  },
] as const;

export type AdminImageModelOption =
  (typeof ADMIN_IMAGE_MODEL_OPTIONS)[number]["value"];

export const ADMIN_VIDEO_MODEL_OPTIONS = [
  {
    value: "auto",
    label: "Default (Runway Standard)",
    group: "Default",
  },
  {
    value: "runway:STANDARD",
    label: "Runway Gen-4 Turbo · Standard",
    group: "Runway",
  },
  {
    value: "runway:BETTER",
    label: "Runway Gen-4 · Better",
    group: "Runway",
  },
  {
    value: "ai-media:veo-3.1-lite",
    label: "Google Veo 3.1 Lite",
    group: "Google Veo",
  },
  {
    value: "ai-media:veo-3.1-fast",
    label: "Google Veo 3.1 Fast",
    group: "Google Veo",
  },
  {
    value: "ai-media:veo-3.1-standard",
    label: "Google Veo 3.1 Standard",
    group: "Google Veo",
  },
  {
    value: "ai-media:minimax-hailuo-02",
    label: "MiniMax Hailuo 02 · RunPod",
    group: "RunPod Video",
  },
  {
    value: "ai-media:wan-2.2",
    label: "Wan 2.2 · RunPod",
    group: "RunPod Video",
  },
  {
    value: "ai-media:wan-2.5",
    label: "Wan 2.5 · RunPod",
    group: "RunPod Video",
  },
  {
    value: "ai-media:wan-2.6",
    label: "Wan 2.6 · RunPod",
    group: "RunPod Video",
  },
  {
    value: "ai-media:seedance-1.5-pro",
    label: "Seedance 1.5 Pro · RunPod",
    group: "RunPod Video",
  },
] as const;

export type AdminVideoModelOption =
  (typeof ADMIN_VIDEO_MODEL_OPTIONS)[number]["value"];

export function isValidAdminImageModel(
  value: string,
): value is AdminImageModelOption {
  return ADMIN_IMAGE_MODEL_OPTIONS.some((option) => option.value === value);
}

export function isValidAdminVideoModel(
  value: string,
): value is AdminVideoModelOption {
  return ADMIN_VIDEO_MODEL_OPTIONS.some((option) => option.value === value);
}

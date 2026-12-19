/** Contracts verified against the existing deployment sources; never constructs URLs. */
export const GPU_MODELS = {
  "qwen-image-modal": {
    kind: "image",
    app: "brandforge-qwen-image",
    className: "QwenImage",
    model: "Qwen/Qwen-Image",
    urlEnv: "MODAL_QWEN_IMAGE_URL",
    gpu: "H100",
    promptLimit: 2000,
    http: true,
  },
  "ltx-video-modal": {
    kind: "video",
    app: "brandforge-ltx-video",
    className: "LtxVideo",
    model: "Lightricks/LTX-Video",
    urlEnv: "MODAL_LTX_VIDEO_URL",
    gpu: "H100",
    promptLimit: 1000,
    http: true,
  },
  "wan-i2v-modal": {
    kind: "video",
    app: "brandforge-wan-i2v",
    className: "WanImageToVideo",
    model: "Wan-AI/Wan2.2-TI2V-5B-Diffusers",
    urlEnv: "MODAL_WAN_I2V_URL",
    gpu: "A100-80GB",
    promptLimit: 2000,
    http: true,
  },
  "wan-a14b-modal": {
    kind: "video",
    app: "brandforge-wan-a14b-i2v",
    className: "WanA14BImageToVideo",
    model: "Wan-AI/Wan2.2-I2V-A14B-Diffusers",
    urlEnv: "MODAL_WAN_A14B_URL",
    gpu: "H200",
    promptLimit: 2000,
    http: true,
  },
  // The local FP8 source is a retry experiment with no HTTP function. Do not enable by guessing.
  "wan-a14b-fp8-modal": {
    kind: "video",
    app: "brandforge-wan-a14b-i2v-fp8",
    className: "WanA14BFP8ImageToVideo",
    model: "Wan-AI/Wan2.2-I2V-A14B-Diffusers",
    urlEnv: "MODAL_WAN_A14B_FP8_URL",
    gpu: "H200",
    promptLimit: 2000,
    http: false,
  },
} as const;
export type GpuModelKey = keyof typeof GPU_MODELS;
export const isGpuModel = (key: string): key is GpuModelKey =>
  Object.hasOwn(GPU_MODELS, key);

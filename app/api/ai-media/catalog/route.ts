import { gpuConfigured } from "@/lib/gpu/service";
import { isGpuModel } from "@/lib/gpu/registry";
import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { isInternalAdminEmail } from "@/lib/brandforge/page-context";
import { creditCost } from "@/lib/billing/credit-costs";
import { getServerEnvironment } from "@/lib/config/env";
import {
  IMAGE_EDIT_MODELS,
  IMAGE_GENERATION_MODELS,
  VIDEO_GENERATION_MODELS,
} from "@/lib/ai-media/models";

export async function GET() {
  const user = await requireUser();
  const env = getServerEnvironment();

  const providerStatus = {
    "qwen-cloud": Boolean(env.QWEN_CLOUD_API_KEY),
    openrouter: Boolean(env.OPENROUTER_API_KEY),
    modal: gpuConfigured("qwen-image-modal"),
    ideogram:
      Boolean(env.IDEOGRAM_API_KEY) &&
      env.IDEOGRAM_COMMERCIAL_LICENSE_APPROVED === "true",
    google: Boolean(env.GOOGLE_API_KEY || env.GEMINI_API_KEY),
    "google-veo": Boolean(
      env.GOOGLE_VEO_API_KEY || env.GOOGLE_API_KEY || env.GEMINI_API_KEY,
    ),
  };

  return NextResponse.json({
    isAdmin: isInternalAdminEmail(user.email),
    providers: providerStatus,
    imageGenerationModels: Object.values(IMAGE_GENERATION_MODELS).map(
      (model) => ({
        ...model,
        creditCost: creditCost(model.creditAction),
        available:
          isGpuModel(model.key) ? gpuConfigured(model.key) : model.key === "qwen-image-3-pro"
            ? providerStatus["qwen-cloud"] &&
              env.QWEN_IMAGE_3_PRO_ENABLED === "true"
            : model.supportedProviders.some((p) => providerStatus[p]),
      }),
    ),
    imageEditModels: Object.values(IMAGE_EDIT_MODELS).map((model) => ({
      ...model,
      creditCost: creditCost(model.creditAction),
      available: providerStatus[model.provider],
    })),
    videoGenerationModels: Object.values(VIDEO_GENERATION_MODELS).map(
      (model) => ({
        ...model,
        creditCost: creditCost(model.creditAction),
        available: isGpuModel(model.key) ? gpuConfigured(model.key) : providerStatus[model.provider],
      }),
    ),
  });
}

import "server-only";

import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import type { SupabaseClient } from "@supabase/supabase-js";
import { generateGpuMedia, gpuConfigured } from "@/lib/gpu/service";

const execFileAsync = promisify(execFile);

type VideoQaResult = {
  pass: boolean;
  score: number;
  reason: string;
};

async function extractMidFramePng(videoBytes: Uint8Array): Promise<Buffer | null> {
  const dir = await mkdtemp(path.join(tmpdir(), "bf-video-qa-"));
  const mp4Path = path.join(dir, "clip.mp4");
  const framePath = path.join(dir, "frame.png");
  try {
    await writeFile(mp4Path, videoBytes);
    await execFileAsync(
      "ffmpeg",
      [
        "-y",
        "-ss",
        "00:00:01.5",
        "-i",
        mp4Path,
        "-frames:v",
        "1",
        "-q:v",
        "2",
        framePath,
      ],
      { timeout: 15_000 },
    );
    return await readFile(framePath);
  } catch {
    return null;
  } finally {
    await rm(dir, { recursive: true, force: true }).catch(() => {});
  }
}

async function evaluateVideoFrameWithAi(input: {
  framePng: Buffer;
  brandName: string;
  apiKey: string;
}): Promise<VideoQaResult> {
  const dataUri = `data:image/png;base64,${input.framePng.toString("base64")}`;
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${input.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: "openai/gpt-4o-mini",
      temperature: 0,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content:
            'You are a strict creative QA director reviewing a single frame from a short AI-generated marketing video for a small business. Reject any clip with warped/garbled text, distorted faces or hands, melted objects, heavy blur, or obvious AI artifacts. Return JSON only: {"pass": boolean, "score": number (1-10), "reason": string}. Pass ONLY if score >= 7 and it looks clean enough to show a real business owner.',
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `Evaluate this video frame for ${input.brandName}. Should we show this AI motion reel to the customer during onboarding?`,
            },
            {
              type: "image_url",
              image_url: { url: dataUri },
            },
          ],
        },
      ],
    }),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    return { pass: false, score: 0, reason: `QA HTTP ${response.status}` };
  }
  const body = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const raw = body.choices?.[0]?.message?.content;
  if (!raw) return { pass: false, score: 0, reason: "Empty QA response" };
  try {
    const parsed = JSON.parse(raw) as Partial<VideoQaResult>;
    const score = typeof parsed.score === "number" ? parsed.score : 0;
    const pass = Boolean(parsed.pass) && score >= 7;
    return {
      pass,
      score,
      reason: typeof parsed.reason === "string" ? parsed.reason : "Reviewed",
    };
  } catch {
    return { pass: false, score: 0, reason: "Invalid QA JSON" };
  }
}

/**
 * Generates a bonus AI Motion Reel from the customer's best real photo using
 * Modal GPU (wan-i2v-modal), then runs an AI vision quality check on a mid-frame.
 * Only attaches to the onboarding preview if it passes QA (score >= 7).
 * Strictly non-blocking: failures or rejected videos silently fall back to the 3 posts.
 */
export async function tryGenerateBonusOnboardingGpuReel(input: {
  database: SupabaseClient;
  workspaceId: string;
  brandId: string;
  userId: string;
  brandName: string;
  industry?: string | null;
  sourceAssetId: string;
  headline: string;
  caption?: string | null;
}): Promise<{ added: boolean; reason: string }> {
  const openRouterKey = process.env.OPENROUTER_API_KEY?.trim();
  if (!openRouterKey || !gpuConfigured("wan-i2v-modal")) {
    return { added: false, reason: "gpu_or_qa_not_configured" };
  }

  // Find active onboarding preview batch and ensure we don't duplicate a bonus reel
  const { data: batch } = await input.database
    .from("onboarding_preview_batches")
    .select("id")
    .eq("brand_id", input.brandId)
    .eq("version", 1)
    .maybeSingle();
  if (!batch?.id) return { added: false, reason: "no_preview_batch" };

  const { data: existing } = await input.database
    .from("onboarding_preview_items")
    .select("id")
    .eq("batch_id", batch.id)
    .eq("format", "SHORT_REEL")
    .limit(1)
    .maybeSingle();
  if (existing?.id) return { added: false, reason: "bonus_reel_already_exists" };

  try {
    const prompt = [
      `Subtle, natural cinematic slow-motion camera movement showcasing ${input.brandName}`,
      input.industry ? `(${input.industry})` : "",
      "Preserve the exact real scene, lighting, and details from the reference photo with gentle atmospheric motion. No text overlays, no warped objects.",
    ]
      .filter(Boolean)
      .join(" ");

    const gpuResult = await generateGpuMedia(
      {
        workspaceId: input.workspaceId,
        brandId: input.brandId,
        userId: input.userId,
        modelKey: "wan-i2v-modal",
        sourceAssetId: input.sourceAssetId,
        aspectRatio: "9:16",
        durationSeconds: 4,
        prompt,
        idempotencyKey: `onboarding-bonus-reel:${batch.id}`,
        includeBrandContext: false,
      },
      false,
    );

    if (!gpuResult.bytes?.byteLength || !gpuResult.assetId) {
      return { added: false, reason: "empty_gpu_video" };
    }

    const midFrame = await extractMidFramePng(gpuResult.bytes);
    if (!midFrame) {
      return { added: false, reason: "frame_extraction_failed" };
    }

    const qa = await evaluateVideoFrameWithAi({
      framePng: midFrame,
      brandName: input.brandName,
      apiKey: openRouterKey,
    });
    if (!qa.pass) {
      console.info("[onboarding-bonus-reel] Skipped after AI QA", {
        brandId: input.brandId,
        score: qa.score,
        reason: qa.reason,
      });
      return { added: false, reason: `qa_rejected:${qa.score}:${qa.reason}` };
    }

    const projectId = randomUUID();
    const versionId = randomUUID();
    await input.database.from("creative_projects").insert({
      id: projectId,
      workspace_id: input.workspaceId,
      brand_id: input.brandId,
      title: `Motion Reel: ${input.brandName}`,
      output_format: "INSTAGRAM_STORY",
      platform: "INSTAGRAM",
      status: "READY",
      current_version_id: versionId,
      created_by_user_id: input.userId,
    });

    await input.database.from("creative_versions").insert({
      id: versionId,
      project_id: projectId,
      version_number: 1,
      change_type: "INITIAL",
      template_key: "gpu_i2v_reel",
      headline: input.headline,
      caption: input.caption ?? `${input.brandName} — brought to life with subtle motion.`,
      call_to_action: "Book now",
      hashtags: [],
      creative_brief: {
        provider: "modal",
        model: "wan-i2v-modal",
        qaScore: qa.score,
        qaReason: qa.reason,
      },
      final_asset_id: gpuResult.assetId,
      output_asset_ids: [gpuResult.assetId],
      source_image_asset_id: input.sourceAssetId,
      generation_provider: "modal-wan-i2v",
      created_by_user_id: input.userId,
    });

    await input.database.from("onboarding_preview_items").insert({
      id: randomUUID(),
      batch_id: batch.id,
      project_id: projectId,
      platform: "INSTAGRAM",
      format: "SHORT_REEL",
      objective: "AWARENESS",
      content_pillar: "AI Motion Reel",
      topic: `Animated showcase for ${input.brandName}`,
      headline: input.headline,
      caption:
        input.caption ??
        `Bringing ${input.brandName} to life — turned from your real photo into a short-form Reel.`,
      cta: "Learn more",
      rationale:
        "Generated from your real business photo and quality-checked by AI so it looks crisp and natural.",
      recommended_day: 4,
      access_state: "FREE_PREVIEW",
      generation_status: "MEDIA_READY",
      visual_treatment_label: "AI Motion Reel",
      final_asset_id: gpuResult.assetId,
    });

    console.info("[onboarding-bonus-reel] QA passed and attached to onboarding preview", {
      brandId: input.brandId,
      score: qa.score,
      assetId: gpuResult.assetId,
    });
    return { added: true, reason: `qa_passed:${qa.score}` };
  } catch (error) {
    console.warn("[onboarding-bonus-reel] Skipped due to error", {
      brandId: input.brandId,
      message: error instanceof Error ? error.message : "unknown",
    });
    return { added: false, reason: "error" };
  }
}

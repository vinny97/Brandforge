"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth/require-user";
import {
  completeOwnMediaPost as completeOwnMediaPostForUser,
  createPostFromAiReel,
  discardOwnMediaUpload as discardOwnMediaUploadForUser,
  prepareOwnMediaUpload as prepareOwnMediaUploadForUser,
} from "@/lib/content/own-media-service";
import { publishSocialPost } from "@/lib/social/instagram-publisher";

function ownMediaErrorMessage(error: unknown) {
  const message = error instanceof Error ? error.message : "";
  const safePrefixes = [
    "Choose ",
    "Use a ",
    "Caption must ",
    "TikTok direct posts ",
    "This video ",
    "This image ",
    "Connect an active ",
    "Wait for ",
    "The uploaded ",
    "The image dimensions ",
    "BrandForge could not prepare ",
  ];
  return safePrefixes.some((prefix) => message.startsWith(prefix))
    ? message
    : "BrandForge could not save that media. Please try again.";
}

const prepareUploadSchema = z.strictObject({
  brandId: z.string().uuid(),
  fileName: z.string().trim().min(1).max(180),
  mimeType: z.string().trim().min(3).max(100),
  size: z.number().int().positive(),
});

const completePostSchema = z.strictObject({
  assetId: z.string().uuid(),
  brandId: z.string().uuid(),
  platform: z.enum(["INSTAGRAM", "TIKTOK"]),
  title: z.string().trim().max(90),
  caption: z.string().trim().min(1).max(2200),
  hashtags: z.string().max(1000),
  scheduledFor: z.string().max(40).optional(),
  intent: z.enum(["DRAFT", "SCHEDULE", "PUBLISH_NOW"]),
});

export async function prepareOwnMediaUpload(
  rawInput: z.input<typeof prepareUploadSchema>,
) {
  try {
    const input = prepareUploadSchema.parse(rawInput);
    const user = await requireUser();
    const upload = await prepareOwnMediaUploadForUser({
      userId: user.id,
      ...input,
    });
    return { ok: true as const, upload };
  } catch (error) {
    return { ok: false as const, error: ownMediaErrorMessage(error) };
  }
}

export async function completeOwnMediaPost(
  rawInput: z.input<typeof completePostSchema>,
) {
  try {
    const input = completePostSchema.parse(rawInput);
    const user = await requireUser();
    const post = await completeOwnMediaPostForUser({
      userId: user.id,
      ...input,
      scheduledFor: input.scheduledFor || undefined,
    });
    if (post.publishNow) await publishSocialPost(post.postId);
    revalidatePath("/app");
    revalidatePath("/app/calendar");
    revalidatePath("/app/library");
    revalidatePath(`/app/projects/${post.projectId}`);
    return { ok: true as const, post };
  } catch (error) {
    return { ok: false as const, error: ownMediaErrorMessage(error) };
  }
}

export async function discardOwnMediaUpload(rawInput: {
  assetId: string;
  brandId: string;
}) {
  const input = z
    .strictObject({ assetId: z.string().uuid(), brandId: z.string().uuid() })
    .parse(rawInput);
  const user = await requireUser();
  return discardOwnMediaUploadForUser({ userId: user.id, ...input });
}

export async function postAiReel(projectId: string, videoJobId: string) {
  const user = await requireUser();
  const result = await createPostFromAiReel({
    userId: user.id,
    sourceProjectId: projectId,
    videoJobId,
  });
  redirect(`/app/projects/${result.projectId}?post=reel-ready#publishing`);
}

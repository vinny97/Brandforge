"use server";

import { redirect } from "next/navigation";

import { requireUser } from "@/lib/auth/require-user";
import { createOwnMediaPost } from "@/lib/content/own-media-service";
import { createPostFromAiReel } from "@/lib/content/own-media-service";
import { publishSocialPost } from "@/lib/social/instagram-publisher";

function safeReturnPath(value: string) {
  return value.startsWith("/app/") ? value : "/app/library";
}

export async function saveOwnMediaPost(formData: FormData) {
  const user = await requireUser();
  const file = formData.get("file");
  if (!(file instanceof File)) throw new Error("Choose a photo or video to upload.");
  const result = await createOwnMediaPost({
    userId: user.id,
    brandId: String(formData.get("brandId") ?? ""),
    platform: String(formData.get("platform") ?? "INSTAGRAM"),
    title: String(formData.get("title") ?? ""),
    caption: String(formData.get("caption") ?? ""),
    hashtags: String(formData.get("hashtags") ?? ""),
    scheduledFor: String(formData.get("scheduledFor") ?? "") || undefined,
    intent: String(formData.get("intent") ?? "DRAFT"),
    file,
  });
  if (result.publishNow) await publishSocialPost(result.postId);
  const returnTo = safeReturnPath(String(formData.get("returnTo") ?? ""));
  redirect(`${returnTo}${returnTo.includes("?") ? "&" : "?"}ownPost=created`);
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

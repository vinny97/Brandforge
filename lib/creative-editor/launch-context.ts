import { z } from "zod";

export const creativeEditorLaunchSources = [
  "QUICK_CREATE",
  "PROJECT",
  "POST",
  "CALENDAR",
  "APPROVAL",
  "CAMPAIGN",
  "LIBRARY",
] as const;

export const creativeEditorLaunchContextSchema = z
  .object({
    source: z.enum(creativeEditorLaunchSources),
    projectId: z.string().uuid(),
    creativeVersionId: z.string().uuid().optional(),
    postId: z.string().uuid().optional(),
    campaignItemId: z.string().uuid().optional(),
    returnPath: z.string().min(1).max(2_000),
  })
  .strict()
  .superRefine((context, issue) => {
    if (
      ["POST", "CALENDAR", "APPROVAL"].includes(context.source) &&
      !context.postId
    )
      issue.addIssue({
        code: "custom",
        message: "A post launch needs a post ID.",
      });
    if (context.source === "CAMPAIGN" && !context.campaignItemId)
      issue.addIssue({
        code: "custom",
        message: "A Campaign launch needs an item ID.",
      });
  });

export type CreativeEditorLaunchContext = z.infer<
  typeof creativeEditorLaunchContextSchema
>;

export function safeCreativeEditorReturnPath(
  value: string | undefined,
  fallback: string,
) {
  if (
    !value ||
    !value.startsWith("/app") ||
    value.startsWith("//") ||
    value.includes("\\")
  )
    return fallback;
  return value;
}

export function createCreativeEditorLaunchHref(
  context: CreativeEditorLaunchContext,
) {
  const query = new URLSearchParams({
    source: context.source,
    returnTo: context.returnPath,
  });
  if (context.creativeVersionId)
    query.set("version", context.creativeVersionId);
  if (context.postId) query.set("postId", context.postId);
  if (context.campaignItemId)
    query.set("campaignItemId", context.campaignItemId);
  return `/app/projects/${context.projectId}/editor?${query.toString()}`;
}

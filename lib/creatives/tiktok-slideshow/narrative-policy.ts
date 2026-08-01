import type { TikTokSlideshowNarrativeType, TikTokSlideRole } from "./types";

export const defaultTikTokSlideshowSlideCounts: Record<
  Extract<
    TikTokSlideshowNarrativeType,
    | "problem_solution"
    | "educational_list"
    | "founder_story"
    | "product_walkthrough"
    | "before_after"
  >,
  number
> = {
  problem_solution: 6,
  educational_list: 6,
  founder_story: 6,
  product_walkthrough: 5,
  before_after: 5,
};

const defaultRoles: Record<
  keyof typeof defaultTikTokSlideshowSlideCounts,
  TikTokSlideRole[]
> = {
  problem_solution: [
    "hook",
    "problem",
    "agitation",
    "insight",
    "solution",
    "cta",
  ],
  educational_list: [
    "hook",
    "insight",
    "insight",
    "insight",
    "solution",
    "cta",
  ],
  founder_story: ["hook", "problem", "agitation", "insight", "solution", "cta"],
  product_walkthrough: ["hook", "problem", "demonstration", "solution", "cta"],
  before_after: ["hook", "problem", "agitation", "proof", "cta"],
};

export function selectInitialTikTokNarrative(input: {
  objective: string;
  hasProductScreenshots?: boolean;
  hasFounderStory?: boolean;
  hasBeforeAfterEvidence?: boolean;
}): keyof typeof defaultTikTokSlideshowSlideCounts {
  const objective = input.objective.toLowerCase();
  if (
    input.hasBeforeAfterEvidence ||
    /before|after|transformation/.test(objective)
  )
    return "before_after";
  if (
    input.hasProductScreenshots ||
    /feature|product|demo|walkthrough/.test(objective)
  )
    return "product_walkthrough";
  if (input.hasFounderStory || /founder|origin|our story/.test(objective))
    return "founder_story";
  if (/tips|steps|list|how to|guide|educat/.test(objective))
    return "educational_list";
  return "problem_solution";
}

export function rolesForTikTokNarrative(
  narrative: keyof typeof defaultTikTokSlideshowSlideCounts,
  requestedCount = defaultTikTokSlideshowSlideCounts[narrative],
) {
  const count = Math.min(8, Math.max(4, requestedCount));
  const roles = [...defaultRoles[narrative]];
  while (roles.length < count) roles.splice(roles.length - 1, 0, "insight");
  while (roles.length > count && roles.length > 4)
    roles.splice(Math.max(1, roles.length - 2), 1);
  return roles;
}

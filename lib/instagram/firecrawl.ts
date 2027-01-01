import "server-only";

import { getServerEnvironment } from "@/lib/config/env";
import {
  extractAlexandriaNextCursor,
  extractAlexandriaPostItems,
  fetchAlexandriaPosts,
  normaliseInstagramPosts,
  type InstagramPost,
} from "@/lib/onboarding/instagram-visual-analysis";

export type PublicInstagramProfileData = {
  username: string | null;
  userId: string | null;
  fullName: string | null;
  biography: string | null;
  followers: number | null;
  following: number | null;
  postCount: number | null;
  isPrivate: boolean | null;
  isVerified: boolean | null;
  profilePicUrl: string | null;
};

export type FirecrawlProfileCollectResult = {
  posts: InstagramPost[];
  profile: PublicInstagramProfileData | null;
};

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}

function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function bool(value: unknown): boolean | null {
  return typeof value === "boolean" ? value : null;
}

/**
 * Firecrawl Alexandria's ScrapeCreators payload includes the post owner
 * summary on every item. Use it to enrich the profile row when Instaloader is
 * unavailable; public payloads do not include follower counts or biography.
 */
function profileFromItems(
  items: unknown[],
): PublicInstagramProfileData | null {
  for (const raw of items) {
    const item = record(record(raw).media ?? record(raw).node ?? raw);
    const owner = record(item.owner ?? item.user);
    const userId = text(owner.id ?? owner.pk ?? owner.strong_id__);
    const username = text(owner.username);
    if (!userId && !username) continue;
    return {
      username,
      userId,
      fullName: text(owner.full_name),
      biography: text(owner.biography),
      followers: null,
      following: null,
      postCount: null,
      isPrivate: bool(owner.is_private),
      isVerified: bool(owner.is_verified),
      profilePicUrl: text(owner.profile_pic_url),
    };
  }
  return null;
}

/**
 * Public fallback collector using Firecrawl Alexandria
 * (scrapecreators/instagram/user-posts). Instaloader remains the primary
 * provider; this is used only when Instagram redirects Instaloader's
 * datacenter requests to the login page and no session/login is configured.
 */
export async function collectFirecrawlProfilePosts(input: {
  handle: string;
  count: number;
}): Promise<FirecrawlProfileCollectResult> {
  const env = getServerEnvironment();
  const apiKey = env.FIRECRAWL_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "FIRECRAWL_API_KEY is not configured for the public Instagram fallback.",
    );
  }
  const handle = input.handle.replace(/^@/, "").trim().toLowerCase();
  const count = Math.max(1, Math.min(input.count, 50));
  const collectedItems: unknown[] = [];
  let nextMaxId: string | null = null;
  for (let page = 0; page < 4; page += 1) {
    const payload = await fetchAlexandriaPosts({
      handle,
      apiKey,
      nextMaxId,
    });
    collectedItems.push(...extractAlexandriaPostItems(payload));
    if (
      normaliseInstagramPosts(collectedItems, count).length >= count
    ) {
      break;
    }
    nextMaxId = extractAlexandriaNextCursor(payload);
    if (!nextMaxId) break;
  }
  const posts = normaliseInstagramPosts(collectedItems, count).sort((a, b) => {
    const aTime = a.takenAt ? Date.parse(a.takenAt) : 0;
    const bTime = b.takenAt ? Date.parse(b.takenAt) : 0;
    return bTime - aTime;
  });
  if (!posts.length) {
    throw new Error(
      `Firecrawl returned no public posts for @${handle}.`,
    );
  }
  return {
    posts,
    profile: profileFromItems(collectedItems),
  };
}

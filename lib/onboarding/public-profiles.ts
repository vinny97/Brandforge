export const publicProfileFields = [
  {
    platform: "instagram",
    field: "instagramHandle",
    legacyField: "instagramUrl",
    label: "Instagram",
    prefix: "instagram.com/",
    placeholder: "yourbusiness",
  },
  {
    platform: "tiktok",
    field: "tiktokHandle",
    legacyField: "tiktokUrl",
    label: "TikTok",
    prefix: "tiktok.com/@",
    placeholder: "yourbusiness",
  },
  {
    platform: "facebook",
    field: "facebookHandle",
    legacyField: "facebookUrl",
    label: "Facebook",
    prefix: "facebook.com/",
    placeholder: "yourbusiness",
  },
  {
    platform: "linkedin",
    field: "linkedinHandle",
    legacyField: "linkedinUrl",
    label: "LinkedIn company",
    prefix: "linkedin.com/company/",
    placeholder: "your-business",
  },
  {
    platform: "google",
    field: "googleBusinessQuery",
    legacyField: "googleBusinessUrl",
    label: "Google Business",
    prefix: "Google Maps search",
    placeholder: "Canal Street Coffee, Manchester",
  },
] as const;

export type PublicProfilePlatform =
  (typeof publicProfileFields)[number]["platform"];

function fullUrl(value: string) {
  if (/^https?:\/\//i.test(value)) return value;
  if (
    /^(?:www\.)?(instagram\.com|tiktok\.com|facebook\.com|linkedin\.com|google\.com|maps\.app\.goo\.gl)\//i.test(
      value,
    )
  )
    return `https://${value}`;
  return null;
}

function handle(value: string, label: string) {
  const result = value.trim().replace(/^@/, "").replace(/^\/+/, "");
  if (!/^[a-z0-9._-]{1,100}$/i.test(result))
    throw new Error(
      `Enter a valid ${label} handle or paste the full profile URL.`,
    );
  return encodeURIComponent(result);
}

/** Turns a short profile identifier into its canonical public profile URL. */
export function publicProfileUrl(
  platform: PublicProfilePlatform,
  rawValue: string,
) {
  const value = rawValue.trim();
  if (!value) return "";
  const pastedUrl = fullUrl(value);
  if (pastedUrl) return pastedUrl;

  switch (platform) {
    case "instagram":
      return `https://www.instagram.com/${handle(value, "Instagram")}`;
    case "tiktok":
      return `https://www.tiktok.com/@${handle(value, "TikTok")}`;
    case "facebook":
      return `https://www.facebook.com/${handle(value, "Facebook")}`;
    case "linkedin":
      return `https://www.linkedin.com/company/${handle(value, "LinkedIn company")}`;
    case "google":
      return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(value.slice(0, 200))}`;
  }
}

import { z } from "zod";

function normalizeOptionalWebsite(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  const withScheme = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(withScheme);
    if (!["http:", "https:"].includes(parsed.protocol)) {
      return trimmed;
    }
    if (!parsed.hostname.includes(".")) {
      return trimmed;
    }
    return parsed.toString();
  } catch {
    return trimmed;
  }
}

export const waitlistSignupSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .email("Please enter a valid email address.")
    .max(254, "Email address is too long."),
  websiteUrl: z
    .preprocess(
      normalizeOptionalWebsite,
      z
        .string()
        .url("Please enter a valid website address (e.g. yourbusiness.com).")
        .max(500, "Website URL is too long.")
        .optional(),
    )
    .optional(),
  businessName: z
    .preprocess(
      (value) =>
        typeof value === "string" && value.trim().length > 0
          ? value.trim()
          : undefined,
      z.string().max(120, "Business name is too long.").optional(),
    )
    .optional(),
  source: z
    .preprocess(
      (value) =>
        typeof value === "string" && value.trim().length > 0
          ? value.trim().slice(0, 64)
          : "waitlist_page",
      z.string().max(64),
    )
    .default("waitlist_page"),
});

export type WaitlistSignupInput = z.infer<typeof waitlistSignupSchema>;

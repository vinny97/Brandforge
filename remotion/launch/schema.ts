import { z } from "zod";
import type { BrandForgeLaunchProps } from "./types";

const channelSchema = z.object({ strategy: z.string().min(2), examples: z.array(z.string().min(2)).min(3).max(4), footer: z.string().min(2) });

export const brandForgeLaunchSchema = z.object({
  businessGoal: z.string().min(4), companyName: z.string().min(2), website: z.string().min(3), headline: z.string().min(5), subheadline: z.string().min(5), cta: z.string().min(3),
  primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/), backgroundColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  tiktok: channelSchema, instagram: channelSchema, x: channelSchema,
  musicUrl: z.string().min(1).nullable().optional(), voiceoverUrl: z.string().min(1).nullable().optional(), musicVolume: z.number().min(0).max(1).optional(), voiceoverVolume: z.number().min(0).max(1).optional(),
});

export const defaultBrandForgeLaunchProps: BrandForgeLaunchProps = {
  businessGoal: "Help us reach our first 100 customers.", companyName: "BrandForge", website: "brand-forge.co.uk",
  headline: "Social media that keeps up with your business.", subheadline: "Campaigns planned, created and published for you.", cta: "BrandForge is launching soon", primaryColor: "#FF5C35", backgroundColor: "#F7F5EF",
  tiktok: { strategy: "Tell the founder story", examples: ["We nearly built the wrong product.", "Our first users changed everything.", "Here’s what we learned."], footer: "Founder-story slideshows · 3× weekly" },
  instagram: { strategy: "Show the product", examples: ["Product demonstration", "Feature carousel", "Animated feature video", "Customer result"], footer: "Product visuals · carousels · feature videos" },
  x: { strategy: "Build in public", examples: ["Shipped campaign planning today.", "Our first users wanted different content on every channel.", "Building social media that keeps up with your business."], footer: "Build in public · daily" },
  musicUrl: null, voiceoverUrl: null, musicVolume: .18, voiceoverVolume: 1,
};

import { z } from "zod";
import type { BrandForgeLaunchProps } from "./types";

const channelSchema = z.object({ strategy: z.string().min(2), examples: z.array(z.string().min(2)).min(3).max(4), footer: z.string().min(2), assets: z.array(z.string().min(1)).max(4).optional() });

export const brandForgeLaunchSchema = z.object({
  businessGoal: z.string().min(4), companyName: z.string().min(2), website: z.string().min(3), headline: z.string().min(5), subheadline: z.string().min(5), cta: z.string().min(3),
  primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/), backgroundColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  tiktok: channelSchema, instagram: channelSchema, x: channelSchema,
  musicUrl: z.string().min(1).nullable().optional(), voiceoverUrl: z.string().min(1).nullable().optional(), musicVolume: z.number().min(0).max(1).optional(), voiceoverVolume: z.number().min(0).max(1).optional(),
});

export const defaultBrandForgeLaunchProps: BrandForgeLaunchProps = {
  businessGoal: "Help us reach our first 100 customers.", companyName: "BrandForge", website: "brand-forge.co.uk",
  headline: "Social media that keeps up with your business.", subheadline: "Campaigns planned, created and published for you.", cta: "BrandForge is launching soon", primaryColor: "#FF5C35", backgroundColor: "#F7F5EF",
  tiktok: { strategy: "Create TikTok carousels", examples: ["We nearly built the wrong product.", "Our first users changed everything.", "Here’s what we learned."], footer: "Autopilot-created carousel · 5 slides", assets: ["launch-content/tiktok-slides/slide-1.jpg", "launch-content/tiktok-slides/slide-2.jpg", "launch-content/tiktok-slides/slide-3.jpg", "launch-content/tiktok-slides/slide-4.jpg", "launch-content/tiktok-slides/slide-5.jpg"] },
  instagram: { strategy: "Content on autopilot", examples: ["Product demonstration", "Feature carousel", "Campaign results"], footer: "Created, scheduled and published for you", assets: ["launch-content/instagram/dashboard.png", "launch-content/instagram/campaign-workspace.png", "launch-content/instagram/creator-crm.png"] },
  x: { strategy: "Build in public daily", examples: ["Autopilot shipped today’s campaign update.", "Different content is ready for every channel.", "Social media that keeps up with your business."], footer: "Daily posts, published automatically" },
  musicUrl: null, voiceoverUrl: null, musicVolume: .18, voiceoverVolume: 1,
};

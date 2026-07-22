import { z } from "zod";
import { outputFormats, templateKeys } from "./types";

export const hexColourSchema = z
  .string()
  .regex(/^#[0-9A-Fa-f]{6}$/, "Use a six-digit hex colour.");

export const generatedCreativeBriefSchema = z.object({
  objective: z.string().min(3).max(180),
  intendedAudience: z.string().min(3).max(300),
  headline: z.string().min(2).max(90),
  supportingCopy: z.string().max(180).nullable(),
  callToAction: z.string().min(2).max(40),
  caption: z.string().min(2).max(2200),
  hashtags: z.array(z.string().regex(/^#[\p{L}\p{N}_]+$/u)).max(20),
  visualConcept: z.string().min(5).max(600),
  imageSubject: z.string().min(3).max(300),
  compositionDirection: z.string().min(3).max(400),
  imagePrompt: z.string().min(10).max(3000),
  exclusions: z.array(z.string().min(1).max(120)).max(20),
  templateFamily: z.enum(templateKeys),
});

export const generatedBrandProfileSchema = z.object({
  name: z.string().min(2).max(120),
  industry: z.string().max(120).nullable(),
  shortDescription: z.string().max(240).nullable(),
  detailedDescription: z.string().max(2000).nullable(),
  targetAudience: z.string().max(600).nullable(),
  brandVoice: z.string().max(120).nullable(),
  visualStyle: z.string().max(120).nullable(),
  primaryColour: hexColourSchema,
  secondaryColour: hexColourSchema,
  accentColour: hexColourSchema,
  defaultCallToAction: z.string().max(60).nullable(),
});

export const creativeInputSchema = z.object({
  brandId: z.string().uuid(),
  objective: z.string().min(3).max(120),
  offer: z.string().min(3).max(500),
  audienceOverride: z.string().max(500).optional(),
  outputFormat: z.enum(outputFormats),
  additionalInstructions: z.string().max(1000).optional(),
});

export const brandProfileInputSchema = z.object({
  brandId: z.string().uuid(),
  name: z.string().min(2).max(120),
  websiteUrl: z.union([z.literal(""), z.string().url()]),
  industry: z.string().max(120),
  shortDescription: z.string().max(240),
  detailedDescription: z.string().max(2000),
  targetAudience: z.string().max(600),
  brandVoice: z.string().max(120),
  visualStyle: z.string().max(120),
  primaryColour: hexColourSchema,
  secondaryColour: hexColourSchema,
  accentColour: hexColourSchema,
  defaultCallToAction: z.string().max(60),
  brandGuidelines: z.string().max(3000),
  requiredPhrases: z.array(z.string().max(120)).max(30),
  prohibitedWords: z.array(z.string().max(80)).max(50),
});

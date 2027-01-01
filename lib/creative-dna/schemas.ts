/**
 * CreativeDNA — persistent creative identity profile for each workspace.
 * Built from visual preference selections during onboarding (or editable later).
 * Guides image/video generation prompts, template selection, and autopilot strategy.
 */

import { z } from "zod";

export const ATTRIBUTES = [
  { key: "photography", label: "Photography", description: "How photos and imagery should look" },
  { key: "typography", label: "Typography", description: "Style of text and fonts" },
  { key: "composition", label: "Composition", description: "Layout and spacing style" },
  { key: "colours", label: "Colours", description: "Palette and colour mood" },
  { key: "copy", label: "Copy Tone", description: "Voice and writing style" },
  { key: "motion", label: "Motion & Animation", description: "Speed and feel of moving content" },
] as const;

export type AttributeKey = (typeof ATTRIBUTES)[number]["key"];

type VOption = { id: string; label: string; promptHint: string };

export const VOICES: Record<AttributeKey, VOption[]> = {
  photography: [
    { id: "soft_natural_lighting", label: "Soft natural lighting", promptHint: "soft natural lighting, warm golden hour tones" },
    { id: "product_screenshots", label: "Product screenshots", promptHint: "clean product screenshot, white background, high contrast" },
    { id: "studio_portraits", label: "Studio portraits", promptHint: "professional studio portrait, even lighting, neutral backdrop" },
    { id: "cinematic_mood", label: "Cinematic mood", promptHint: "cinematic composition, dramatic shadows, film grain texture" },
    { id: "flat_minimalist", label: "Flat minimalist", promptHint: "flat lay photography, clean lines, minimal colour palette" },
    { id: "documentary_candid", label: "Documentary / candid", promptHint: "authentic documentary-style photography, natural expressions" },
  ],
  typography: [
    { id: "elegant_serif", label: "Elegant serif", promptHint: "refined serif typography, classic literary feel" },
    { id: "modern_sans_serif", label: "Modern sans-serif", promptHint: "clean modern sans-serif typography, geometric letterforms" },
    { id: "handwritten_human", label: "Handwritten / human", promptHint: "handwritten script font, personal casual lettering" },
    { id: "bold_display", label: "Bold display", promptHint: "bold eye-catching display typography, headline treatment" },
    { id: "monospace_tech", label: "Monospace / tech", promptHint: "monospaced tech typography, code-editor aesthetic" },
    { id: "groovy_retro", label: "Groovy retro", promptHint: "retro groovy typography, vintage curved letterforms" },
  ],
  composition: [
    { id: "generous_whitespace", label: "Generous whitespace", promptHint: "ample negative space, breathing room around elements" },
    { id: "structured_grids", label: "Structured grids", promptHint: "grid-based layout, aligned blocks, technical precision" },
    { id: "layered_depth", label: "Layered depth", promptHint: "overlapping layers, parallax-like depth, dimensional compositions" },
    { id: "center_focused", label: "Center-focused", promptHint: "hero subject dead-centre, symmetrical balance" },
    { id: "asymmetrical_dynamic", label: "Asymmetrical / dynamic", promptHint: "off-center composition, diagonal energy, breaking grid rules" },
    { id: "mosaic_collage", label: "Mosaic / collage", promptHint: "masonry collage layout, overlapping panels, eclectic framing" },
  ],
  colours: [
    { id: "cream_muted_green", label: "Cream & muted green", promptHint: "warm cream base, soft sage and olive accents, earthy muted palette" },
    { id: "dark_navy_blue", label: "Dark navy blue", promptHint: "deep navy dark background, electric blue highlights, corporate trustworthy" },
    { id: "pastel_soft", label: "Pastel soft", promptHint: "soft pastel palette, baby pinks and lavenders, gentle washes" },
    { id: "high_contrast_bold", label: "High contrast bold", promptHint: "vibrant saturated colours, black and neon, striking contrast" },
    { id: "monochrome_greyscale", label: "Monochrome greyscale", promptHint: "greyscale monochrome palette, charcoal and silver, no hue" },
    { id: "warm_earth", label: "Warm earth", promptHint: "terracotta sienna ochre burnt orange warm earth tones" },
  ],
  copy: [
    { id: "aspirational", label: "Aspirational", promptHint: "aspirational evocative copy, dream-building language" },
    { id: "benefit_driven", label: "Benefit-driven", promptHint: "direct benefit-forward copy, clear value propositions" },
    { id: "conversational", label: "Conversational", promptHint: "friendly casual conversational tone, like chatting with a friend" },
    { id: "authoritative_expert", label: "Authoritative expert", promptHint: "expert authoritative tone, confident commanding voice" },
    { id: "playful_witty", label: "Playful & witty", promptHint: "playful witty copy, clever wordplay, lighthearted humour" },
    { id: "data_focused", label: "Data-focused", promptHint: "data-driven copy, numbers and metrics front-and-centre" },
  ],
  motion: [
    { id: "slow_cinematic", label: "Slow cinematic", promptHint: "slow smooth camera movements, elegant easing, cinematic pace" },
    { id: "fast_demonstrative", label: "Fast demonstrative", promptHint: "snappy quick cuts, fast transitions, energetic pacing" },
    { id: "gentle_floaty", label: "Gentle floaty", promptHint: "gentle floating particle effects, soft fade transitions, calm drift" },
    { id: "bold_punchy", label: "Bold & punchy", promptHint: "bold impactful entrance animations, snappy pop transitions" },
    { id: "subtle_parallax", label: "Subtle parallax", promptHint: "subtle parallax scrolling, depth-shifting layer movement" },
    { id: "minimal_static", label: "Minimal / static", promptHint: "minimal subtle micro-interactions only, no flashy animation" },
  ],
};

export type SelectedOption = { attribute: AttributeKey; optionId: string; selected: boolean };
export type CreativeDNAState = { [K in AttributeKey]: string | null };

export const emptyDNA: CreativeDNAState = {
  photography: null, typography: null, composition: null,
  colours: null, copy: null, motion: null,
};

const singleChoiceSchema = z
  .record(z.enum(ATTRIBUTES.map((a) => a.key)), z.string().min(1))
  .refine(
    (state) =>
      Object.keys(emptyDNA).every(
        (key) => state[key as AttributeKey] !== undefined,
      ),
    { message: "Every attribute must have exactly one selection." },
  );

export const createCreativeDNASchema = z.object({
  workspaceId: z.string().uuid(),
  selections: singleChoiceSchema,
});

export type CreateCreativeDTO = z.infer<typeof createCreativeDNASchema>;

export function getAllOptions(): VOption[] {
  return Object.values(VOICES).flat();
}

export function findOption(optionId: string): VOption | null {
  for (const options of Object.values(VOICES)) {
    const match = options.find((o) => o.id === optionId);
    if (match) return match;
  }
  return null;
}

export function dnaToPrompt(state: CreativeDNAState): string {
  const parts: string[] = [];
  for (const attr of ATTRIBUTES) {
    const opt = VOICES[attr.key].find((o) => o.id === state[attr.key]);
    if (opt && opt.promptHint) parts.push(opt.promptHint);
  }
  return parts.join(", ");
}

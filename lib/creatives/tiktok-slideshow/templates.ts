import type {
  TikTokSlideRole,
  TikTokSlideshowNarrativeType,
  TikTokSlideshowVisualMode,
} from "./types";

export const TIKTOK_SLIDESHOW_TEMPLATE_CATEGORIES = [
  "listicle",
  "storytelling",
  "product_demo",
  "comparison",
  "viral_hook",
  "social_proof",
] as const;
export type TikTokSlideshowTemplateCategory =
  (typeof TIKTOK_SLIDESHOW_TEMPLATE_CATEGORIES)[number];

export type TikTokSlideshowSlideBeat = {
  role: TikTokSlideRole;
  kicker: string;
  textPosition: "top" | "middle" | "bottom";
  promptHint: string;
  buildFallbackCopy: (ctx: {
    brandName: string;
    objective: string;
    hook: string;
    supportingCopy?: string | null;
    callToAction?: string | null;
    stepNumber: number;
    totalSlides: number;
  }) => { message: string; supportingCopy?: string };
};

export type TikTokSlideshowTemplate = {
  id: string;
  name: string;
  shortLabel: string;
  tagline: string;
  category: TikTokSlideshowTemplateCategory;
  categoryLabel: string;
  inspiredBy: string;
  narrativeType: TikTokSlideshowNarrativeType;
  defaultVisualMode: TikTokSlideshowVisualMode;
  defaultSlideCount: number;
  hookFormula: string;
  previewBadge: string;
  previewHeadline: string;
  previewAccent: string;
  previewBg: string;
  beats: TikTokSlideshowSlideBeat[];
};

export const TIKTOK_SLIDESHOW_VISUAL_STYLE_OPTIONS: ReadonlyArray<{
  id: TikTokSlideshowVisualMode;
  label: string;
  detail: string;
}> = [
  {
    id: "native_tiktok",
    label: "TikTok Native",
    detail: "Full-bleed 9:16 photo with organic TikTok text overlay pill.",
  },
  {
    id: "bold_contrast",
    label: "Bold Contrast",
    detail: "High-impact dark editorial cards with numbered badges.",
  },
  {
    id: "product_showcase",
    label: "Product Frame",
    detail: "Framed product or app shot on a branded backdrop.",
  },
  {
    id: "branded_editorial",
    label: "Branded Editorial",
    detail: "Magazine-grade brand palette, typography and logo bar.",
  },
];

function cleanTopic(objective: string): string {
  const trimmed = objective.replace(/\s+/g, " ").trim();
  return trimmed.length > 64 ? `${trimmed.slice(0, 61).trimEnd()}…` : trimmed;
}

function splitInsights(supportingCopy?: string | null): string[] {
  if (!supportingCopy) return [];
  return supportingCopy
    .split(/(?:\n+|(?<=[.!?])\s+)/)
    .map((part) => part.replace(/^[-•*\d.)\s]+/, "").trim())
    .filter((part) => part.length >= 10);
}

export const TIKTOK_SLIDESHOW_TEMPLATES: readonly TikTokSlideshowTemplate[] = [
  {
    id: "hook-listicle",
    name: "Hook + Listicle",
    shortLabel: "Listicle",
    tagline: "High-retention numbered swipe deck that earns saves and shares.",
    category: "listicle",
    categoryLabel: "Listicle",
    inspiredBy: "Fastlane & Reelbase",
    narrativeType: "educational_list",
    defaultVisualMode: "native_tiktok",
    defaultSlideCount: 6,
    hookFormula: "4 things to know about [topic] before you start",
    previewBadge: "01 / 06",
    previewHeadline: "4 things nobody tells you until it's too late",
    previewAccent: "#ff5c35",
    previewBg: "#1b1820",
    beats: [
      {
        role: "hook",
        kicker: "SWIPE →",
        textPosition: "middle",
        promptHint: "Scroll-stopping listicle cover hook.",
        buildFallbackCopy: ({ hook }) => ({ message: hook }),
      },
      {
        role: "insight",
        kicker: "01",
        textPosition: "top",
        promptHint: "First actionable tip or takeaway.",
        buildFallbackCopy: ({ objective, supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[0] ??
            `Start with the simplest step for ${cleanTopic(objective)}`,
        }),
      },
      {
        role: "insight",
        kicker: "02",
        textPosition: "top",
        promptHint: "Second insight that builds curiosity.",
        buildFallbackCopy: ({ supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[1] ??
            "Skip the guesswork and focus on what moves the needle",
        }),
      },
      {
        role: "insight",
        kicker: "03",
        textPosition: "top",
        promptHint: "Third specific, save-worthy tip.",
        buildFallbackCopy: ({ supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[2] ??
            "Keep your workflow repeatable so results compound",
        }),
      },
      {
        role: "solution",
        kicker: "04",
        textPosition: "top",
        promptHint: "Tie the final tip naturally to the brand.",
        buildFallbackCopy: ({ brandName, objective }) => ({
          message: `How ${brandName} makes ${cleanTopic(objective)} effortless`,
        }),
      },
      {
        role: "cta",
        kicker: "SAVE THIS",
        textPosition: "middle",
        promptHint: "Clear closing call to action.",
        buildFallbackCopy: ({ brandName, callToAction }) => ({
          message: callToAction?.trim() || `Try ${brandName} today`,
          supportingCopy: "Save this slideshow so you can come back to it.",
        }),
      },
    ],
  },
  {
    id: "problem-solution",
    name: "Problem → Solution",
    shortLabel: "Problem → Fix",
    tagline: "Call out a frustrating pain point, agitate it, then reveal your fix.",
    category: "viral_hook",
    categoryLabel: "Viral Hook",
    inspiredBy: "Fastlane",
    narrativeType: "problem_solution",
    defaultVisualMode: "native_tiktok",
    defaultSlideCount: 6,
    hookFormula: "Still struggling with [pain point]? Read this.",
    previewBadge: "THE FIX",
    previewHeadline: "Why the usual approach keeps stalling out",
    previewAccent: "#f59e0b",
    previewBg: "#19171d",
    beats: [
      {
        role: "hook",
        kicker: "STOP SCROLLING",
        textPosition: "middle",
        promptHint: "Relatable pain-point hook.",
        buildFallbackCopy: ({ hook }) => ({ message: hook }),
      },
      {
        role: "problem",
        kicker: "THE PROBLEM",
        textPosition: "top",
        promptHint: "Name the exact friction viewers experience.",
        buildFallbackCopy: ({ objective }) => ({
          message: `Most people overcomplicate ${cleanTopic(objective)}`,
        }),
      },
      {
        role: "agitation",
        kicker: "WHY IT STALLS",
        textPosition: "top",
        promptHint: "Explain why standard solutions fall short.",
        buildFallbackCopy: ({ supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[0] ??
            "Wasting hours on manual steps kills momentum before results show",
        }),
      },
      {
        role: "insight",
        kicker: "THE SHIFT",
        textPosition: "top",
        promptHint: "Introduce the smarter mental model.",
        buildFallbackCopy: ({ supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[1] ??
            "The fastest wins come from simplifying the core routine",
        }),
      },
      {
        role: "solution",
        kicker: "THE SOLUTION",
        textPosition: "top",
        promptHint: "Show how the brand solves it cleanly.",
        buildFallbackCopy: ({ brandName }) => ({
          message: `${brandName} was built to handle this in minutes`,
        }),
      },
      {
        role: "cta",
        kicker: "NEXT STEP",
        textPosition: "middle",
        promptHint: "Direct closing action.",
        buildFallbackCopy: ({ brandName, callToAction }) => ({
          message: callToAction?.trim() || `See ${brandName} in action`,
          supportingCopy: "Bookmark this and check the link in bio.",
        }),
      },
    ],
  },
  {
    id: "pov-storytime",
    name: "POV / Storytime",
    shortLabel: "POV Story",
    tagline: "Authentic TikTok-native story slides that feel organic, not like an ad.",
    category: "storytelling",
    categoryLabel: "Storytelling",
    inspiredBy: "Reelbase",
    narrativeType: "relatable_story",
    defaultVisualMode: "native_tiktok",
    defaultSlideCount: 5,
    hookFormula: "POV: you finally stopped stressing about [topic]",
    previewBadge: "POV",
    previewHeadline: "POV: you finally found a simpler way to do this",
    previewAccent: "#ec4899",
    previewBg: "#1e1622",
    beats: [
      {
        role: "hook",
        kicker: "POV",
        textPosition: "middle",
        promptHint: "Conversational POV cover slide.",
        buildFallbackCopy: ({ hook }) => ({
          message: /^pov\b/i.test(hook) ? hook : `POV: ${hook}`,
        }),
      },
      {
        role: "problem",
        kicker: "BEFORE",
        textPosition: "top",
        promptHint: "Set the relatable starting scene.",
        buildFallbackCopy: ({ objective }) => ({
          message: `You used to spend way too long figuring out ${cleanTopic(objective)}`,
        }),
      },
      {
        role: "insight",
        kicker: "TURNING POINT",
        textPosition: "top",
        promptHint: "The moment everything clicked.",
        buildFallbackCopy: ({ supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[0] ??
            "Then you switched to a repeatable setup that actually fits your week",
        }),
      },
      {
        role: "solution",
        kicker: "NOW",
        textPosition: "top",
        promptHint: "The calm, satisfying outcome with the brand.",
        buildFallbackCopy: ({ brandName }) => ({
          message: `Now ${brandName} does the heavy lifting in the background`,
        }),
      },
      {
        role: "cta",
        kicker: "YOUR TURN",
        textPosition: "middle",
        promptHint: "Low-pressure organic CTA.",
        buildFallbackCopy: ({ brandName, callToAction }) => ({
          message: callToAction?.trim() || `Check out ${brandName}`,
          supportingCopy: "Save this for when you're ready to switch.",
        }),
      },
    ],
  },
  {
    id: "before-after",
    name: "Before & After",
    shortLabel: "Before / After",
    tagline: "High-contrast transformation deck showing the old way vs. the new way.",
    category: "comparison",
    categoryLabel: "Comparison",
    inspiredBy: "Fastlane & Reelbase",
    narrativeType: "before_after",
    defaultVisualMode: "bold_contrast",
    defaultSlideCount: 5,
    hookFormula: "What changed when we stopped doing [topic] the old way",
    previewBadge: "BEFORE → AFTER",
    previewHeadline: "The old way vs. what actually works now",
    previewAccent: "#10b981",
    previewBg: "#121a18",
    beats: [
      {
        role: "hook",
        kicker: "BEFORE → AFTER",
        textPosition: "middle",
        promptHint: "Bold transformation hook.",
        buildFallbackCopy: ({ hook }) => ({ message: hook }),
      },
      {
        role: "problem",
        kicker: "THE OLD WAY",
        textPosition: "top",
        promptHint: "Show the messy or slow 'before' state.",
        buildFallbackCopy: ({ objective }) => ({
          message: `Before: juggling ${cleanTopic(objective)} manually`,
        }),
      },
      {
        role: "agitation",
        kicker: "THE COST",
        textPosition: "top",
        promptHint: "What that old way was costing in time or consistency.",
        buildFallbackCopy: ({ supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[0] ??
            "Inconsistent output, lost hours, and second-guessing every step",
        }),
      },
      {
        role: "proof",
        kicker: "THE NEW WAY",
        textPosition: "top",
        promptHint: "Show the clear 'after' state with real brand evidence.",
        buildFallbackCopy: ({ brandName }) => ({
          message: `After: a clear, consistent workflow powered by ${brandName}`,
        }),
      },
      {
        role: "cta",
        kicker: "MAKE THE SWITCH",
        textPosition: "middle",
        promptHint: "Actionable closing CTA.",
        buildFallbackCopy: ({ brandName, callToAction }) => ({
          message: callToAction?.trim() || `Start with ${brandName}`,
        }),
      },
    ],
  },
  {
    id: "myth-vs-reality",
    name: "Myth vs. Reality",
    shortLabel: "Myth vs Reality",
    tagline: "Contrarian stop-scroll hook that challenges conventional wisdom.",
    category: "comparison",
    categoryLabel: "Contrarian",
    inspiredBy: "Reelbase",
    narrativeType: "contrarian_opinion",
    defaultVisualMode: "bold_contrast",
    defaultSlideCount: 5,
    hookFormula: "Unpopular opinion about [topic] (that saves you hours)",
    previewBadge: "MYTH BUSTED",
    previewHeadline: "Stop believing this common myth about your niche",
    previewAccent: "#ef4444",
    previewBg: "#1d1416",
    beats: [
      {
        role: "hook",
        kicker: "HOT TAKE",
        textPosition: "middle",
        promptHint: "Contrarian stop-scroll statement.",
        buildFallbackCopy: ({ hook }) => ({ message: hook }),
      },
      {
        role: "problem",
        kicker: "THE MYTH",
        textPosition: "top",
        promptHint: "State the widespread misconception.",
        buildFallbackCopy: ({ objective }) => ({
          message: `Myth: ${cleanTopic(objective)} has to be complicated to work`,
        }),
      },
      {
        role: "insight",
        kicker: "THE REALITY",
        textPosition: "top",
        promptHint: "Deliver the sharp counter-truth.",
        buildFallbackCopy: ({ supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[0] ??
            "Reality: clarity and consistency beat complexity every time",
        }),
      },
      {
        role: "solution",
        kicker: "DO THIS INSTEAD",
        textPosition: "top",
        promptHint: "Show the practical alternative.",
        buildFallbackCopy: ({ brandName }) => ({
          message: `That's why we designed ${brandName} to keep it simple`,
        }),
      },
      {
        role: "cta",
        kicker: "AGREE OR DISAGREE?",
        textPosition: "middle",
        promptHint: "Comment-driving + brand CTA.",
        buildFallbackCopy: ({ brandName, callToAction }) => ({
          message: callToAction?.trim() || `Explore ${brandName}`,
          supportingCopy: "Drop your take in the comments.",
        }),
      },
    ],
  },
  {
    id: "product-walkthrough",
    name: "Hook + Product Demo",
    shortLabel: "Product Demo",
    tagline: "Fastlane's signature SaaS & e-commerce product showcase carousel.",
    category: "product_demo",
    categoryLabel: "Product Demo",
    inspiredBy: "Fastlane",
    narrativeType: "product_walkthrough",
    defaultVisualMode: "product_showcase",
    defaultSlideCount: 5,
    hookFormula: "How [brand] handles [topic] in 3 simple steps",
    previewBadge: "DEMO",
    previewHeadline: "Inside the workflow that saves hours every week",
    previewAccent: "#8b5cf6",
    previewBg: "#171422",
    beats: [
      {
        role: "hook",
        kicker: "HOW IT WORKS",
        textPosition: "top",
        promptHint: "Curiosity-led product hook.",
        buildFallbackCopy: ({ hook }) => ({ message: hook }),
      },
      {
        role: "problem",
        kicker: "STEP 01",
        textPosition: "top",
        promptHint: "Context on what you start with.",
        buildFallbackCopy: ({ objective }) => ({
          message: `Start with your goal for ${cleanTopic(objective)}`,
        }),
      },
      {
        role: "demonstration",
        kicker: "STEP 02",
        textPosition: "top",
        promptHint: "Real product or website screenshot showcase.",
        buildFallbackCopy: ({ brandName, supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[0] ??
            `See ${brandName} turn it into ready-to-use output`,
        }),
      },
      {
        role: "solution",
        kicker: "STEP 03",
        textPosition: "top",
        promptHint: "Highlight the key payoff.",
        buildFallbackCopy: ({ brandName }) => ({
          message: `Review, refine, and publish directly with ${brandName}`,
        }),
      },
      {
        role: "cta",
        kicker: "TRY IT",
        textPosition: "middle",
        promptHint: "Closing product CTA.",
        buildFallbackCopy: ({ brandName, callToAction }) => ({
          message: callToAction?.trim() || `Try ${brandName} now`,
        }),
      },
    ],
  },
  {
    id: "things-i-wish-i-knew",
    name: "Things I Wish I Knew",
    shortLabel: "Wish I Knew",
    tagline: "Save-heavy editorial deck sharing hard-won lessons & mistakes to avoid.",
    category: "listicle",
    categoryLabel: "Educational",
    inspiredBy: "Reelbase",
    narrativeType: "founder_story",
    defaultVisualMode: "branded_editorial",
    defaultSlideCount: 6,
    hookFormula: "Things I wish I knew sooner about [topic]",
    previewBadge: "LESSONS",
    previewHeadline: "4 lessons I wish I knew before starting",
    previewAccent: "#d97706",
    previewBg: "#f6f2ea",
    beats: [
      {
        role: "hook",
        kicker: "LESSONS LEARNED",
        textPosition: "middle",
        promptHint: "Personal, save-worthy editorial cover.",
        buildFallbackCopy: ({ hook }) => ({ message: hook }),
      },
      {
        role: "problem",
        kicker: "LESSON 01",
        textPosition: "top",
        promptHint: "First mistake people make early on.",
        buildFallbackCopy: ({ objective }) => ({
          message: `Waiting for perfection slows down ${cleanTopic(objective)}`,
        }),
      },
      {
        role: "agitation",
        kicker: "LESSON 02",
        textPosition: "top",
        promptHint: "Second lesson about focus.",
        buildFallbackCopy: ({ supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[0] ??
            "Consistency beats occasional big pushes every single month",
        }),
      },
      {
        role: "insight",
        kicker: "LESSON 03",
        textPosition: "top",
        promptHint: "Third practical takeaway.",
        buildFallbackCopy: ({ supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[1] ??
            "Build a repeatable system once instead of starting from scratch",
        }),
      },
      {
        role: "solution",
        kicker: "LESSON 04",
        textPosition: "top",
        promptHint: "Connect to the brand's approach.",
        buildFallbackCopy: ({ brandName }) => ({
          message: `Use tools like ${brandName} to protect your focus`,
        }),
      },
      {
        role: "cta",
        kicker: "SAVE FOR LATER",
        textPosition: "middle",
        promptHint: "Warm editorial sign-off CTA.",
        buildFallbackCopy: ({ brandName, callToAction }) => ({
          message: callToAction?.trim() || `Follow ${brandName} for more`,
        }),
      },
    ],
  },
  {
    id: "proof-breakdown",
    name: "Results Breakdown",
    shortLabel: "Proof Deck",
    tagline: "Credibility-first breakdown showing what happened and why it worked.",
    category: "social_proof",
    categoryLabel: "Social Proof",
    inspiredBy: "Fastlane & Reelbase",
    narrativeType: "case_study",
    defaultVisualMode: "branded_editorial",
    defaultSlideCount: 5,
    hookFormula: "How we approached [topic] — step-by-step breakdown",
    previewBadge: "BREAKDOWN",
    previewHeadline: "A closer look at what drove the result",
    previewAccent: "#0ea5e9",
    previewBg: "#f2f6fa",
    beats: [
      {
        role: "hook",
        kicker: "BREAKDOWN",
        textPosition: "middle",
        promptHint: "Evidence-led breakdown cover.",
        buildFallbackCopy: ({ hook }) => ({ message: hook }),
      },
      {
        role: "problem",
        kicker: "STARTING POINT",
        textPosition: "top",
        promptHint: "Where things started.",
        buildFallbackCopy: ({ objective }) => ({
          message: `The goal: improve ${cleanTopic(objective)} without extra busywork`,
        }),
      },
      {
        role: "insight",
        kicker: "WHAT CHANGED",
        textPosition: "top",
        promptHint: "The key strategic shift.",
        buildFallbackCopy: ({ supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[0] ??
            "Focused on one clear message per slide with real brand visuals",
        }),
      },
      {
        role: "proof",
        kicker: "THE TAKEAWAY",
        textPosition: "top",
        promptHint: "Verified outcome or brand proof.",
        buildFallbackCopy: ({ brandName }) => ({
          message: `Clearer positioning and faster execution with ${brandName}`,
        }),
      },
      {
        role: "cta",
        kicker: "GET STARTED",
        textPosition: "middle",
        promptHint: "Clear next step.",
        buildFallbackCopy: ({ brandName, callToAction }) => ({
          message: callToAction?.trim() || `Learn more at ${brandName}`,
        }),
      },
    ],
  },
];

const templateById = new Map<string, TikTokSlideshowTemplate>(
  TIKTOK_SLIDESHOW_TEMPLATES.map((template) => [template.id, template]),
);

export function isValidTikTokSlideshowTemplateId(
  value: unknown,
): value is string {
  return typeof value === "string" && templateById.has(value);
}

export function isValidTikTokSlideshowVisualMode(
  value: unknown,
): value is TikTokSlideshowVisualMode {
  return (
    typeof value === "string" &&
    (
      [
        "native_tiktok",
        "branded_editorial",
        "bold_contrast",
        "product_showcase",
      ] as const
    ).includes(value as TikTokSlideshowVisualMode)
  );
}

export function getTikTokSlideshowTemplate(
  templateId?: string | null,
): TikTokSlideshowTemplate | undefined {
  if (!templateId) return undefined;
  return templateById.get(templateId);
}

export function selectBestTikTokSlideshowTemplate(input: {
  templateId?: string | null;
  objective?: string;
  narrativeType?: TikTokSlideshowNarrativeType;
  hasProductScreenshots?: boolean;
  hasFounderStory?: boolean;
  hasBeforeAfterEvidence?: boolean;
}): TikTokSlideshowTemplate {
  const explicit = getTikTokSlideshowTemplate(input.templateId);
  if (explicit) return explicit;

  const objective = (input.objective ?? "").toLowerCase();
  if (/myth|unpopular|stop doing|mistake|truth|wrong/.test(objective)) {
    return templateById.get("myth-vs-reality")!;
  }
  if (
    input.hasBeforeAfterEvidence ||
    /before|after|transform|vs\b|versus/.test(objective)
  ) {
    return templateById.get("before-after")!;
  }
  if (/pov|storytime|day in|behind the scenes/.test(objective)) {
    return templateById.get("pov-storytime")!;
  }
  if (/tips|steps|list|how to|guide|ways|things|educat/.test(objective)) {
    return templateById.get("hook-listicle")!;
  }
  if (
    input.hasProductScreenshots ||
    /demo|walkthrough|feature|product|app|tool/.test(objective)
  ) {
    return templateById.get("product-walkthrough")!;
  }
  if (/case study|result|proof|review|testimonial/.test(objective)) {
    return templateById.get("proof-breakdown")!;
  }
  if (input.hasFounderStory || /wish i knew|founder|lesson|origin/.test(objective)) {
    return templateById.get("things-i-wish-i-knew")!;
  }
  if (input.narrativeType) {
    const byNarrative = TIKTOK_SLIDESHOW_TEMPLATES.find(
      (template) => template.narrativeType === input.narrativeType,
    );
    if (byNarrative) return byNarrative;
  }
  return templateById.get("problem-solution")!;
}

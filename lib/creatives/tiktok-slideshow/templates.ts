import {
  TIKTOK_SLIDESHOW_VISUAL_MODES,
  type TikTokSlideRole,
  type TikTokSlideshowNarrativeType,
  type TikTokSlideshowVisualMode,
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
    id: "whatsapp_chat",
    label: "WhatsApp Chat",
    detail: "Authentic green/white chat bubbles recommending your brand.",
  },
  {
    id: "ai_chat_answer",
    label: "AI Chat Answer",
    detail: "ChatGPT-style Q&A screenshot recommending your business.",
  },
  {
    id: "plain_text_highlight",
    label: "Plain Text",
    detail: "Bold minimal white card with one standout accent punchline.",
  },
  {
    id: "email_screenshot",
    label: "Email Screenshot",
    detail: "iPhone inbox message card with crisp subject & body.",
  },
  {
    id: "three_signs_list",
    label: "3 Signs List",
    detail: "Numbered visual infographic highlighting 3 relatable signs.",
  },
  {
    id: "tiktok_white_box",
    label: "TikTok White Box",
    detail: "Classic white highlight pill boxes over full-bleed 9:16 photo.",
  },
  {
    id: "iphone_notes",
    label: "iPhone Notes",
    detail: "Viral iOS Notes checklist aesthetic with warm paper & yellow accents.",
  },
  {
    id: "split_before_after",
    label: "Split Before / After",
    detail: "High-contrast dual comparison cards with Before/After badges.",
  },
  {
    id: "polaroid_scrapbook",
    label: "Polaroid Scrapbook",
    detail: "Tilted instant-photo frame with tape strip & editorial caption.",
  },
  {
    id: "magazine_cover",
    label: "Magazine Cover",
    detail: "Editorial masthead, serif display headline & cover portrait.",
  },
  {
    id: "bold_stat_card",
    label: "Bold Stat Card",
    detail: "Oversized hero callout badge with dark high-contrast framing.",
  },
  {
    id: "native_tiktok",
    label: "TikTok Dark Pill",
    detail: "Full-bleed 9:16 photo with dark translucent caption pill.",
  },
  {
    id: "bold_contrast",
    label: "Bold Contrast",
    detail: "Dark editorial cards with numbered badges & accent glow.",
  },
  {
    id: "product_showcase",
    label: "Product Frame",
    detail: "Framed product or app shot on a clean branded backdrop.",
  },
  {
    id: "branded_editorial",
    label: "Branded Editorial",
    detail: "Magazine-grade brand palette, typography and logo footer.",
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
    defaultVisualMode: "tiktok_white_box",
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
    defaultVisualMode: "split_before_after",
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
  {
    id: "notes-app-checklist",
    name: "iPhone Notes Checklist",
    shortLabel: "Notes App",
    tagline: "Viral iOS Notes-style checklist that looks like a saved personal note.",
    category: "listicle",
    categoryLabel: "Notes App",
    inspiredBy: "Canva & TikTok Viral",
    narrativeType: "educational_list",
    defaultVisualMode: "iphone_notes",
    defaultSlideCount: 5,
    hookFormula: "Things to keep in your notes app about [topic]",
    previewBadge: "NOTES",
    previewHeadline: "Save this checklist before you start this week",
    previewAccent: "#D97706",
    previewBg: "#FBF8F1",
    beats: [
      {
        role: "hook",
        kicker: "NOTES",
        textPosition: "top",
        promptHint: "Short, personal note-style cover title.",
        buildFallbackCopy: ({ hook }) => ({ message: hook }),
      },
      {
        role: "insight",
        kicker: "CHECK 01",
        textPosition: "top",
        promptHint: "First crisp checklist item.",
        buildFallbackCopy: ({ objective, supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[0] ??
            `Keep ${cleanTopic(objective)} simple enough to repeat weekly`,
        }),
      },
      {
        role: "insight",
        kicker: "CHECK 02",
        textPosition: "top",
        promptHint: "Second actionable note.",
        buildFallbackCopy: ({ supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[1] ??
            "Focus on one clear takeaway per post instead of cramming",
        }),
      },
      {
        role: "solution",
        kicker: "CHECK 03",
        textPosition: "top",
        promptHint: "How the brand helps check this off.",
        buildFallbackCopy: ({ brandName }) => ({
          message: `Let ${brandName} handle the repeatable parts automatically`,
        }),
      },
      {
        role: "cta",
        kicker: "SAVE NOTE",
        textPosition: "middle",
        promptHint: "Friendly closing note CTA.",
        buildFallbackCopy: ({ brandName, callToAction }) => ({
          message: callToAction?.trim() || `Try ${brandName}`,
          supportingCopy: "Screenshot or save this slideshow for later.",
        }),
      },
    ],
  },
  {
    id: "scrapbook-day-in-life",
    name: "Polaroid Scrapbook",
    shortLabel: "Polaroid",
    tagline: "Tactile instant-photo diary with tape accents and warm handwritten feel.",
    category: "storytelling",
    categoryLabel: "Lifestyle",
    inspiredBy: "Canva",
    narrativeType: "relatable_story",
    defaultVisualMode: "polaroid_scrapbook",
    defaultSlideCount: 5,
    hookFormula: "Little moments from [topic] that made the week",
    previewBadge: "DIARY",
    previewHeadline: "Behind the scenes — a quick look inside our week",
    previewAccent: "#EA5837",
    previewBg: "#F4EFE6",
    beats: [
      {
        role: "hook",
        kicker: "SNAPSHOT 01",
        textPosition: "bottom",
        promptHint: "Warm, intimate scrapbook cover caption.",
        buildFallbackCopy: ({ hook }) => ({ message: hook }),
      },
      {
        role: "problem",
        kicker: "SNAPSHOT 02",
        textPosition: "bottom",
        promptHint: "Authentic starting moment.",
        buildFallbackCopy: ({ objective }) => ({
          message: `How we used to approach ${cleanTopic(objective)}`,
        }),
      },
      {
        role: "insight",
        kicker: "SNAPSHOT 03",
        textPosition: "bottom",
        promptHint: "Behind-the-scenes detail.",
        buildFallbackCopy: ({ supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[0] ??
            "The small details that actually make customers remember you",
        }),
      },
      {
        role: "solution",
        kicker: "SNAPSHOT 04",
        textPosition: "bottom",
        promptHint: "The finished product or brand moment.",
        buildFallbackCopy: ({ brandName }) => ({
          message: `Crafted daily at ${brandName}`,
        }),
      },
      {
        role: "cta",
        kicker: "VISIT US",
        textPosition: "bottom",
        promptHint: "Warm invitation CTA.",
        buildFallbackCopy: ({ brandName, callToAction }) => ({
          message: callToAction?.trim() || `Come see ${brandName}`,
        }),
      },
    ],
  },
  {
    id: "magazine-feature",
    name: "Editorial Magazine",
    shortLabel: "Magazine",
    tagline: "High-fashion masthead cover and serif pull-quotes for premium brands.",
    category: "viral_hook",
    categoryLabel: "Editorial",
    inspiredBy: "Canva",
    narrativeType: "founder_story",
    defaultVisualMode: "magazine_cover",
    defaultSlideCount: 5,
    hookFormula: "The inside story behind [topic]",
    previewBadge: "ISSUE 01",
    previewHeadline: "The quiet craft behind every detail we make",
    previewAccent: "#18181B",
    previewBg: "#F6F3EE",
    beats: [
      {
        role: "hook",
        kicker: "COVER STORY",
        textPosition: "bottom",
        promptHint: "Editorial magazine cover headline.",
        buildFallbackCopy: ({ hook }) => ({ message: hook }),
      },
      {
        role: "problem",
        kicker: "CHAPTER 01",
        textPosition: "top",
        promptHint: "Set the editorial premise.",
        buildFallbackCopy: ({ objective }) => ({
          message: `Why we care so deeply about ${cleanTopic(objective)}`,
        }),
      },
      {
        role: "insight",
        kicker: "CHAPTER 02",
        textPosition: "top",
        promptHint: "Signature philosophy or craft detail.",
        buildFallbackCopy: ({ supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[0] ??
            "Quality shows up in the choices most people overlook",
        }),
      },
      {
        role: "solution",
        kicker: "THE SIGNATURE",
        textPosition: "top",
        promptHint: "Spotlight the hero offering.",
        buildFallbackCopy: ({ brandName }) => ({
          message: `Made to stand out — only at ${brandName}`,
        }),
      },
      {
        role: "cta",
        kicker: "EXPLORE",
        textPosition: "middle",
        promptHint: "Refined closing CTA.",
        buildFallbackCopy: ({ brandName, callToAction }) => ({
          message: callToAction?.trim() || `Discover ${brandName}`,
        }),
      },
    ],
  },
  {
    id: "stat-callout-deck",
    name: "Bold Stat & Proof",
    shortLabel: "Stat Card",
    tagline: "Oversized hero callout badges built for SaaS, agencies, and proof posts.",
    category: "social_proof",
    categoryLabel: "Stats & Proof",
    inspiredBy: "Canva & Reelbase",
    narrativeType: "case_study",
    defaultVisualMode: "bold_stat_card",
    defaultSlideCount: 5,
    hookFormula: "The numbers behind [topic] — what actually moved the needle",
    previewBadge: "KEY STAT",
    previewHeadline: "What changed when we simplified the workflow",
    previewAccent: "#EA5837",
    previewBg: "#141318",
    beats: [
      {
        role: "hook",
        kicker: "THE SNAPSHOT",
        textPosition: "middle",
        promptHint: "High-impact callout hook.",
        buildFallbackCopy: ({ hook }) => ({ message: hook }),
      },
      {
        role: "problem",
        kicker: "BOTTLENECK",
        textPosition: "top",
        promptHint: "Name the measurable friction.",
        buildFallbackCopy: ({ objective }) => ({
          message: `Where most teams lose momentum on ${cleanTopic(objective)}`,
        }),
      },
      {
        role: "insight",
        kicker: "THE LEVER",
        textPosition: "top",
        promptHint: "The single highest-leverage change.",
        buildFallbackCopy: ({ supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[0] ??
            "Standardising the core creative workflow removes daily friction",
        }),
      },
      {
        role: "proof",
        kicker: "THE RESULT",
        textPosition: "top",
        promptHint: "Verified outcome tied to the brand.",
        buildFallbackCopy: ({ brandName }) => ({
          message: `Consistent execution every week with ${brandName}`,
        }),
      },
      {
        role: "cta",
        kicker: "START NOW",
        textPosition: "middle",
        promptHint: "Crisp action-oriented CTA.",
        buildFallbackCopy: ({ brandName, callToAction }) => ({
          message: callToAction?.trim() || `Get started with ${brandName}`,
        }),
      },
    ],
  },
  {
    id: "whatsapp-recommendation",
    name: "WhatsApp Chat",
    shortLabel: "WhatsApp",
    tagline: "Relatable friend-to-friend chat thread naturally recommending your brand.",
    category: "storytelling",
    categoryLabel: "Chat Screenshot",
    inspiredBy: "Fastlane",
    narrativeType: "relatable_story",
    defaultVisualMode: "whatsapp_chat",
    defaultSlideCount: 5,
    hookFormula: "Text thread where a friend asks for help with [topic]",
    previewBadge: "WHATSAPP",
    previewHeadline: "why not just try this instead? took 2 mins",
    previewAccent: "#16A34A",
    previewBg: "#ECE5DD",
    beats: [
      {
        role: "hook",
        kicker: "TODAY · 6:40 PM",
        textPosition: "middle",
        promptHint: "Relatable incoming text describing a real frustration.",
        buildFallbackCopy: ({ hook }) => ({ message: hook }),
      },
      {
        role: "problem",
        kicker: "INCOMING",
        textPosition: "middle",
        promptHint: "Follow-up message explaining why the usual way is annoying.",
        buildFallbackCopy: ({ objective }) => ({
          message: `Honestly tired of overcomplicating ${cleanTopic(objective)} every week`,
        }),
      },
      {
        role: "insight",
        kicker: "REPLY",
        textPosition: "middle",
        promptHint: "Friend casually recommends your brand.",
        buildFallbackCopy: ({ brandName, supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[0] ??
            `Why not just use ${brandName}? Saved me hours`,
        }),
      },
      {
        role: "solution",
        kicker: "FOLLOW-UP",
        textPosition: "middle",
        promptHint: "Casual answer showing how easy it is.",
        buildFallbackCopy: ({ brandName }) => ({
          message: `No setup stress either — ${brandName} just handles it`,
        }),
      },
      {
        role: "cta",
        kicker: "SENT ✓✓",
        textPosition: "middle",
        promptHint: "Natural closing reply.",
        buildFallbackCopy: ({ brandName, callToAction }) => ({
          message: callToAction?.trim() || `Ok, trying ${brandName} tonight`,
          supportingCopy: "Link in bio if you want to check it out too.",
        }),
      },
    ],
  },
  {
    id: "ai-chat-recommendation",
    name: "AI Chat Answer",
    shortLabel: "AI Chat",
    tagline: "ChatGPT-style question and answer that recommends your product naturally.",
    category: "product_demo",
    categoryLabel: "AI Chat",
    inspiredBy: "Fastlane",
    narrativeType: "problem_solution",
    defaultVisualMode: "ai_chat_answer",
    defaultSlideCount: 5,
    hookFormula: "Asked AI what actually helps with [topic]...",
    previewBadge: "AI ANSWER",
    previewHeadline: "Yes. Here is the simplest way to fix this right now.",
    previewAccent: "#18181B",
    previewBg: "#FFFFFF",
    beats: [
      {
        role: "hook",
        kicker: "ASK AI",
        textPosition: "top",
        promptHint: "User prompt asking a specific, relatable question.",
        buildFallbackCopy: ({ hook }) => ({ message: hook }),
      },
      {
        role: "insight",
        kicker: "AI ANSWER",
        textPosition: "top",
        promptHint: "Clear, helpful direct answer.",
        buildFallbackCopy: ({ objective, supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[0] ??
            `The fastest way to improve ${cleanTopic(objective)} is keeping it consistent`,
        }),
      },
      {
        role: "solution",
        kicker: "RECOMMENDED",
        textPosition: "top",
        promptHint: "AI explains why your brand fits that exact need.",
        buildFallbackCopy: ({ brandName }) => ({
          message: `${brandName} is built specifically for this without the extra busywork`,
        }),
      },
      {
        role: "demonstration",
        kicker: "HOW TO START",
        textPosition: "top",
        promptHint: "One simple step to get started.",
        buildFallbackCopy: ({ brandName }) => ({
          message: `Start with ${brandName} and see your first draft in minutes`,
        }),
      },
      {
        role: "cta",
        kicker: "TRY IT",
        textPosition: "middle",
        promptHint: "Clean closing CTA.",
        buildFallbackCopy: ({ brandName, callToAction }) => ({
          message: callToAction?.trim() || `Explore ${brandName}`,
        }),
      },
    ],
  },
  {
    id: "plain-text-callout",
    name: "Plain Text Highlight",
    shortLabel: "Plain Text",
    tagline: "Duolingo-style clean white card with one unforgettable accent punchline.",
    category: "viral_hook",
    categoryLabel: "Plain Text",
    inspiredBy: "Fastlane",
    narrativeType: "contrarian_opinion",
    defaultVisualMode: "plain_text_highlight",
    defaultSlideCount: 5,
    hookFormula: "To the person who keeps putting off [topic]:",
    previewBadge: "PLAIN TEXT",
    previewHeadline: "We're sorry it took this long to reach you.",
    previewAccent: "#EA5837",
    previewBg: "#FFFFFF",
    beats: [
      {
        role: "hook",
        kicker: "READ THIS",
        textPosition: "middle",
        promptHint: "Direct, witty opening address.",
        buildFallbackCopy: ({ hook }) => ({ message: hook }),
      },
      {
        role: "problem",
        kicker: "HONESTLY",
        textPosition: "middle",
        promptHint: "Call out the procrastination or friction playfully.",
        buildFallbackCopy: ({ objective }) => ({
          message: `You don't need another complicated plan for ${cleanTopic(objective)}`,
        }),
      },
      {
        role: "insight",
        kicker: "THE TRUTH",
        textPosition: "middle",
        promptHint: "Short, punchy realization.",
        buildFallbackCopy: ({ supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[0] ??
            "Showing up simply beats waiting for perfect every time",
        }),
      },
      {
        role: "solution",
        kicker: "SIMPLE",
        textPosition: "middle",
        promptHint: "One-line brand positioning.",
        buildFallbackCopy: ({ brandName }) => ({
          message: `${brandName} keeps it effortless.`,
        }),
      },
      {
        role: "cta",
        kicker: "YOUR SIGN",
        textPosition: "middle",
        promptHint: "Crisp memorable sign-off.",
        buildFallbackCopy: ({ brandName, callToAction }) => ({
          message: callToAction?.trim() || `See ${brandName} today.`,
        }),
      },
    ],
  },
  {
    id: "email-inbox-note",
    name: "Email Screenshot",
    shortLabel: "Email Note",
    tagline: "Clean iPhone Mail screenshot that stops scrollers with inbox curiosity.",
    category: "storytelling",
    categoryLabel: "Inbox",
    inspiredBy: "Fastlane",
    narrativeType: "founder_story",
    defaultVisualMode: "email_screenshot",
    defaultSlideCount: 5,
    hookFormula: "Subject: Quick update about [topic]",
    previewBadge: "INBOX",
    previewHeadline: "Re: Quick question before this weekend",
    previewAccent: "#2563EB",
    previewBg: "#FFFFFF",
    beats: [
      {
        role: "hook",
        kicker: "SUBJECT",
        textPosition: "top",
        promptHint: "Curiosity-sparking email subject line.",
        buildFallbackCopy: ({ hook }) => ({ message: hook }),
      },
      {
        role: "problem",
        kicker: "THE NOTE",
        textPosition: "top",
        promptHint: "Opening paragraph of the email.",
        buildFallbackCopy: ({ objective }) => ({
          message: `Quick note on how we're simplifying ${cleanTopic(objective)}`,
        }),
      },
      {
        role: "insight",
        kicker: "DETAILS",
        textPosition: "top",
        promptHint: "Key helpful detail.",
        buildFallbackCopy: ({ supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[0] ??
            "Everything is ready to review in one place — no back-and-forth needed",
        }),
      },
      {
        role: "solution",
        kicker: "WHAT'S INSIDE",
        textPosition: "top",
        promptHint: "What the reader gets from your brand.",
        buildFallbackCopy: ({ brandName }) => ({
          message: `Built for you by the team at ${brandName}`,
        }),
      },
      {
        role: "cta",
        kicker: "REPLY",
        textPosition: "middle",
        promptHint: "Warm email sign-off CTA.",
        buildFallbackCopy: ({ brandName, callToAction }) => ({
          message: callToAction?.trim() || `Visit ${brandName}`,
        }),
      },
    ],
  },
  {
    id: "three-signs-checklist",
    name: "3 Signs Checklist",
    shortLabel: "3 Signs",
    tagline: "Crisp numbered visual infographic calling out 3 unmistakable signs.",
    category: "listicle",
    categoryLabel: "Infographic",
    inspiredBy: "Fastlane",
    narrativeType: "educational_list",
    defaultVisualMode: "three_signs_list",
    defaultSlideCount: 5,
    hookFormula: "3 signs it's time to rethink [topic]",
    previewBadge: "3 SIGNS",
    previewHeadline: "3 signs your current workflow is costing you hours",
    previewAccent: "#EA5837",
    previewBg: "#FAF9F7",
    beats: [
      {
        role: "hook",
        kicker: "3 SIGNS",
        textPosition: "top",
        promptHint: "Bold '3 signs...' cover headline.",
        buildFallbackCopy: ({ hook }) => ({ message: hook }),
      },
      {
        role: "problem",
        kicker: "SIGN 01",
        textPosition: "top",
        promptHint: "First unmistakable sign.",
        buildFallbackCopy: ({ objective }) => ({
          message: `You keep starting ${cleanTopic(objective)} from scratch every week`,
        }),
      },
      {
        role: "agitation",
        kicker: "SIGN 02",
        textPosition: "top",
        promptHint: "Second relatable sign.",
        buildFallbackCopy: ({ supportingCopy }) => ({
          message:
            splitInsights(supportingCopy)[0] ??
            "Good ideas sit in your notes app because publishing feels like a chore",
        }),
      },
      {
        role: "solution",
        kicker: "SIGN 03",
        textPosition: "top",
        promptHint: "Third sign + natural bridge to your brand.",
        buildFallbackCopy: ({ brandName }) => ({
          message: `You want consistent results without living on social media — that's why ${brandName} exists`,
        }),
      },
      {
        role: "cta",
        kicker: "FIX IT",
        textPosition: "middle",
        promptHint: "Clear closing action.",
        buildFallbackCopy: ({ brandName, callToAction }) => ({
          message: callToAction?.trim() || `Try ${brandName} today`,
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
    (TIKTOK_SLIDESHOW_VISUAL_MODES as readonly string[]).includes(value)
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

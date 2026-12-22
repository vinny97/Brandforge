import {
  TIKTOK_SLIDESHOW_TEMPLATES,
  type TikTokSlideshowTemplate,
} from "@/lib/creatives/tiktok-slideshow/templates";
import type { TikTokSlideshowVisualMode } from "@/lib/creatives/tiktok-slideshow/types";

export const STUDIO_TEMPLATE_KINDS = [
  "SLIDESHOW",
  "VIDEO_OVERLAY",
  "STATIC_AD",
  "AI_UGC",
] as const;

export type StudioTemplateKind = (typeof STUDIO_TEMPLATE_KINDS)[number];

export const STUDIO_CATEGORIES = [
  { id: "all", label: "All formats" },
  { id: "video_hooks", label: "Video + Text" },
  { id: "chats", label: "Chats & Screenshots" },
  { id: "text_lists", label: "Bold Text & Lists" },
  { id: "static_ads", label: "Static Ads" },
  { id: "ai_creators", label: "AI Creators" },
  { id: "photo_story", label: "Photo & Story" },
  { id: "comparison", label: "Before & After" },
] as const;

export type StudioCategoryId = (typeof STUDIO_CATEGORIES)[number]["id"];

export type TikTokTextOverlayStyle =
  | "classic_outline"
  | "white_box"
  | "subtitle_pill";

export type StudioVideoSceneConfig = {
  sceneLabel: string;
  sceneOptions: ReadonlyArray<{
    id: string;
    label: string;
    detail: string;
    promptCue: string;
  }>;
  brollPrompt: string;
  defaultDurationSeconds: 8 | 10 | 15 | 30;
  defaultOverlayStyle: TikTokTextOverlayStyle;
  defaultAudioMode: "ambient" | "muted";
  previewPalette: {
    bgFrom: string;
    bgVia: string;
    bgTo: string;
    accent: string;
  };
  sampleOverlayText: string;
  reusableBrollUrl?: string | null;
};

export type StaticAdLayoutKey =
  | "us_vs_them"
  | "product_callouts"
  | "review_card"
  | "bold_offer";

export type StudioStaticAdConfig = {
  layoutKey: StaticAdLayoutKey;
  defaultAspectRatio: "4:5" | "9:16";
  defaultBadge: string;
  defaultHeadline: string;
  defaultSubheadline: string;
  defaultBullets: string[];
  defaultCta: string;
  accentHex: string;
  surfaceHex: string;
};

export type StudioAiUgcConfig = {
  personaOptions: ReadonlyArray<{
    id: string;
    label: string;
    detail: string;
    visualCue: string;
  }>;
  defaultDurationSeconds: 8 | 10 | 15 | 30;
  defaultOverlayStyle: TikTokTextOverlayStyle;
  sampleScript: string;
  previewPalette: {
    bgFrom: string;
    bgTo: string;
    accent: string;
  };
};

export type StudioTemplate = {
  id: string;
  slug: string;
  kind: StudioTemplateKind;
  kindLabel: string;
  category: Exclude<StudioCategoryId, "all">;
  categoryLabel: string;
  name: string;
  shortLabel: string;
  tagline: string;
  hookFormula: string;
  defaultPlatform: "TIKTOK" | "INSTAGRAM";
  isFeatured?: boolean;
  isCustom?: boolean;
  sourceReferenceUrl?: string | null;
  previewMediaUrl?: string | null;
  slideshow?: {
    template: TikTokSlideshowTemplate;
    defaultVisualMode: TikTokSlideshowVisualMode;
    defaultSlideCount: number;
  };
  videoOverlay?: StudioVideoSceneConfig;
  staticAd?: StudioStaticAdConfig;
  aiUgc?: StudioAiUgcConfig;
};

function categoryForSlideshow(
  template: TikTokSlideshowTemplate,
): Exclude<StudioCategoryId, "all"> {
  if (
    [
      "whatsapp_chat",
      "ai_chat_answer",
      "iphone_notes",
      "email_screenshot",
    ].includes(template.defaultVisualMode)
  ) {
    return "chats";
  }
  if (
    [
      "plain_text_highlight",
      "three_signs_list",
      "bold_stat_card",
    ].includes(template.defaultVisualMode) ||
    template.id === "hook-listicle" ||
    template.id === "things-i-wish-i-knew"
  ) {
    return "text_lists";
  }
  if (
    [
      "polaroid_scrapbook",
      "tiktok_white_box",
      "magazine_cover",
    ].includes(template.defaultVisualMode) ||
    template.id === "pov-storytime"
  ) {
    return "photo_story";
  }
  if (
    template.defaultVisualMode === "split_before_after" ||
    template.category === "comparison" ||
    template.id === "problem-solution"
  ) {
    return "comparison";
  }
  return "photo_story";
}

const SLIDESHOW_STUDIO_TEMPLATES: StudioTemplate[] =
  TIKTOK_SLIDESHOW_TEMPLATES.map((template) => ({
    id: template.id,
    slug: template.id,
    kind: "SLIDESHOW",
    kindLabel: "Slideshow",
    category: categoryForSlideshow(template),
    categoryLabel: template.categoryLabel,
    name: template.name,
    shortLabel: template.shortLabel,
    tagline: template.tagline,
    hookFormula: template.hookFormula,
    defaultPlatform: "TIKTOK",
    isFeatured: [
      "whatsapp-recommendation",
      "ai-chat-recommendation",
      "plain-text-callout",
      "email-inbox-note",
      "three-signs-checklist",
    ].includes(template.id),
    slideshow: {
      template,
      defaultVisualMode: template.defaultVisualMode,
      defaultSlideCount: template.defaultSlideCount,
    },
  }));

const VIDEO_OVERLAY_STUDIO_TEMPLATES: StudioTemplate[] = [
  {
    id: "video-cutting-fruit",
    slug: "video-cutting-fruit",
    kind: "VIDEO_OVERLAY",
    kindLabel: "Video + Text",
    category: "video_hooks",
    categoryLabel: "Video Hook",
    name: "Cutting Fruit",
    shortLabel: "Cutting Fruit",
    tagline: "Calming kitchen prep B-roll with native TikTok rant or storytime text.",
    hookFormula: "i used to struggle with [topic] every single week until i tried [brand]",
    defaultPlatform: "TIKTOK",
    isFeatured: true,
    videoOverlay: {
      sceneLabel: "Who's cutting",
      sceneOptions: [
        {
          id: "anyone",
          label: "Anyone",
          detail: "A natural home kitchen creator clip.",
          promptCue:
            "Warm overhead-angle home kitchen vertical video of a person calmly slicing bright fresh lemons and strawberries on a wooden cutting board, natural daylight, authentic smartphone footage",
        },
        {
          id: "hands_only",
          label: "Hands POV",
          detail: "Close-up cutting board without showing a face.",
          promptCue:
            "First-person POV vertical video of hands slicing fresh citrus fruit on a rustic wooden cutting board in a sunlit kitchen, crisp smartphone aesthetic",
        },
        {
          id: "brand_photo",
          label: "My brand visual",
          detail: "Slow motion pan across your brand's real photo.",
          promptCue:
            "Subtle cinematic handheld movement over the brand's signature product in warm natural morning light",
        },
      ],
      brollPrompt:
        "Authentic vertical 9:16 smartphone video of a person calmly slicing fresh fruit on a wooden cutting board in a cozy sunlit kitchen, subtle camera grain, natural everyday feel",
      defaultDurationSeconds: 15,
      defaultOverlayStyle: "classic_outline",
      defaultAudioMode: "ambient",
      previewPalette: {
        bgFrom: "#3D2B1F",
        bgVia: "#6E4B2E",
        bgTo: "#241912",
        accent: "#F5C451",
      },
      sampleOverlayText:
        "i used to waste hours every week trying to figure this out until i switched to {brand} and honestly i cannot believe how simple it is now",
    },
  },
  {
    id: "video-morning-coffee",
    slug: "video-morning-coffee",
    kind: "VIDEO_OVERLAY",
    kindLabel: "Video + Text",
    category: "video_hooks",
    categoryLabel: "Video Hook",
    name: "Morning Coffee Pour",
    shortLabel: "Morning Coffee",
    tagline: "Cozy iced coffee or matcha pour clip paired with a quick relatable thought.",
    hookFormula: "unpopular opinion about [topic] that saved me hours",
    defaultPlatform: "TIKTOK",
    isFeatured: true,
    videoOverlay: {
      sceneLabel: "Morning scene",
      sceneOptions: [
        {
          id: "iced_latte",
          label: "Iced coffee pour",
          detail: "Milk swirling into iced espresso in morning sun.",
          promptCue:
            "Aesthetic vertical 9:16 smartphone video pouring oat milk slowly into an iced latte glass on a sunlit countertop, warm morning rays",
        },
        {
          id: "matcha",
          label: "Matcha whisk",
          detail: "Calm ceramic bowl whisking bright green matcha.",
          promptCue:
            "Cozy vertical 9:16 video of hands whisking frothy green matcha in a ceramic bowl on a clean linen table, soft morning window light",
        },
        {
          id: "espresso",
          label: "Cafe counter",
          detail: "Steaming mug placed beside a notebook.",
          promptCue:
            "Warm cafe counter vertical video of a fresh flat white being set down next to an open notebook, soft bokeh background",
        },
      ],
      brollPrompt:
        "Vertical 9:16 aesthetic smartphone video pouring oat milk into an iced coffee glass on a bright kitchen counter in morning sunlight",
      defaultDurationSeconds: 10,
      defaultOverlayStyle: "classic_outline",
      defaultAudioMode: "ambient",
      previewPalette: {
        bgFrom: "#2C211B",
        bgVia: "#7A5842",
        bgTo: "#1F1713",
        accent: "#E8C39E",
      },
      sampleOverlayText:
        "quiet reminder while making coffee: you do not need a complicated routine, {brand} literally handles the hardest part in minutes",
    },
  },
  {
    id: "video-walking-pov",
    slug: "video-walking-pov",
    kind: "VIDEO_OVERLAY",
    kindLabel: "Video + Text",
    category: "video_hooks",
    categoryLabel: "Video Hook",
    name: "Walking & Talking POV",
    shortLabel: "Walking POV",
    tagline: "Casual outdoor walk footage with bold hook text people stop to read.",
    hookFormula: "nobody talks about this part of [topic]",
    defaultPlatform: "TIKTOK",
    videoOverlay: {
      sceneLabel: "Walk setting",
      sceneOptions: [
        {
          id: "city_morning",
          label: "City sidewalk",
          detail: "Golden-hour street walk with gentle motion.",
          promptCue:
            "Casual vertical 9:16 handheld walking POV down a tree-lined neighborhood street in golden afternoon light, natural authentic TikTok feel",
        },
        {
          id: "park_path",
          label: "Park trail",
          detail: "Sunlight through trees on a morning walk.",
          promptCue:
            "Vertical 9:16 handheld morning walk along a peaceful sunlit park path with dappled light, calm natural pace",
        },
      ],
      brollPrompt:
        "Authentic vertical 9:16 handheld smartphone walking POV down a sunlit tree-lined street during golden hour",
      defaultDurationSeconds: 15,
      defaultOverlayStyle: "white_box",
      defaultAudioMode: "ambient",
      previewPalette: {
        bgFrom: "#1E2D24",
        bgVia: "#486352",
        bgTo: "#141D18",
        accent: "#A7F3D0",
      },
      sampleOverlayText:
        "nobody warns you how much time you lose doing this the old way until you try {brand} once",
    },
  },
  {
    id: "video-desk-focus",
    slug: "video-desk-focus",
    kind: "VIDEO_OVERLAY",
    kindLabel: "Video + Text",
    category: "video_hooks",
    categoryLabel: "Video Hook",
    name: "Desk Focus / Founder POV",
    shortLabel: "Desk Focus",
    tagline: "Real workspace or laptop B-roll with an honest founder takeaway.",
    hookFormula: "things i stopped overthinking after switching to [brand]",
    defaultPlatform: "TIKTOK",
    videoOverlay: {
      sceneLabel: "Workspace vibe",
      sceneOptions: [
        {
          id: "sunlit_desk",
          label: "Sunlit desk",
          detail: "Clean wooden desk, laptop, coffee mug.",
          promptCue:
            "Vertical 9:16 authentic smartphone clip of a small business owner typing calmly at a sunlit wooden desk with a ceramic mug",
        },
        {
          id: "late_lamp",
          label: "Cozy evening lamp",
          detail: "Warm desk lamp glow for late-night founder thoughts.",
          promptCue:
            "Cozy vertical 9:16 video of a warm desk lamp illuminating a laptop and notebook in the evening, calm focused atmosphere",
        },
      ],
      brollPrompt:
        "Vertical 9:16 authentic smartphone clip of someone working calmly at a clean sunlit wooden desk with a laptop and coffee cup",
      defaultDurationSeconds: 15,
      defaultOverlayStyle: "subtitle_pill",
      defaultAudioMode: "ambient",
      previewPalette: {
        bgFrom: "#1F2026",
        bgVia: "#3A3C4A",
        bgTo: "#131317",
        accent: "#EA5837",
      },
      sampleOverlayText:
        "small business reality: once we simplified our workflow with {brand}, everything felt ten times calmer",
    },
  },
  {
    id: "video-product-closeup",
    slug: "video-product-closeup",
    kind: "VIDEO_OVERLAY",
    kindLabel: "Video + Text",
    category: "video_hooks",
    categoryLabel: "Product Video",
    name: "Product Slow-Pan Clip",
    shortLabel: "Product Pan",
    tagline: "Turns your real product photo into a smooth 9:16 video with TikTok captions.",
    hookFormula: "the little detail on [brand] everyone asks about",
    defaultPlatform: "TIKTOK",
    videoOverlay: {
      sceneLabel: "Camera motion",
      sceneOptions: [
        {
          id: "slow_orbit",
          label: "Gentle zoom & pan",
          detail: "Smooth handheld showcase of your real product.",
          promptCue:
            "Smooth slow-motion handheld close-up pan showcasing the product texture and craftsmanship in soft studio daylight",
        },
        {
          id: "unboxing",
          label: "Hands unboxing",
          detail: "Natural table-top reveal on warm neutral surface.",
          promptCue:
            "Vertical 9:16 natural tabletop unboxing video revealing the product cleanly in warm daylight",
        },
      ],
      brollPrompt:
        "Vertical 9:16 smooth slow-pan close-up video showcasing the product on a warm minimalist surface in soft natural light",
      defaultDurationSeconds: 8,
      defaultOverlayStyle: "white_box",
      defaultAudioMode: "ambient",
      previewPalette: {
        bgFrom: "#272320",
        bgVia: "#524942",
        bgTo: "#171412",
        accent: "#EA5837",
      },
      sampleOverlayText:
        "everyone asks what makes {brand} feel different in person — look closely at this",
    },
  },
  {
    id: "video-before-after-reveal",
    slug: "video-before-after-reveal",
    kind: "VIDEO_OVERLAY",
    kindLabel: "Video + Text",
    category: "comparison",
    categoryLabel: "Video Reveal",
    name: "Before / After Reveal Clip",
    shortLabel: "Before / After",
    tagline: "Two-beat video hook showing the frustrating before and clean after.",
    hookFormula: "wait for the switch at the end",
    defaultPlatform: "TIKTOK",
    videoOverlay: {
      sceneLabel: "Reveal pacing",
      sceneOptions: [
        {
          id: "quick_cut",
          label: "Fast 10s reveal",
          detail: "3 seconds of the problem, 7 seconds of the clean result.",
          promptCue:
            "Vertical 9:16 crisp before-and-after transformation video starting cluttered and cutting smoothly to a bright organized result",
        },
        {
          id: "slow_reveal",
          label: "15s story reveal",
          detail: "Builds tension before showing the final result.",
          promptCue:
            "Vertical 9:16 satisfying transformation clip building up to a clean polished finished result in warm daylight",
        },
      ],
      brollPrompt:
        "Vertical 9:16 satisfying before-and-after transformation clip moving from everyday clutter to a clean, polished outcome in natural daylight",
      defaultDurationSeconds: 10,
      defaultOverlayStyle: "classic_outline",
      defaultAudioMode: "ambient",
      previewPalette: {
        bgFrom: "#1A1B20",
        bgVia: "#363842",
        bgTo: "#111114",
        accent: "#EA5837",
      },
      sampleOverlayText:
        "how it looked before vs. 10 minutes after switching to {brand}",
    },
  },
];

const STATIC_AD_STUDIO_TEMPLATES: StudioTemplate[] = [
  {
    id: "static-us-vs-them",
    slug: "static-us-vs-them",
    kind: "STATIC_AD",
    kindLabel: "Static Ad",
    category: "static_ads",
    categoryLabel: "Comparison Ad",
    name: "Us vs. Them Card",
    shortLabel: "Us vs. Them",
    tagline: "High-converting 2-column checkmark comparison built for feeds and ads.",
    hookFormula: "Why people switch to [brand]",
    defaultPlatform: "INSTAGRAM",
    isFeatured: true,
    staticAd: {
      layoutKey: "us_vs_them",
      defaultAspectRatio: "4:5",
      defaultBadge: "SIDE BY SIDE",
      defaultHeadline: "The easier way to get it done",
      defaultSubheadline: "Compare the everyday difference in seconds.",
      defaultBullets: [
        "Set up in minutes with zero guesswork",
        "Consistent quality every single time",
        "Honest, straightforward pricing",
      ],
      defaultCta: "Switch to {brand}",
      accentHex: "#EA5837",
      surfaceHex: "#FAF9F7",
    },
  },
  {
    id: "static-product-callouts",
    slug: "static-product-callouts",
    kind: "STATIC_AD",
    kindLabel: "Static Ad",
    category: "static_ads",
    categoryLabel: "Product Ad",
    name: "Product Callout Diagram",
    shortLabel: "Product Callouts",
    tagline: "Centered hero showcase with 3 scannable feature callout pills.",
    hookFormula: "3 details people notice first about [brand]",
    defaultPlatform: "INSTAGRAM",
    staticAd: {
      layoutKey: "product_callouts",
      defaultAspectRatio: "4:5",
      defaultBadge: "BUILT BETTER",
      defaultHeadline: "Designed for real everyday use",
      defaultSubheadline: "Every detail intentional, nothing extra.",
      defaultBullets: [
        "Thoughtful materials",
        "Ready in seconds",
        "Made to last daily",
      ],
      defaultCta: "Explore {brand}",
      accentHex: "#EA5837",
      surfaceHex: "#FAF9F7",
    },
  },
  {
    id: "static-review-card",
    slug: "static-review-card",
    kind: "STATIC_AD",
    kindLabel: "Static Ad",
    category: "static_ads",
    categoryLabel: "Social Proof",
    name: "Customer Quote Card",
    shortLabel: "Customer Quote",
    tagline: "Clean editorial highlight card turning real customer words into a feed post.",
    hookFormula: "What customers say after trying [brand]",
    defaultPlatform: "INSTAGRAM",
    staticAd: {
      layoutKey: "review_card",
      defaultAspectRatio: "4:5",
      defaultBadge: "CUSTOMER NOTE",
      defaultHeadline: "“I wish we had found this months ago — it immediately saved us hours.”",
      defaultSubheadline: "Replace with your real customer quote before posting.",
      defaultBullets: ["Real feedback", "Zero fluff"],
      defaultCta: "See why people stay",
      accentHex: "#EA5837",
      surfaceHex: "#FFFFFF",
    },
  },
  {
    id: "static-bold-offer",
    slug: "static-bold-offer",
    kind: "STATIC_AD",
    kindLabel: "Static Ad",
    category: "static_ads",
    categoryLabel: "Promo Poster",
    name: "Bold Offer Poster",
    shortLabel: "Offer Poster",
    tagline: "Editorial announcement card for launches, seasonal drops, or bookings.",
    hookFormula: "Now open at [brand]",
    defaultPlatform: "INSTAGRAM",
    staticAd: {
      layoutKey: "bold_offer",
      defaultAspectRatio: "4:5",
      defaultBadge: "NEW THIS WEEK",
      defaultHeadline: "Fresh arrival, ready when you are.",
      defaultSubheadline: "Simple, direct announcement tailored to your brand palette.",
      defaultBullets: ["Limited availability", "Book or shop online"],
      defaultCta: "Visit {brand}",
      accentHex: "#EA5837",
      surfaceHex: "#18181B",
    },
  },
];

const AI_UGC_STUDIO_TEMPLATES: StudioTemplate[] = [
  {
    id: "ugc-creator-rec",
    slug: "ugc-creator-rec",
    kind: "AI_UGC",
    kindLabel: "AI Creator",
    category: "ai_creators",
    categoryLabel: "Creator Clip",
    name: "Creator Recommendation",
    shortLabel: "Creator Rec",
    tagline: "Relatable creator-style talking clip recommending your brand with captions.",
    hookFormula: "okay wait, if you haven't tried [brand] yet listen to this",
    defaultPlatform: "TIKTOK",
    isFeatured: true,
    aiUgc: {
      personaOptions: [
        {
          id: "everyday_customer",
          label: "Everyday Customer",
          detail: "Warm, natural home setting like a friend on FaceTime.",
          visualCue:
            "Friendly everyday person in casual knitwear talking naturally to a handheld phone camera in a bright living room, soft window light, authentic UGC feel",
        },
        {
          id: "founder_desk",
          label: "Small Business Founder",
          detail: "Honest behind-the-scenes studio or shop vibe.",
          visualCue:
            "Approachable founder speaking candidly to camera in a warm sunlit studio workspace, natural expression, genuine smartphone UGC framing",
        },
        {
          id: "friendly_expert",
          label: "Friendly Specialist",
          detail: "Clear, trustworthy explainer tone in natural daylight.",
          visualCue:
            "Confident, approachable specialist in smart-casual attire explaining a helpful tip directly to camera in a bright modern room",
        },
      ],
      defaultDurationSeconds: 15,
      defaultOverlayStyle: "subtitle_pill",
      sampleScript:
        "honestly if you are still doing this the hard way, just try {brand} for one week and thank me later",
      previewPalette: {
        bgFrom: "#2B2623",
        bgTo: "#181615",
        accent: "#EA5837",
      },
    },
  },
  {
    id: "ugc-hot-take",
    slug: "ugc-hot-take",
    kind: "AI_UGC",
    kindLabel: "AI Creator",
    category: "ai_creators",
    categoryLabel: "Hot Take",
    name: "Street Hot Take",
    shortLabel: "Hot Take",
    tagline: "Punchy Q&A hook format with bold lower-third captions that spark comments.",
    hookFormula: "quick question: what's one switch you'd never go back from?",
    defaultPlatform: "TIKTOK",
    aiUgc: {
      personaOptions: [
        {
          id: "street_casual",
          label: "Outdoor Street",
          detail: "Candid sidewalk interview framing in daylight.",
          visualCue:
            "Candid vertical 9:16 outdoor street interview style shot in soft afternoon daylight, expressive natural reaction, authentic handheld camera feel",
        },
        {
          id: "cafe_chat",
          label: "Coffee Shop Chat",
          detail: "Relaxed across-the-table conversation look.",
          visualCue:
            "Vertical 9:16 candid coffee shop table conversation shot, warm natural light, authentic documentary TikTok aesthetic",
        },
      ],
      defaultDurationSeconds: 10,
      defaultOverlayStyle: "white_box",
      sampleScript:
        "Q: what is one switch that actually saved you time this year? A: honestly {brand}, hands down.",
      previewPalette: {
        bgFrom: "#1C242B",
        bgTo: "#11161A",
        accent: "#F59E0B",
      },
    },
  },
];

export const BUILT_IN_STUDIO_TEMPLATES: StudioTemplate[] = [
  // Put a balanced mix of featured formats at the top so the masonry gallery feels rich immediately
  VIDEO_OVERLAY_STUDIO_TEMPLATES[0], // Cutting Fruit
  ...SLIDESHOW_STUDIO_TEMPLATES.slice(0, 5), // 5 Fastlane iconic slideshows
  STATIC_AD_STUDIO_TEMPLATES[0], // Us vs. Them
  VIDEO_OVERLAY_STUDIO_TEMPLATES[1], // Morning Coffee Pour
  AI_UGC_STUDIO_TEMPLATES[0], // Creator Recommendation
  STATIC_AD_STUDIO_TEMPLATES[1], // Product Callout Diagram
  VIDEO_OVERLAY_STUDIO_TEMPLATES[2], // Walking POV
  ...SLIDESHOW_STUDIO_TEMPLATES.slice(5, 9), // 4 Canva-style slideshows
  STATIC_AD_STUDIO_TEMPLATES[2], // Customer Quote Card
  VIDEO_OVERLAY_STUDIO_TEMPLATES[3], // Desk Focus
  AI_UGC_STUDIO_TEMPLATES[1], // Street Hot Take
  VIDEO_OVERLAY_STUDIO_TEMPLATES[4], // Product Slow-Pan
  STATIC_AD_STUDIO_TEMPLATES[3], // Bold Offer Poster
  VIDEO_OVERLAY_STUDIO_TEMPLATES[5], // Before / After Reveal
  ...SLIDESHOW_STUDIO_TEMPLATES.slice(9), // Remaining 8 slideshows
];

export function getBuiltInStudioTemplates(): StudioTemplate[] {
  return BUILT_IN_STUDIO_TEMPLATES;
}

export function getStudioTemplateBySlug(
  slug: string,
  extraTemplates: StudioTemplate[] = [],
): StudioTemplate | undefined {
  const normalized = slug.trim().toLowerCase();
  return (
    extraTemplates.find((item) => item.slug.toLowerCase() === normalized) ??
    BUILT_IN_STUDIO_TEMPLATES.find(
      (item) =>
        item.slug.toLowerCase() === normalized ||
        item.id.toLowerCase() === normalized,
    )
  );
}

export function filterStudioTemplates(
  templates: StudioTemplate[],
  options: {
    category?: StudioCategoryId;
    kind?: StudioTemplateKind | "ALL";
  },
): StudioTemplate[] {
  return templates.filter((item) => {
    if (options.kind && options.kind !== "ALL" && item.kind !== options.kind) {
      return false;
    }
    if (options.category && options.category !== "all" && item.category !== options.category) {
      return false;
    }
    return true;
  });
}

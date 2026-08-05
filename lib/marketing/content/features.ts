export type FeatureId =
  | "website-intelligence"
  | "creative-intelligence"
  | "autopilot"
  | "scheduling";

export type FeatureContent = {
  id: FeatureId;
  href: `/${FeatureId}`;
  name: string;
  badge: string;
  heroTitle: string;
  heroHighlight?: string;
  heroBody: string;
  metaTitle: string;
  metaDescription: string;
  promise: string;
  sections: {
    badge: string;
    title: string;
    body?: string;
    items: { title: string; body: string }[];
  }[];
  proof: { title: string; body: string }[];
  ctaTitle: string;
  ctaBody: string;
};

export const features: FeatureContent[] = [
  {
    id: "website-intelligence",
    href: "/website-intelligence",
    name: "Website Intelligence",
    badge: "Website Intelligence",
    heroTitle: "Your website becomes the source of truth",
    heroHighlight: "for every post.",
    heroBody:
      "BrandForge scans your site, extracts products, services, tone and assets, then asks you to confirm what is right. Nothing important is silently overwritten.",
    metaTitle: "Website Intelligence — learn the brand from your site",
    metaDescription:
      "See how BrandForge scans your website, extracts brand facts, shows sources, and keeps customer-confirmed details protected.",
    promise:
      "Enter a URL. Review a clear brand profile. Use that profile for every channel.",
    sections: [
      {
        badge: "What we scan",
        title: "Evidence from the pages that define the business",
        body: "Website Intelligence is built for accuracy, not guesswork from a short prompt.",
        items: [
          {
            title: "Products and services",
            body: "Offerings, prices when present, and how the business describes what it sells.",
          },
          {
            title: "Audience and positioning",
            body: "Who the site talks to, what promises it makes, and the category it belongs in.",
          },
          {
            title: "Tone and visual cues",
            body: "Language patterns, colours, photography style and brand assets discovered on the site.",
          },
          {
            title: "Source pages",
            body: "Findings stay linked to the pages they came from so you can verify the trail.",
          },
        ],
      },
      {
        badge: "You stay in control",
        title: "Confirm, correct, then protect",
        items: [
          {
            title: "Review before use",
            body: "Core profile details are proposed for confirmation during onboarding.",
          },
          {
            title: "No silent overwrites",
            body: "Once you confirm a fact, later scans stay proposed unless you accept a change.",
          },
          {
            title: "Deep scan improves over time",
            body: "Richer research can add depth after the first preview without resetting your edits.",
          },
          {
            title: "Website images as assets",
            body: "Discovered media can be reviewed and used as brand assets for later creative.",
          },
        ],
      },
    ],
    proof: [
      {
        title: "Website",
        body: "The live site BrandForge scanned.",
      },
      {
        title: "Extracted profile",
        body: "Offers, audience, tone and assets ready for review.",
      },
      {
        title: "Approved truth",
        body: "What you confirm becomes the foundation for content.",
      },
    ],
    ctaTitle: "See what BrandForge learns from your website.",
    ctaBody:
      "Start with a free website preview. Choose a plan when you are ready to schedule and keep generating.",
  },
  {
    id: "creative-intelligence",
    href: "/creative-intelligence",
    name: "Creative Intelligence",
    badge: "Creative Intelligence",
    heroTitle: "From brand truth to",
    heroHighlight: "channel-ready creative.",
    heroBody:
      "Creative Intelligence turns what BrandForge knows about the business into goals, concepts and platform-specific posts — not one caption pasted six times.",
    metaTitle: "Creative Intelligence — concepts built for each channel",
    metaDescription:
      "Learn how BrandForge picks opportunities, builds channel-specific concepts, uses brand assets, and avoids repetitive content.",
    promise:
      "One business moment becomes different treatments for Instagram, TikTok, LinkedIn, X, YouTube and Facebook.",
    sections: [
      {
        badge: "How ideas are chosen",
        title: "Strategy before pixels",
        items: [
          {
            title: "Spot the opportunity",
            body: "Product updates, offers, educational angles and local moments become the starting point.",
          },
          {
            title: "Pick a goal",
            body: "Awareness, trust, consideration or conversion shapes the format and the message.",
          },
          {
            title: "Build channel concepts",
            body: "Hooks, length, structure and creative change by platform instead of one generic draft.",
          },
          {
            title: "Reduce repetition",
            body: "Recent posts and approved history help avoid saying the same thing every week.",
          },
        ],
      },
      {
        badge: "How creative is made",
        title: "Assets, formats and brand guardrails",
        items: [
          {
            title: "Use real brand media first",
            body: "Website and library assets take priority before licensed stock is considered.",
          },
          {
            title: "Format by channel",
            body: "Carousels, single posts, slideshows, founder notes and community updates are not treated as one template.",
          },
          {
            title: "Score and rank ideas",
            body: "Where enabled, concepts can be prioritised so the best options surface first.",
          },
          {
            title: "Learn from edits",
            body: "What you approve, rewrite or reject becomes signal for the next batch.",
          },
        ],
      },
    ],
    proof: [
      {
        title: "Instagram carousel",
        body: "Multi-slide teaching post with on-brand visuals.",
      },
      {
        title: "TikTok slideshow",
        body: "Hook-led frames with short copy and a clear payoff.",
      },
      {
        title: "LinkedIn founder note",
        body: "Longer narrative for professional audiences.",
      },
      {
        title: "X launch update",
        body: "Compressed shipping note rooted in product truth.",
      },
    ],
    ctaTitle: "Generate creative that matches how each platform works.",
    ctaBody:
      "Preview free from your website, then continue on a plan when you want full weeks of content.",
  },
  {
    id: "autopilot",
    href: "/autopilot",
    name: "Autopilot",
    badge: "Autopilot",
    heroTitle: "Automation with approval controls,",
    heroHighlight: "not uncontrolled posting.",
    heroBody:
      "Autopilot keeps content moving after you are comfortable with the quality. You choose what needs review, what can publish, and when to pause.",
    metaTitle: "Autopilot — scheduled content with approval controls",
    metaDescription:
      "BrandForge Autopilot keeps social content moving with approval modes, pause controls, credit protection and brand safeguards.",
    promise:
      "Set the rules once. Review when you want. Pause anytime.",
    sections: [
      {
        badge: "Trust first",
        title: "You decide how much automation is allowed",
        items: [
          {
            title: "Approval modes",
            body: "Start with review-required drafts. Widen automation only when the work consistently looks right.",
          },
          {
            title: "Always-review options",
            body: "Sensitive posts, promos or high-stakes updates can stay manual even when Autopilot is on.",
          },
          {
            title: "Pause and resume",
            body: "Stop the queue instantly when the business is busy or the message needs a reset.",
          },
          {
            title: "Brand safeguards",
            body: "Confirmed brand profile and offer truth stay at the centre of what gets drafted.",
          },
        ],
      },
      {
        badge: "How it runs",
        title: "Weekly plans, campaigns and notifications",
        items: [
          {
            title: "Generation cadence",
            body: "Autopilot prepares upcoming work so the calendar does not go empty mid-week.",
          },
          {
            title: "Campaigns and weekly plans",
            body: "Coordinate launches and themes instead of scattering unrelated one-off posts.",
          },
          {
            title: "Credit protection",
            body: "Generation respects plan capacity so automation cannot quietly burn through credits.",
          },
          {
            title: "Failure handling",
            body: "Failed publishes and blocked jobs surface for recovery instead of failing silently.",
          },
        ],
      },
    ],
    proof: [
      {
        title: "Control panel",
        body: "Approval setting, pause control and upcoming queue in one place.",
      },
      {
        title: "Needs review",
        body: "Posts waiting for a human yes before anything goes live.",
      },
      {
        title: "Ready to publish",
        body: "Approved work scheduled for the channels you have connected.",
      },
    ],
    ctaTitle: "Keep the calendar moving without losing control.",
    ctaBody:
      "Generate a free preview first. Turn on Autopilot after you trust the output.",
  },
  {
    id: "scheduling",
    href: "/scheduling",
    name: "Scheduling",
    badge: "Scheduling",
    heroTitle: "One calendar for drafts,",
    heroHighlight: "approvals and publish times.",
    heroBody:
      "See what is ready, what needs a decision, and what is already scheduled — by channel, status and campaign — without jumping between apps.",
    metaTitle: "Scheduling — content calendar for every channel",
    metaDescription:
      "Plan BrandForge posts in one calendar with draft, needs-review and scheduled states, channel-specific times and approval status.",
    promise:
      "Review the week once. Reschedule in seconds. Publish with clear status.",
    sections: [
      {
        badge: "Calendar clarity",
        title: "Statuses that match how work actually moves",
        items: [
          {
            title: "Draft, needs review, scheduled",
            body: "Know what still needs your taste, and what is already locked in.",
          },
          {
            title: "Channel-specific timing",
            body: "Plan Instagram, TikTok, LinkedIn, X, YouTube and Facebook without one generic time slot.",
          },
          {
            title: "Campaign grouping",
            body: "Keep launch weeks and themes together so the story stays coherent.",
          },
          {
            title: "Reschedule without rebuild",
            body: "Move a post when the week changes without starting from a blank page.",
          },
        ],
      },
      {
        badge: "Publishing support",
        title: "Honest about what connects today",
        body: "BrandForge plans content across major channels. Direct publish support is strongest on Instagram and TikTok today, with additional networks available as connections complete production rollout.",
        items: [
          {
            title: "Direct publishing where supported",
            body: "Connected accounts can receive approved posts when the integration is live for that channel.",
          },
          {
            title: "Plan everywhere else",
            body: "Even when a channel is planning-first, you still get copy, creative direction and schedule structure.",
          },
          {
            title: "Failed-post recovery",
            body: "Publishing issues surface so you can retry or adjust instead of guessing.",
          },
          {
            title: "Approval status always visible",
            body: "Nothing should look “live” unless it has actually been approved for that path.",
          },
        ],
      },
    ],
    proof: [
      {
        title: "Week view",
        body: "Seven days of status at a glance.",
      },
      {
        title: "Channel filter",
        body: "Focus on one network when you need to tidy a specific feed.",
      },
      {
        title: "Approval trail",
        body: "See what still needs a human decision.",
      },
    ],
    ctaTitle: "Put the week in one calm view.",
    ctaBody:
      "Start with a free website preview, then use scheduling once you choose a plan.",
  },
];

export function getFeature(id: FeatureId) {
  const feature = features.find((item) => item.id === id);
  if (!feature) throw new Error(`Unknown feature: ${id}`);
  return feature;
}

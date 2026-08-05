export type SolutionId = "saas-marketing" | "small-business-marketing";

export type SolutionContent = {
  id: SolutionId;
  href: `/${SolutionId}`;
  name: string;
  badge: string;
  heroTitle: string;
  heroHighlight?: string;
  heroBody: string;
  metaTitle: string;
  metaDescription: string;
  painPoints: { title: string; body: string }[];
  outcomes: { title: string; body: string }[];
  useCases: { title: string; body: string }[];
  ctaTitle: string;
  ctaBody: string;
};

export const solutions: SolutionContent[] = [
  {
    id: "saas-marketing",
    href: "/saas-marketing",
    name: "SaaS Marketing",
    badge: "For founders shipping products",
    heroTitle: "Marketing for founders who are",
    heroHighlight: "busy shipping.",
    heroBody:
      "Turn product updates, customer pain points and launch moments into a consistent multi-channel presence — without hiring a full marketing team.",
    metaTitle: "SaaS marketing content for busy founders",
    metaDescription:
      "BrandForge helps SaaS founders create launch content, build-in-public posts, thought leadership and product stories while they ship.",
    painPoints: [
      {
        title: "Shipping eats the calendar",
        body: "The product moves. Marketing slips. The feed goes quiet right when momentum matters.",
      },
      {
        title: "Every channel wants a different version",
        body: "LinkedIn wants depth. X wants compression. Instagram wants visuals. Rebuilding the same idea burns time.",
      },
      {
        title: "Generic AI content does not convert",
        body: "Buyers can smell fluff. Your content needs product truth, not filler.",
      },
    ],
    outcomes: [
      {
        title: "Launch-ready content",
        body: "Feature launches and updates become posts, threads and carousels fast.",
      },
      {
        title: "Build-in-public rhythm",
        body: "Stay visible with shipping notes and founder insight without living on social.",
      },
      {
        title: "Thought leadership that sounds real",
        body: "Authority posts rooted in what you are actually learning.",
      },
    ],
    useCases: [
      {
        title: "Feature launches",
        body: "Example path: team permissions launch becomes a LinkedIn lesson, X release note, Instagram carousel, TikTok slideshow and a scheduled campaign week.",
      },
      {
        title: "Customer pain points",
        body: "Turn support themes and product truth into useful educational content.",
      },
      {
        title: "Product screenshots and demos",
        body: "Use product UI as the hero of visual posts and explainers.",
      },
      {
        title: "Launch campaigns",
        body: "Plan a week of coordinated posts around a release, waitlist or pricing change.",
      },
    ],
    ctaTitle: "Ship the product. Let BrandForge keep the story moving.",
    ctaBody:
      "Enter your product website for a free preview of founder-ready posts, then choose a plan to schedule and keep generating.",
  },
  {
    id: "small-business-marketing",
    href: "/small-business-marketing",
    name: "Small Business Marketing",
    badge: "For local and growing businesses",
    heroTitle: "Social media that keeps up with",
    heroHighlight: "your business.",
    heroBody:
      "For salons, local services, ecommerce, hospitality and professional businesses that need consistent content without another full-time job. Keep your most important channels active while you run the business.",
    metaTitle: "Small business social media content that stays consistent",
    metaDescription:
      "BrandForge helps small businesses create and plan social content for Instagram, Facebook, TikTok and more so marketing keeps up with the work.",
    painPoints: [
      {
        title: "The day job comes first",
        body: "Clients, service and operations win. Social gets whatever energy is left.",
      },
      {
        title: "Blank page fatigue",
        body: "Knowing you should post is easy. Knowing what to say every week is not.",
      },
      {
        title: "Inconsistent presence",
        body: "Bursts of activity followed by silence make the brand feel less established than it is.",
      },
    ],
    outcomes: [
      {
        title: "A calmer weekly rhythm",
        body: "Review a planned week instead of inventing posts under pressure.",
      },
      {
        title: "Content that looks local and real",
        body: "Posts shaped around services, offers, atmosphere and proof — not generic stock energy.",
      },
      {
        title: "Channels that stay active",
        body: "Keep Instagram, Facebook and other key channels active while you run the business.",
      },
    ],
    useCases: [
      {
        title: "Salons and beauty",
        body: "Finish posts, seasonal offers and service education rooted in real treatments.",
      },
      {
        title: "Local services",
        body: "Trust-building posts that explain the work and make booking feel easy.",
      },
      {
        title: "Hospitality",
        body: "Menus, events, atmosphere and last-minute availability content.",
      },
      {
        title: "Ecommerce and retail",
        body: "Product drops, restocks and lifestyle posts that keep the brand present.",
      },
    ],
    ctaTitle: "Keep showing up online without burning the evening.",
    ctaBody:
      "Enter your website for a free preview, then choose a plan to schedule and keep generating content that matches the business you run.",
  },
];

export function getSolution(id: SolutionId): SolutionContent {
  const solution = solutions.find((item) => item.id === id);
  if (!solution) {
    throw new Error(`Unknown solution: ${id}`);
  }
  return solution;
}

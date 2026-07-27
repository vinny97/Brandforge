export const productConfig = {
  name: "BrandForge",
  appUrl:
    process.env.NEXT_PUBLIC_APP_URL ?? "https://brandforge-q23p.onrender.com",
  tagline: "Your next seven days of content, handled.",
  description:
    "BrandForge creates a complete week of content for Instagram, TikTok, X and YouTube around your business, ready to review and schedule with connected publishing where supported.",
} as const;

export const appNavigation = [
  { href: "/app", label: "Home", icon: "home", section: "main" },
  {
    href: "/app/autopilot",
    label: "Autopilot",
    icon: "autopilot",
    section: "main",
  },
  {
    href: "/app/calendar",
    label: "Calendar",
    icon: "calendar",
    section: "main",
  },
  { href: "/app/library", label: "Posts", icon: "posts", section: "main" },
  { href: "/app/ideas", label: "Ideas", icon: "ideas", section: "main" },
  {
    href: "/app/campaigns",
    label: "Campaigns",
    icon: "campaigns",
    section: "main",
  },
  { href: "/app/brands", label: "Brand", icon: "brand", section: "business" },
  {
    href: "/app/brand/brain",
    label: "Brand Brain",
    icon: "brain",
    section: "business",
  },
  {
    href: "/app/brand/business-intelligence",
    label: "Business Intelligence",
    icon: "intelligence",
    section: "business",
    feature: "brandKnowledgeV2",
  },
  {
    href: "/app/brand/website-intelligence",
    label: "Website Intelligence",
    icon: "websiteIntelligence",
    section: "business",
    feature: "websiteIntelligenceV1",
  },
  {
    href: "/app/settings",
    label: "Integrations & autopilot",
    icon: "settings",
    section: "business",
  },
  { href: "/app/team", label: "Team", icon: "team", section: "business" },
] as const;

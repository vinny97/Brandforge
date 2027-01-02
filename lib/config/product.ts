export const productConfig = {
  name: "BrandForge",
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "https://brand-forge.co.uk",
  tagline: "Your next seven days of content, handled.",
  description:
    "BrandForge creates a complete week of content for Instagram, TikTok, X and YouTube around your business, ready to review and schedule with connected publishing where supported.",
} as const;

export const appNavigation = [
  { href: "/app", label: "Home", icon: "home", section: "main" },
  { href: "/app/studio", label: "Studio", icon: "templates", section: "main" },
  {
    href: "/app/inbox",
    label: "Inbox",
    icon: "inbox",
    section: "main",
  },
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
    href: "/app/inspiration",
    label: "Inspiration & insights",
    icon: "inspiration",
    section: "main",
  },
  {
    href: "/app/campaigns",
    label: "Campaigns",
    icon: "campaigns",
    section: "main",
  },
  { href: "/app/brands", label: "Brand", icon: "brand", section: "business" },
  {
    href: "/app/brand/business-intelligence",
    label: "Intelligence",
    icon: "intelligence",
    section: "business",
  },
  {
    href: "/app/settings",
    label: "Integrations",
    icon: "settings",
    section: "business",
  },
  { href: "/app/team", label: "Team", icon: "team", section: "business" },
  {
    href: "/app/settings/account",
    label: "Account",
    icon: "account",
    section: "settings",
  },
] as const;

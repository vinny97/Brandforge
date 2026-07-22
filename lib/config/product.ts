export const productConfig = {
  name: "BrandForge",
  tagline: "Your AI Creative Employee.",
  description:
    "A creative workspace that learns your business and turns clear briefs into polished, on-brand marketing.",
} as const;

export const appNavigation = [
  { href: "/app", label: "Home", icon: "home", section: "main" },
  {
    href: "/app/calendar",
    label: "Calendar",
    icon: "calendar",
    section: "main",
  },
  { href: "/app/library", label: "Posts", icon: "posts", section: "main" },
  { href: "/app/create", label: "Create", icon: "create", section: "main" },
  { href: "/app/brands", label: "Brand", icon: "brand", section: "business" },
  {
    href: "/app/settings",
    label: "Integrations & autopilot",
    icon: "settings",
    section: "business",
  },
  { href: "/app/team", label: "Team", icon: "team", section: "business" },
] as const;

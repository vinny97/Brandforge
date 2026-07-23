export const productConfig = {
  name: "BrandForge",
  appUrl:
    process.env.NEXT_PUBLIC_APP_URL ?? "https://brandforge-q23p.onrender.com",
  tagline: "Your next seven days of content, handled.",
  description:
    "BrandForge creates your posts, writes the captions and fills your content calendar—so you can run the business while your content keeps moving.",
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
    href: "/app/settings",
    label: "Integrations & autopilot",
    icon: "settings",
    section: "business",
  },
  { href: "/app/team", label: "Team", icon: "team", section: "business" },
] as const;

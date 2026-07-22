export const productConfig = {
  name: "BrandForge",
  tagline: "Your AI Creative Employee.",
  description:
    "A creative workspace that learns your business and turns clear briefs into polished, on-brand marketing.",
} as const;

export const appNavigation = [
  { href: "/app", label: "Home" },
  { href: "/app/create", label: "Create" },
  { href: "/app/projects", label: "Projects" },
  { href: "/app/library", label: "Library" },
  { href: "/app/brands", label: "Brands" },
  { href: "/app/settings", label: "Settings" },
] as const;

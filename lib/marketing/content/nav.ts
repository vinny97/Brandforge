export const platformLinks = [
  { href: "/instagram", label: "Instagram" },
  { href: "/tiktok", label: "TikTok" },
  { href: "/x", label: "X / Twitter" },
  { href: "/linkedin", label: "LinkedIn" },
  { href: "/youtube", label: "YouTube" },
  { href: "/facebook", label: "Facebook" },
] as const;

export const featureLinks = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/how-it-works#website-intelligence", label: "Website Intelligence" },
  { href: "/how-it-works#create", label: "Creative Intelligence" },
  { href: "/how-it-works#autopilot", label: "Autopilot" },
  { href: "/how-it-works#plan", label: "Scheduling" },
] as const;

export const solutionLinks = [
  ...platformLinks,
  { href: "/saas-marketing", label: "SaaS Marketing" },
  { href: "/small-business-marketing", label: "Small Business Marketing" },
] as const;

export const resourceLinks = [
  { href: "/blog", label: "Blog" },
  { href: "/how-it-works", label: "How it works" },
  { href: "/pricing", label: "Pricing" },
] as const;

export const companyLinks = [
  { href: "/blog", label: "Blog" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/login", label: "Log in" },
] as const;

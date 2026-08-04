import { platformTeasers } from "./platforms";

export const homepageContent = {
  meta: {
    title: "Create content while you build",
    description:
      "BrandForge learns your business and creates scroll-stopping posts for every platform — on brand, on trend, and on time.",
  },
  hero: {
    badge: "AI-powered marketing",
    titleLead: "Create content",
    titleAccent: "while you build.",
    body: "BrandForge learns your business and creates scroll-stopping posts for every platform—on brand, on trend, and on time.",
    inputPlaceholder: "yourbusiness.com",
    ctaLabel: "Generate My Content",
    worksWithLabel: "Works with",
  },
  steps: {
    badge: "How it works",
    title: "Three simple steps",
    subtitle: "From website to weeks of content in minutes.",
    items: [
      {
        number: "01",
        title: "Add your website",
        body: "Tell us your domain and goals. Our AI learns your business, voice, and audience.",
      },
      {
        number: "02",
        title: "Review your first posts",
        body: "Get tailored post ideas and previews across all platforms. Edit anything you’d like.",
      },
      {
        number: "03",
        title: "Approve and publish",
        body: "Schedule or publish instantly. We handle the rest—consistently and on brand.",
      },
    ],
  },
  platforms: {
    badge: "Platform pages",
    title: "Dedicated pages for every platform",
    subtitle:
      "Explore tailored content strategies, best practices, and examples built for each network.",
    items: platformTeasers,
  },
  calendar: {
    badge: "Your content, planned",
    title: "A week of content, ready to go",
    subtitle:
      "BrandForge builds your content calendar so you stay consistent and save hours.",
    days: [
      {
        day: "Mon",
        time: "9:00 AM",
        platform: "instagram" as const,
        title: "New product drop this week — are you ready?",
        status: "Scheduled" as const,
        image: "/comparisons/salon.webp",
      },
      {
        day: "Tue",
        time: "10:00 AM",
        platform: "linkedin" as const,
        title: "3 lessons we learned building our startup.",
        status: "Scheduled" as const,
        image: "/staging/audiences/founders-micro-saas.webp",
      },
      {
        day: "Wed",
        time: "11:30 AM",
        platform: "tiktok" as const,
        title: "Behind the scenes of our latest product.",
        status: "Scheduled" as const,
        image: "/launch-content/tiktok-slides/slide-3.jpg",
      },
      {
        day: "Thu",
        time: "9:15 AM",
        platform: "x" as const,
        title: "Consistency compounds. Keep showing up.",
        status: "Scheduled" as const,
        image: "/comparisons/saas.webp",
      },
      {
        day: "Fri",
        time: "12:00 PM",
        platform: "youtube" as const,
        title: "Founder Q&A: Your questions answered.",
        status: "Scheduled" as const,
        image: "/staging/calendar/pulseboard/day-4-team.webp",
      },
      {
        day: "Sat",
        time: "10:00 AM",
        platform: "facebook" as const,
        title: "Grateful for our amazing community.",
        status: "Scheduled" as const,
        image: "/comparisons/pub.webp",
      },
      {
        day: "Sun",
        time: "6:00 PM",
        platform: "instagram" as const,
        title: "Sunday reminder: Small steps build big things.",
        status: "Scheduled" as const,
        image: "/comparisons/restaurant.webp",
      },
    ],
  },
  finalCta: {
    title: "Your next post is just one click away.",
    body: "Start for free and see content ideas in under a minute.",
    trust: [
      "No credit card required to start",
      "3-day trial on paid plans",
      "Cancel anytime",
    ],
    ctaLabel: "Start Free Trial",
  },
  contentRail: [
    {
      platform: "instagram" as const,
      title: "Small rituals. Big impact.",
      body: "Skincare inspired by nature.",
      brand: "AURORA",
      image: "/comparisons/salon.webp",
      variant: "product" as const,
    },
    {
      platform: "tiktok" as const,
      title: "3 marketing habits that actually work",
      body: "Short-form story content built to stop the scroll.",
      image: "/launch-content/tiktok-slides/slide-1.jpg",
      variant: "video" as const,
      meta: "12.8K",
    },
    {
      platform: "linkedin" as const,
      title: "We help early stage startups grow with clarity and focus.",
      body: "Read the full story →",
      brand: "BRANDFORGE",
      image: "/comparisons/saas.webp",
      variant: "article" as const,
    },
    {
      platform: "x" as const,
      title: "Good content builds trust. Trust builds growth.",
      body: "Short founder insight, ready to post.",
      variant: "text" as const,
      meta: "12 · 46 · 231",
    },
    {
      platform: "youtube" as const,
      title: "Founder Marketing Playbook (2024)",
      body: "Educational video concept with a clear promise.",
      image: "/staging/calendar/pulseboard/day-3-feature.webp",
      variant: "video" as const,
      meta: "5:42",
    },
    {
      platform: "facebook" as const,
      title: "Behind every strong brand is a clear message.",
      body: "Community-first post that still feels on brand.",
      image: "/comparisons/pub.webp",
      variant: "community" as const,
    },
  ],
} as const;

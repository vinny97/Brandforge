import { platformTeasers } from "./platforms";

export const homepageContent = {
  meta: {
    title: "Social content while you build — BrandForge",
    description:
      "BrandForge learns your business, creates a week of on-brand social content, and keeps the calendar moving so founders and local businesses can focus on the work.",
  },
  hero: {
    badge: "AI-powered marketing",
    titleLead: "Create content",
    titleAccent: "while you build.",
    outcome: "Save 5–8 hours every week.",
    body: "BrandForge learns your business, creates scroll-stopping posts for every platform, and keeps your calendar moving — on brand, on trend, and on time.",
    inputPlaceholder: "yourbusiness.com",
    ctaLabel: "Generate My Content",
    secondaryCta: "Watch BrandForge work",
    worksWithLabel: "Works with",
    rotatingAudiences: [
      "busy founders",
      "local businesses",
      "shop owners",
      "bars & pubs",
      "salons",
      "restaurants",
    ] as const,
  },
  video: {
    badge: "BrandForge in action",
    title: "Give it the goal. Get the content week.",
    body: "BrandForge turns one business goal into timely, channel-ready content, then puts it where you can edit, approve and schedule it.",
    bullets: [
      "Brand context learned once and reused",
      "Captions and creative made together",
      "Your approval stays in the loop",
    ],
    src: "/videos/brandforge-autopilot-reel.mp4",
  },
  steps: {
    badge: "How it works",
    title: "From website to a full week",
    subtitle:
      "A simple workflow for people who have a business to run, not a content department to manage.",
    items: [
      {
        number: "01",
        title: "Add your website",
        body: "Share your domain and goals. BrandForge learns products, services, tone and visual style.",
      },
      {
        number: "02",
        title: "Review your first posts",
        body: "Get tailored ideas and previews across channels. Edit anything before it goes further.",
      },
      {
        number: "03",
        title: "Plan the week",
        body: "See drafts, approvals and schedules in one calm calendar view.",
      },
      {
        number: "04",
        title: "Approve and publish",
        body: "Publish when ready — or turn on Autopilot with controls that keep you in charge.",
      },
    ],
  },
  benefits: {
    badge: "What you get",
    title: "Everything needed to keep the brand moving.",
    items: [
      {
        number: "01",
        title: "Save 5–8 hours every week",
        body: "Replace scattered notes, blank Canva files and Sunday-night caption writing with one ready-to-review week.",
      },
      {
        number: "02",
        title: "One home for every channel",
        body: "Create for Instagram, TikTok, Facebook, X, LinkedIn and YouTube without starting from zero five times.",
      },
      {
        number: "03",
        title: "Content that sounds like you",
        body: "Your offers, audience, language, colours and visual preferences guide every idea and creative.",
      },
      {
        number: "04",
        title: "A calendar that stays full",
        body: "Campaigns and Autopilot keep work moving while approval controls make sure you stay in charge.",
      },
      {
        number: "05",
        title: "Faster creative decisions",
        body: "See the post, caption, channel and timing together. Approve confidently instead of second-guessing.",
      },
      {
        number: "06",
        title: "Performance you can use",
        body: "Bring the signals that matter into one view and turn them into better content for the next week.",
      },
    ],
  },
  audiences: {
    badge: "Built for you",
    title: "Built for the way your business actually works.",
    subtitle:
      "Different businesses need different stories. The hours saved are the same.",
    items: [
      {
        id: "founders",
        tab: "Founders",
        eyebrow: "For founders",
        title: "Keep showing up without becoming your own content team.",
        body: "Turn what you are building, learning and selling into a consistent social presence without losing the hours needed to run the company.",
        image: "/staging/audiences/founders-micro-saas.webp",
        imageAlt:
          "A micro-SaaS founder reviewing product analytics in a warm studio workspace",
        bullets: [
          "Turn product updates and customer wins into channel-ready posts",
          "Batch the week in one review instead of writing every day",
          "Keep your voice consistent as the business grows",
        ],
        metrics: [
          ["5.4 hrs", "saved weekly"],
          ["7 posts", "ready at once"],
          ["1 view", "to approve"],
        ] as const,
      },
      {
        id: "local",
        tab: "Local businesses",
        eyebrow: "For local businesses",
        title: "Make the quality people see in person obvious online.",
        body: "BrandForge turns services, seasonal moments and everyday proof into content that gives nearby customers a reason to choose you.",
        image: "/staging/audiences/local-electrician.webp",
        imageAlt:
          "A local electrician professionally testing a consumer unit in a modern home",
        bullets: [
          "Create around services, availability and local moments",
          "Build trust with useful, specific posts, not generic filler",
          "Stay active even through your busiest weeks",
        ],
        metrics: [
          ["51", "example clicks"],
          ["22", "example saves"],
          ["7 days", "planned"],
        ] as const,
      },
      {
        id: "shops",
        tab: "Coffee shops",
        eyebrow: "For coffee shops",
        title: "Make every cup, quiet corner and busy morning worth sharing.",
        body: "Turn the coffee, people and atmosphere customers love in person into a social presence that brings them back through the door.",
        image: "/staging/audiences/shops-coffee.webp",
        imageAlt:
          "A barista preparing coffee inside a warm independent neighbourhood cafe",
        bullets: [
          "Build content around new drinks, regulars and seasonal moments",
          "Show the care and personality behind the counter",
          "Keep the feed warm even through the morning rush",
        ],
        metrics: [
          ["319", "example likes"],
          ["62", "example saves"],
          ["44", "example clicks"],
        ] as const,
      },
      {
        id: "hospitality",
        tab: "Bars & hospitality",
        eyebrow: "For hospitality",
        title: "Fill quieter tables without adding another job to service.",
        body: "Turn menus, atmosphere, events and last-minute availability into timely content while your team focuses on the people already through the door.",
        image: "/staging/audiences/bars-live-sports.webp",
        imageAlt:
          "Friends enjoying fresh beer while watching a live football match in a sports bar",
        bullets: [
          "Promote events, menus and availability while they matter",
          "Create around the mood and personality of the venue",
          "Prepare a full week before service gets busy",
        ],
        metrics: [
          ["238", "example likes"],
          ["31", "example saves"],
          ["29", "example clicks"],
        ] as const,
      },
    ],
  },
  comparison: {
    badge: "Content with a point of view",
    title: "See the difference a clearer brand can make.",
    subtitle:
      "Switch business types and explore how stronger creative and messaging change the feel of a post.",
  },
  fit: {
    badge: "A quick fit check",
    title: "Is BrandForge right for you?",
    subtitle:
      "It works best for businesses ready to make consistency a system, not another promise for next week.",
    no: [
      "You only post once every few months and do not want a consistent presence",
      "You want generic viral content with no connection to your business",
      "You need a fully managed agency to make every decision for you",
    ],
    yes: [
      "You run a busy business and social media keeps slipping down the list",
      "You want a complete week without spending every evening creating it",
      "You care about sounding and looking like your actual brand",
      "You want control now, with the option to automate more later",
      "You need one calmer system for ideas, creative, scheduling and learning",
    ],
  },
  story: {
    badge: "Why we built BrandForge",
    title:
      "Great businesses should not disappear online because Tuesday got busy.",
    paragraphs: [
      "BrandForge started with a simple frustration: independent businesses have stories worth sharing, but rarely have spare hours to turn every offer, update and customer moment into polished social content.",
      "The tools already available tended to solve only one piece. One place for graphics. Another for captions. Another for scheduling. The business owner was still the person joining everything together late at night.",
    ],
    quote:
      "We are building BrandForge to be the organised content partner in the room: the one that learns the business, prepares the week and still leaves the final call with you.",
  },
  faqs: [
    {
      question: "Is there a free trial?",
      answer:
        "Yes. Choose Starter or Growth after setup, add a payment card securely through Stripe, and get three days to try BrandForge before the first charge.",
    },
    {
      question: "Will the content feel like my business?",
      answer:
        "BrandForge learns your colours, tone of voice, services, audience and visual preferences. Those details guide the ideas, captions and creative it prepares.",
    },
    {
      question: "Does BrandForge publish automatically?",
      answer:
        "Only when you want it to. Start in approval mode, edit anything you like, then turn on Autopilot when you are comfortable.",
    },
    {
      question: "Which platforms are supported?",
      answer:
        "BrandForge creates content for Instagram, TikTok, Facebook, X, LinkedIn and YouTube. Direct publishing availability varies by platform as integrations complete their production rollout.",
    },
    {
      question: "Can I cancel a paid plan?",
      answer:
        "Yes. Cancel from your billing page at any time. Cancel during the trial and you will not be charged.",
    },
    {
      question: "Is this replacing a designer or social media manager?",
      answer:
        "It is built to remove the repetitive blank-page work. You still own the taste, context and final decision, and can edit or pause anything before it goes live.",
    },
  ],
  testimonials: [
    {
      quote:
        "It feels like having the organised person in the room who has already thought about next week.",
      role: "Independent salon owner",
    },
    {
      quote:
        "The captions actually sound like our business. I can approve the week without rewriting everything.",
      role: "Neighbourhood cafe owner",
    },
    {
      quote:
        "I stopped saving social media for Sunday night. It is ready before I even think about it.",
      role: "Local service founder",
    },
  ],
  platforms: {
    badge: "Platform pages",
    title: "Dedicated pages for every platform",
    subtitle:
      "Explore tailored content strategies, best practices, and examples built for each network.",
    items: platformTeasers,
  },
  calendar: {
    badge: "Your week, in one view",
    title: "A calmer way to stay consistent.",
    subtitle:
      "See what is ready, what needs approval and what is scheduled without switching between five different apps.",
  },
  finalCta: {
    title: "Give the business your time. Let BrandForge handle the blank page.",
    body: "Start with your website. Leave with a clearer path to a full week of content.",
    trust: [
      "3-day trial on paid plans",
      "Approve before publishing",
      "Cancel anytime",
    ],
    ctaLabel: "Generate My Content",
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
      image: "/launch-content/tiktok-slides/slide-1.webp",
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
      title: "Founder Marketing Playbook",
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

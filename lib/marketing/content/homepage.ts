import { platformTeasers } from "./platforms";

export const homepageContent = {
  meta: {
    title: "Social media that keeps up with your business — BrandForge",
    description:
      "Enter your website for an instant brand preview. Early customers lock in Starter at £11.99/mo for life — platform-specific posts, scheduling and publishing with approval controls.",
  },
  hero: {
    badge: "Founding rate · Starter locked at £11.99/mo for life",
    titleLead: "Social media that",
    titleAccent: "keeps up with your business.",
    outcome:
      "Enter your website for an instant preview. Lock in Starter at £11.99/mo for life.",
    body: "BrandForge learns what you sell, prepares platform-specific posts, and puts them in a calendar you control. Preview your brand free right here, then subscribe to schedule, publish and keep generating.",
    inputPlaceholder: "yourbusiness.com",
    ctaLabel: "Generate my first posts",
    secondaryCta: "See how it works",
    worksWithLabel: "Plans content for",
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
    badge: "Website to posts",
    title: "See the full path, not just the pretty outputs.",
    body: "Scan the site, confirm the brand profile, review channel-ready posts, then schedule what you approve. Captions and creative are prepared together so you are not assembling five tools.",
    bullets: [
      "Brand profile learned from your website",
      "First platform-specific posts ready to review",
      "Approval before anything can publish",
    ],
    src: "/videos/brandforge-reel.mp4",
    poster: "/videos/brandforge-reel-poster.jpg",
  },
  steps: {
    badge: "How it works",
    title: "Three steps to your first posts",
    subtitle:
      "A short conversion path for people running a business, not a content department. The deeper system is on How it works.",
    items: [
      {
        number: "01",
        title: "Enter your website",
        body: "BrandForge scans products, services, tone and visual style from the pages that define the brand.",
      },
      {
        number: "02",
        title: "Review your brand profile",
        body: "Confirm what is right. Correct what is not. Confirmed details are not silently overwritten later.",
      },
      {
        number: "03",
        title: "Receive platform-specific posts",
        body: "Get first posts to review across channels, then choose a plan to schedule, publish and keep generating.",
      },
      {
        number: "04",
        title: "Approve, schedule or automate",
        body: "Publish when ready, or turn on Autopilot with approval controls that keep you in charge.",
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
      question: "What is free, and what needs a plan?",
      answer:
        "You can generate a free website preview to see brand understanding and your first 2 posts. Scheduling, publishing and ongoing generation unlock when you subscribe to Starter or Growth.",
    },
    {
      question: "What do I receive after the website scan?",
      answer:
        "A brand profile to confirm, then platform-specific posts to review. That typically includes captions with designed image posts, carousels or short-form slideshows depending on the channel, not bare ideas alone.",
    },
    {
      question: "How long does generation usually take?",
      answer:
        "A first website preview often appears within a few minutes after the scan completes. Deeper research and fuller weeks can continue improving in the background.",
    },
    {
      question: "Does BrandForge publish automatically?",
      answer:
        "Only when you want it to. Start in approval mode, edit anything you like, then turn on Autopilot when you are comfortable.",
    },
    {
      question: "Which platforms can publish directly?",
      answer:
        "BrandForge plans content for Instagram, TikTok, Facebook, X, LinkedIn and YouTube. Direct publishing is production-ready for Instagram and TikTok first, with other connections rolling out as they complete production readiness.",
    },
    {
      question: "Can I cancel a paid plan?",
      answer:
        "Yes. Cancel from your billing page at any time. Your access continues until the end of your current billing period.",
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
    body: "Enter your website for an instant preview. Early customers lock in Starter at £11.99/mo for life — cancel anytime.",
    trust: [
      "Instant free website preview",
      "Starter locked at £11.99/mo for life",
      "Approve before publishing",
    ],
    ctaLabel: "Generate my first posts",
  },
  contentRail: [
    {
      platform: "instagram" as const,
      title: "Soft shape, natural movement, still feels like you.",
      body: "Salon finish post built from real service language.",
      brand: "STUDIO MUSE",
      image: "/staging/content-rail/salon-finish.webp",
      variant: "product" as const,
    },
    {
      platform: "tiktok" as const,
      title: "What changed after we simplified onboarding",
      body: "Five-frame slideshow from a real product story.",
      image: "/launch-content/tiktok-slides/slide-1.webp",
      variant: "video" as const,
      meta: "0:18",
    },
    {
      platform: "linkedin" as const,
      title: "We almost shipped permissions without a migration plan.",
      body: "Founder lesson from a SaaS release week.",
      brand: "PULSEBOARD",
      image: "/staging/content-rail/saas-permissions.webp",
      variant: "article" as const,
    },
    {
      platform: "x" as const,
      title: "Shipped: team roles with audit history. Support tickets about “who changed that?” should drop this week.",
      body: "Launch note tied to a concrete product change.",
      variant: "text" as const,
      meta: "18 · 64 · 412",
    },
    {
      platform: "youtube" as const,
      title: "How we explain team permissions in 45 seconds",
      body: "Shorts plan: topic, title options, script beats.",
      image: "/staging/calendar/pulseboard/day-3-feature.webp",
      variant: "video" as const,
      meta: "0:45",
    },
    {
      platform: "facebook" as const,
      title: "Friday tasting menu is live from 5pm. Two tables left for walk-ins.",
      body: "Local availability update, not generic community filler.",
      image: "/staging/content-rail/pub-taps.webp",
      variant: "community" as const,
    },
  ],
} as const;

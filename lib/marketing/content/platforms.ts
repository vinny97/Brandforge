export type PlatformId =
  | "instagram"
  | "tiktok"
  | "x"
  | "linkedin"
  | "youtube"
  | "facebook";

export type PlatformContent = {
  id: PlatformId;
  name: string;
  shortName: string;
  href: `/${PlatformId}`;
  colour: string;
  badge: string;
  heroTitle: string;
  heroHighlight?: string;
  heroBody: string;
  teaser: string;
  metaTitle: string;
  metaDescription: string;
  creates: { title: string; body: string }[];
  whyMatters: { title: string; body: string }[];
  examples: {
    title: string;
    body: string;
    image: string;
    imageAlt: string;
  }[];
  adapts: { title: string; body: string }[];
  strategy: { title: string; body: string }[];
  ctaTitle: string;
  ctaBody: string;
};

export const platforms: PlatformContent[] = [
  {
    id: "instagram",
    name: "Instagram",
    shortName: "Instagram",
    href: "/instagram",
    colour: "#E1306C",
    badge: "Instagram content",
    heroTitle: "Instagram content that looks designed,",
    heroHighlight: "not generated.",
    heroBody:
      "Beautiful image posts, carousels and captions shaped around your brand — so your feed looks intentional even when you are busy building the business.",
    teaser: "Beautiful visuals and captions that grow your community.",
    metaTitle: "Instagram content creation for busy brands",
    metaDescription:
      "Create on-brand Instagram posts, carousels and captions with BrandForge. Learn your website, plan the week and stay consistent.",
    creates: [
      {
        title: "Image posts",
        body: "Product spotlights, lifestyle moments and brand-led visuals ready for the feed.",
      },
      {
        title: "Educational carousels",
        body: "Multi-slide stories that teach, build trust and keep people swiping.",
      },
      {
        title: "On-brand captions",
        body: "Captions that match your voice — promotional, educational or conversational.",
      },
    ],
    whyMatters: [
      {
        title: "Visuals do the heavy lifting",
        body: "Instagram is where first impressions form. Clean, consistent creative builds recognition fast.",
      },
      {
        title: "Consistency compounds",
        body: "A steady rhythm of useful and beautiful posts beats occasional bursts of effort.",
      },
      {
        title: "Room to explain",
        body: "Carousels give you more space to teach, show process and build trust than a single caption can.",
      },
    ],
    examples: [
      {
        title: "Salon finish post",
        body: "Soft shape, natural movement, still feels like you — service language from a real salon brief.",
        image: "/comparisons/salon.webp",
        imageAlt: "Example Instagram salon finish post",
      },
      {
        title: "Cafe educational carousel",
        body: "How we source beans this season — multi-slide story rooted in a cafe menu and brand voice.",
        image: "/comparisons/cafe.webp",
        imageAlt: "Example Instagram cafe carousel",
      },
      {
        title: "Retail product spotlight",
        body: "Shelf story with real product photography cues instead of generic lifestyle filler.",
        image: "/staging/audiences/shops-coffee.webp",
        imageAlt: "Example Instagram retail product post",
      },
    ],
    adapts: [
      {
        title: "Design-led templates",
        body: "Layouts, type and colour stay aligned with the brand you already have.",
      },
      {
        title: "Real assets when available",
        body: "BrandForge uses your site, products and brand cues so posts feel owned, not random.",
      },
      {
        title: "Caption length that fits the feed",
        body: "Hooks up front, clear body copy, and a natural next step.",
      },
    ],
    strategy: [
      {
        title: "Lead with visuals",
        body: "Every post should look like it belongs on your best day of brand work.",
      },
      {
        title: "Mix education and proof",
        body: "Teach something useful, then show the product or result.",
      },
      {
        title: "Stay on a weekly rhythm",
        body: "Plan the week once so you are never staring at a blank grid on Monday.",
      },
    ],
    ctaTitle: "Start creating Instagram content that feels like you.",
    ctaBody:
      "Enter your website and BrandForge will learn your brand, then prepare Instagram-ready posts.",
  },
  {
    id: "tiktok",
    name: "TikTok",
    shortName: "TikTok",
    href: "/tiktok",
    colour: "#392A34",
    badge: "TikTok content",
    heroTitle: "Turn your product and ideas into",
    heroHighlight: "TikTok-ready slideshows.",
    heroBody:
      "BrandForge builds hook-led slideshows with slide copy, imagery direction and captions — complete short-form packages to review, not loose “concepts” waiting for another tool.",
    teaser: "Hook-led slideshows and short-form posts ready to review.",
    metaTitle: "TikTok marketing content for growing brands",
    metaDescription:
      "Create TikTok slideshows, hooks and short-form concepts with BrandForge. Built for founders and small businesses who need discovery without the drama.",
    creates: [
      {
        title: "Complete slideshow packages",
        body: "Slide order, on-screen text, supporting visuals and caption drafted together.",
      },
      {
        title: "Hook-led openers",
        body: "First frame and first line written to earn the next second.",
      },
      {
        title: "Product and service explainers",
        body: "Simple visual stories that show what you do without a full video crew.",
      },
    ],
    whyMatters: [
      {
        title: "Discovery still lives here",
        body: "TikTok is where new audiences find brands that show up with clear, useful stories.",
      },
      {
        title: "Story beats polish",
        body: "You do not need cinema production. You need a hook and a clear point.",
      },
      {
        title: "Founder energy works",
        body: "Product and founder-led clips often outperform overproduced ads.",
      },
    ],
    examples: [
      {
        title: "Onboarding slideshow",
        body: "What changed after we simplified onboarding — five frames with a concrete payoff.",
        image: "/launch-content/tiktok-slides/slide-1.webp",
        imageAlt: "Example TikTok onboarding slideshow",
      },
      {
        title: "Product story",
        body: "Problem, shift and result told in tight beats from the website offer.",
        image: "/launch-content/tiktok-slides/slide-2.webp",
        imageAlt: "Example TikTok product story",
      },
      {
        title: "Founder take",
        body: "A direct take that sounds like someone who runs the business, not a stock script.",
        image: "/staging/audiences/founders-micro-saas.webp",
        imageAlt: "Example founder TikTok post",
      },
    ],
    adapts: [
      {
        title: "Front-load the hook",
        body: "First lines and first frames are written to earn the next second.",
      },
      {
        title: "Keep structure simple",
        body: "Problem, insight, proof, next step, without fluff.",
      },
      {
        title: "Native short-form tone",
        body: "Conversational, specific and built for mobile attention.",
      },
    ],
    strategy: [
      {
        title: "Ship complete packages",
        body: "Review finished slideshow drafts instead of waiting for one perfect shoot day.",
      },
      {
        title: "Talk to one person",
        body: "Write like a DM, not a press release.",
      },
      {
        title: "Reuse winning angles",
        body: "When a hook works, spin it into related slideshows and posts.",
      },
    ],
    ctaTitle: "Get your first TikTok slideshow package from your website.",
    ctaBody:
      "BrandForge turns what you sell into short-form posts ready to review, schedule and publish where supported.",
  },
  {
    id: "x",
    name: "X / Twitter",
    shortName: "X",
    href: "/x",
    colour: "#392A34",
    badge: "Best for founders and product teams",
    heroTitle: "Keep your product story",
    heroHighlight: "moving on X.",
    heroBody:
      "Founder notes, launch updates and build-in-public posts for SaaS and product teams. Less relevant for many local service businesses, and that is intentional.",
    teaser: "Launch notes and founder updates for product teams.",
    metaTitle: "X / Twitter content for founders and product teams",
    metaDescription:
      "Stay present on X with BrandForge. Founder updates, launch posts and insight content shaped around your product story.",
    creates: [
      {
        title: "Founder updates",
        body: "What you are shipping, learning and deciding in a voice that sounds real.",
      },
      {
        title: "Launch posts",
        body: "Clear announcements that explain why the update matters.",
      },
      {
        title: "Mini-threads",
        body: "Short threads that unpack a lesson without becoming a newsletter.",
      },
    ],
    whyMatters: [
      {
        title: "Founder-led accounts feel closer",
        body: "Customers get a more direct connection to the product and the people building it.",
      },
      {
        title: "Short posts can carry big signal",
        body: "One concrete sentence about what shipped is often enough.",
      },
      {
        title: "Build-in-public compounds",
        body: "Consistent shipping notes attract the people who care about what you are building.",
      },
    ],
    examples: [
      {
        title: "Release note",
        body: "Shipped team roles with audit history. Support tickets about who changed that should drop this week.",
        image: "/comparisons/saas.webp",
        imageAlt: "Example X product release post",
      },
      {
        title: "Launch note",
        body: "What shipped, who it helps, and one concrete next step from a real release.",
        image: "/launch-content/instagram/dashboard.webp",
        imageAlt: "Example product launch post for X",
      },
      {
        title: "Build-in-public",
        body: "A weekly progress note that keeps the story moving without a long essay.",
        image: "/staging/audiences/founders-micro-saas.webp",
        imageAlt: "Example build-in-public post",
      },
    ],
    adapts: [
      {
        title: "Compression first",
        body: "Ideas are tightened into posts that still sound human.",
      },
      {
        title: "Opinion with substance",
        body: "Not empty hot takes — clear positions rooted in your product and market.",
      },
      {
        title: "Thread-friendly structure",
        body: "When a thought needs room, BrandForge shapes a clean mini-thread.",
      },
    ],
    strategy: [
      {
        title: "Ship observations, not essays",
        body: "One useful insight beats five vague updates.",
      },
      {
        title: "Pair product with perspective",
        body: "Talk about what you are building and what you are learning.",
      },
      {
        title: "Stay lightly consistent",
        body: "A few strong posts a week keep the product story alive.",
      },
    ],
    ctaTitle: "Stay present on X without living in the timeline.",
    ctaBody:
      "Enter your website and get founder-ready posts shaped around your product story.",
  },
  {
    id: "linkedin",
    name: "LinkedIn",
    shortName: "LinkedIn",
    href: "/linkedin",
    colour: "#0A66C2",
    badge: "LinkedIn content",
    heroTitle: "LinkedIn content that builds",
    heroHighlight: "trust and authority.",
    heroBody:
      "Thought leadership, founder updates, customer proof and educational posts written for professional audiences.",
    teaser: "Thought leadership and stories that build credibility.",
    metaTitle: "LinkedIn content automation for founders and B2B brands",
    metaDescription:
      "Create LinkedIn thought leadership, founder updates and product stories with BrandForge. Professional tone, on-brand and ready to review.",
    creates: [
      {
        title: "Founder insight posts",
        body: "Clear lessons from building, selling and supporting customers.",
      },
      {
        title: "Customer stories",
        body: "Proof-led posts that show outcomes without sounding like a brochure.",
      },
      {
        title: "Product updates",
        body: "Launch and feature notes written for decision-makers, not just fans.",
      },
    ],
    whyMatters: [
      {
        title: "Trust supports the sale",
        body: "LinkedIn is where buyers evaluate whether you sound credible enough to take seriously.",
      },
      {
        title: "Authority compounds slowly",
        body: "Consistent insight posts build recognition long after the algorithm spike fades.",
      },
      {
        title: "Founders sell better as people",
        body: "A human voice outperforms pure company page polish.",
      },
    ],
    examples: [
      {
        title: "Release lesson",
        body: "We almost shipped permissions without a migration plan. Here is what we changed before customers felt it.",
        image: "/comparisons/saas.webp",
        imageAlt: "Example LinkedIn leadership post",
      },
      {
        title: "Customer proof",
        body: "A specific outcome, a short story, and why it matters.",
        image: "/staging/audiences/founders-micro-saas.webp",
        imageAlt: "Example LinkedIn customer story",
      },
      {
        title: "Educational take",
        body: "A framework or checklist your ideal customer can use immediately.",
        image: "/launch-content/instagram/campaign-workspace.webp",
        imageAlt: "Example LinkedIn educational post",
      },
    ],
    adapts: [
      {
        title: "Professional, not stiff",
        body: "Tone stays credible while remaining readable and human.",
      },
      {
        title: "Story structure",
        body: "Context, tension, insight, takeaway — shaped for the LinkedIn feed.",
      },
      {
        title: "B2B specificity",
        body: "Language that speaks to operators, buyers and teams, not generic social fluff.",
      },
    ],
    strategy: [
      {
        title: "Teach what you know",
        body: "Share useful operating knowledge from the work you already do.",
      },
      {
        title: "Show proof regularly",
        body: "Customer outcomes and product learning make authority feel earned.",
      },
      {
        title: "Write for skimmers",
        body: "Short paragraphs, clear openings, one idea per post.",
      },
    ],
    ctaTitle: "Build LinkedIn authority without writing every post from scratch.",
    ctaBody:
      "BrandForge learns your business and prepares professional content ready to refine and publish.",
  },
  {
    id: "youtube",
    name: "YouTube",
    shortName: "YouTube",
    href: "/youtube",
    colour: "#FF0033",
    badge: "YouTube planning",
    heroTitle: "Plan YouTube content around what",
    heroHighlight: "your business should say next.",
    heroBody:
      "Shorts ideas, educational series topics and supporting visuals that help you show up on video with a clearer plan.",
    teaser: "Long-form ideas and Shorts that educate and build trust.",
    metaTitle: "YouTube content planning for brands and founders",
    metaDescription:
      "Plan YouTube Shorts, educational topics and supporting content with BrandForge. A clearer video plan without overpromising production.",
    creates: [
      {
        title: "Shorts plans",
        body: "Topic, title options, hook and script beats for a short mobile video.",
      },
      {
        title: "Series topics",
        body: "Educational themes your audience would actually search for and watch.",
      },
      {
        title: "Thumbnail and title direction",
        body: "Clear subject, readable title and brand-consistent framing. BrandForge directs thumbnails rather than replacing a full design studio.",
      },
    ],
    whyMatters: [
      {
        title: "Searchable trust",
        body: "YouTube content keeps working long after the publish date.",
      },
      {
        title: "Education at scale",
        body: "Video is one of the best ways to explain complex offers clearly.",
      },
      {
        title: "Planning beats improvisation",
        body: "Most brands do not fail at recording. They fail at knowing what to say.",
      },
    ],
    examples: [
      {
        title: "Shorts workflow",
        body: "How we explain team permissions in 45 seconds — topic, titles, script beats.",
        image: "/staging/calendar/pulseboard/day-4-team.webp",
        imageAlt: "Example YouTube Shorts plan",
      },
      {
        title: "Educational series plan",
        body: "A multi-episode theme around problems customers already bring to the business.",
        image: "/comparisons/local-service.webp",
        imageAlt: "Example educational YouTube series plan",
      },
      {
        title: "Repurposed posts",
        body: "One video topic becomes captions and carousels for other channels.",
        image: "/staging/calendar/pulseboard/day-3-feature.webp",
        imageAlt: "Example repurposed social posts from a video topic",
      },
    ],
    adapts: [
      {
        title: "Topic clarity first",
        body: "Every idea starts with a specific promise, not a vague theme.",
      },
      {
        title: "Honest scope",
        body: "BrandForge plans and supports video workflows. It does not replace a camera crew for long-form production, and long-form upload support depends on your connected publishing path.",
      },
      {
        title: "Cross-channel reuse",
        body: "Video topics feed captions, carousels and short posts elsewhere.",
      },
    ],
    strategy: [
      {
        title: "Start with one series",
        body: "A repeatable format is easier than inventing a new show every week.",
      },
      {
        title: "Write titles before scripts",
        body: "If the title is not clear, the video probably is not either.",
      },
      {
        title: "Repurpose ruthlessly",
        body: "One strong video can become many social posts.",
      },
    ],
    ctaTitle: "Plan the next thing your audience should watch.",
    ctaBody:
      "Enter your website and get YouTube topics, Shorts direction and repurposed posts shaped around your business.",
  },
  {
    id: "facebook",
    name: "Facebook",
    shortName: "Facebook",
    href: "/facebook",
    colour: "#1877F2",
    badge: "Facebook for local and community brands",
    heroTitle: "Community posts, offers and local updates",
    heroHighlight: "customers already follow.",
    heroBody:
      "Keep your page active with availability updates, events, offers and product notes for local and community-driven businesses.",
    teaser: "Local updates, offers and community posts that stay useful.",
    metaTitle: "Facebook content planning for local and growing brands",
    metaDescription:
      "Create consistent Facebook posts for community, offers and product updates with BrandForge. Built for local and everyday businesses.",
    creates: [
      {
        title: "Availability and event posts",
        body: "Opening hours, tasting menus, bookable slots and this-week updates.",
      },
      {
        title: "Offer and promo content",
        body: "Clear promotions without sounding desperate or spammy.",
      },
      {
        title: "Project and product highlights",
        body: "Finished jobs, restocks and service results with local context.",
      },
    ],
    whyMatters: [
      {
        title: "Your customers may already follow you here",
        body: "Especially for local services, hospitality and community businesses.",
      },
      {
        title: "Consistency builds familiarity",
        body: "A quiet page feels abandoned. A steady page feels trustworthy.",
      },
      {
        title: "Offers need context",
        body: "Promotions work better when the brand already shows up with useful content.",
      },
    ],
    examples: [
      {
        title: "Hospitality update",
        body: "Friday tasting menu is live from 5pm. Two tables left for walk-ins.",
        image: "/comparisons/pub.webp",
        imageAlt: "Example Facebook hospitality availability post",
      },
      {
        title: "Seasonal offer",
        body: "A clear promotion with a reason to act this week, tied to a real service.",
        image: "/comparisons/restaurant.webp",
        imageAlt: "Example Facebook offer post",
      },
      {
        title: "Local project result",
        body: "Before and after from a finished job, written for neighbours and regulars.",
        image: "/comparisons/local-service.webp",
        imageAlt: "Example Facebook local service result post",
      },
    ],
    adapts: [
      {
        title: "Conversational tone",
        body: "Posts sound like a business talking to people, not a billboard.",
      },
      {
        title: "Offer clarity",
        body: "When there is a deal, the value and next step are obvious.",
      },
      {
        title: "Local relevance",
        body: "Timing, seasons and community context shape the content.",
      },
    ],
    strategy: [
      {
        title: "Show up weekly",
        body: "Familiarity beats perfection for local audiences.",
      },
      {
        title: "Balance promo and personality",
        body: "Not every post should sell. Some should simply stay present.",
      },
      {
        title: "Use what is already happening",
        body: "Events, busy days, new stock and team moments are content.",
      },
    ],
    ctaTitle: "Keep your Facebook page active without another job on the side.",
    ctaBody:
      "BrandForge plans community, offer and product posts around your real business.",
  },
];

export function getPlatform(id: PlatformId): PlatformContent {
  const platform = platforms.find((item) => item.id === id);
  if (!platform) {
    throw new Error(`Unknown platform: ${id}`);
  }
  return platform;
}

/** Homepage platform grid — realistic BrandForge mock posts per channel. */
export const platformTeasers = [
  {
    id: "instagram" as const,
    href: "/instagram" as const,
    name: "Instagram",
    teaser: "Beautiful visuals and captions that grow your community.",
    colour: "#E1306C",
    image: "/staging/content-rail/salon-finish.webp",
    imageAlt: "BrandForge Instagram feed mockup with salon finish creative",
    caption: "Soft shape, natural movement — still feels like you. Book this week.",
  },
  {
    id: "tiktok" as const,
    href: "/tiktok" as const,
    name: "TikTok",
    teaser: "Hook-led slideshows and short-form posts ready to review.",
    colour: "#000000",
    image: "/launch-content/tiktok-slides/slide-1.webp",
    imageAlt: "BrandForge TikTok mockup with play button",
    caption: "What changed after we simplified onboarding for real brands.",
  },
  {
    id: "x" as const,
    href: "/x" as const,
    name: "X / Twitter",
    teaser: "Launch notes and founder updates for product teams.",
    colour: "#111111",
    image: "/staging/content-rail/saas-permissions.webp",
    imageAlt: "BrandForge X post mockup with product launch creative",
    caption:
      "Shipped: team roles with audit history. Support tickets about “who changed that?” should drop this week.",
  },
  {
    id: "linkedin" as const,
    href: "/linkedin" as const,
    name: "LinkedIn",
    teaser: "Thought leadership and stories that build credibility.",
    colour: "#0A66C2",
    image: "/staging/content-rail/saas-permissions.webp",
    imageAlt: "BrandForge LinkedIn post mockup",
    caption:
      "We almost shipped permissions without a migration plan. Here’s the checklist we use now.",
  },
  {
    id: "youtube" as const,
    href: "/youtube" as const,
    name: "YouTube",
    teaser: "Long-form ideas and Shorts that educate and build trust.",
    colour: "#FF0033",
    image: "/staging/calendar/pulseboard/day-3-feature.webp",
    imageAlt: "BrandForge YouTube thumbnail mockup with play button",
    caption: "How we explain team permissions in 45 seconds",
  },
  {
    id: "facebook" as const,
    href: "/facebook" as const,
    name: "Facebook",
    teaser: "Local updates, offers and community posts that stay useful.",
    colour: "#1877F2",
    image: "/staging/content-rail/pub-taps.webp",
    imageAlt: "BrandForge Facebook post mockup with pub tasting creative",
    caption: "Friday tasting menu is live from 5pm. Two tables left for walk-ins.",
  },
] as const;

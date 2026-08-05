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
        title: "Education converts",
        body: "Carousels that explain what you do are some of the highest-performing brand content.",
      },
    ],
    examples: [
      {
        title: "Product spotlight",
        body: "Small rituals. Big impact. — a polished product post with a calm, premium caption.",
        image: "/comparisons/salon.webp",
        imageAlt: "Example Instagram product post",
      },
      {
        title: "Educational carousel",
        body: "Simple frameworks and tips that show expertise without sounding like a hard sell.",
        image: "/comparisons/cafe.webp",
        imageAlt: "Example Instagram carousel concept",
      },
      {
        title: "Brand story",
        body: "Founder and brand moments that feel human, not stock-photo generic.",
        image: "/staging/audiences/shops-coffee.webp",
        imageAlt: "Example Instagram brand story post",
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
    colour: "#111111",
    badge: "TikTok content",
    heroTitle: "Turn your product and ideas into",
    heroHighlight: "TikTok-ready content.",
    heroBody:
      "Hooks, slideshows and short-form story concepts built for discovery — without needing a full production team.",
    teaser: "Short-form videos and hooks that capture attention.",
    metaTitle: "TikTok marketing content for growing brands",
    metaDescription:
      "Create TikTok slideshows, hooks and short-form concepts with BrandForge. Built for founders and small businesses who need discovery without the drama.",
    creates: [
      {
        title: "Slideshow concepts",
        body: "Slide-by-slide story flows with strong opening hooks.",
      },
      {
        title: "Hook-based posts",
        body: "Scroll-stopping openers that make people stop and watch.",
      },
      {
        title: "Feature explainers",
        body: "Simple, visual ways to show what your product or service does.",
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
        title: "Hook slideshow",
        body: "3 marketing habits that actually work — short slides with a clear payoff.",
        image: "/launch-content/tiktok-slides/slide-1.webp",
        imageAlt: "Example TikTok slideshow concept",
      },
      {
        title: "Product story",
        body: "Show the problem, the shift, and the result in a few tight beats.",
        image: "/launch-content/tiktok-slides/slide-2.webp",
        imageAlt: "Example TikTok product story",
      },
      {
        title: "Founder take",
        body: "A direct, human take that sounds like someone who actually runs the business.",
        image: "/staging/audiences/founders-micro-saas.webp",
        imageAlt: "Example founder TikTok concept",
      },
    ],
    adapts: [
      {
        title: "Front-load the hook",
        body: "First lines and first frames are written to earn the next second.",
      },
      {
        title: "Keep structure simple",
        body: "Problem → insight → proof → next step, without fluff.",
      },
      {
        title: "Native short-form tone",
        body: "Conversational, specific and built for mobile attention.",
      },
    ],
    strategy: [
      {
        title: "Ship concepts often",
        body: "Volume of clear ideas beats waiting for one perfect video.",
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
    ctaTitle: "Get your first TikTok concepts from your website.",
    ctaBody:
      "BrandForge turns what you sell and stand for into short-form content ready to review.",
  },
  {
    id: "x",
    name: "X / Twitter",
    shortName: "X",
    href: "/x",
    colour: "#111111",
    badge: "X content",
    heroTitle: "Keep your product story",
    heroHighlight: "moving on X.",
    heroBody:
      "Founder thoughts, launch notes, build-in-public updates and sharp short posts — without writing every line yourself.",
    teaser: "Timely takes and threads that spark conversations.",
    metaTitle: "X / Twitter content for founders and product teams",
    metaDescription:
      "Stay present on X with BrandForge. Founder updates, launch posts and insight content shaped around your product story.",
    creates: [
      {
        title: "Founder updates",
        body: "What you are shipping, learning and deciding — in a voice that sounds real.",
      },
      {
        title: "Launch posts",
        body: "Clear, punchy announcements that explain why the update matters.",
      },
      {
        title: "Mini-threads",
        body: "Short threads that unpack a lesson without becoming a newsletter.",
      },
    ],
    whyMatters: [
      {
        title: "Founders are expected to show up",
        body: "X rewards presence. Silence makes a product feel quieter than it is.",
      },
      {
        title: "Short posts can carry big signal",
        body: "One sharp sentence about the problem you solve is often enough.",
      },
      {
        title: "Build-in-public compounds",
        body: "Consistent shipping notes attract the people who care about what you are building.",
      },
    ],
    examples: [
      {
        title: "Insight post",
        body: "Good content builds trust. Trust builds growth. — short, clear, shareable.",
        image: "/comparisons/saas.webp",
        imageAlt: "Example X insight post",
      },
      {
        title: "Launch note",
        body: "What shipped, who it helps, and one concrete next step.",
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
        title: "Trust is the product",
        body: "LinkedIn is where buyers evaluate whether you sound credible.",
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
        title: "Leadership post",
        body: "We help early-stage startups grow with clarity and focus.",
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
        title: "Shorts ideas",
        body: "Short, focused video concepts with a hook and a single payoff.",
      },
      {
        title: "Series topics",
        body: "Educational themes your audience would actually search for and watch.",
      },
      {
        title: "Supporting visuals",
        body: "Titles, framing and thumbnail direction that match the brand.",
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
        body: "Most brands do not fail at recording — they fail at knowing what to say.",
      },
    ],
    examples: [
      {
        title: "Shorts concept",
        body: "A tight founder tip or product walkthrough designed for mobile.",
        image: "/staging/calendar/pulseboard/day-4-team.webp",
        imageAlt: "Example YouTube Shorts concept",
      },
      {
        title: "Educational series",
        body: "A multi-episode theme around the problems your customers already have.",
        image: "/comparisons/local-service.webp",
        imageAlt: "Example educational YouTube series idea",
      },
      {
        title: "Thumbnail direction",
        body: "Clear subject, readable title and brand-consistent framing.",
        image: "/staging/calendar/pulseboard/day-3-feature.webp",
        imageAlt: "Example YouTube thumbnail direction",
      },
    ],
    adapts: [
      {
        title: "Topic clarity first",
        body: "Every idea starts with a specific promise, not a vague theme.",
      },
      {
        title: "Honest scope",
        body: "BrandForge helps plan and support video-led workflows — it does not pretend to replace your camera crew.",
      },
      {
        title: "Cross-channel reuse",
        body: "Video topics can feed captions, carousels and short posts elsewhere.",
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
      "Enter your website and get YouTube topics and Shorts ideas shaped around your business.",
  },
  {
    id: "facebook",
    name: "Facebook",
    shortName: "Facebook",
    href: "/facebook",
    colour: "#1877F2",
    badge: "Facebook content",
    heroTitle: "Stay visible where your",
    heroHighlight: "customers already are.",
    heroBody:
      "Community posts, offers, local visibility and product updates for audiences who still live on Facebook.",
    teaser: "Engage your audience with posts that connect.",
    metaTitle: "Facebook content planning for local and growing brands",
    metaDescription:
      "Create consistent Facebook posts for community, offers and product updates with BrandForge. Built for local and everyday businesses.",
    creates: [
      {
        title: "Community posts",
        body: "Warm, human updates that keep your page feeling active.",
      },
      {
        title: "Offer and promo content",
        body: "Clear promotions without sounding desperate or spammy.",
      },
      {
        title: "Local and product highlights",
        body: "Services, events and product moments that matter this week.",
      },
    ],
    whyMatters: [
      {
        title: "Your customers may already be here",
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
        title: "Community moment",
        body: "Grateful for our community — soft, human, easy to engage with.",
        image: "/comparisons/pub.webp",
        imageAlt: "Example Facebook community post",
      },
      {
        title: "Local offer",
        body: "A clear promotion with a reason to act this week.",
        image: "/comparisons/restaurant.webp",
        imageAlt: "Example Facebook offer post",
      },
      {
        title: "Product highlight",
        body: "What is new, who it is for, and why it is worth a look.",
        image: "/comparisons/cafe.webp",
        imageAlt: "Example Facebook product highlight",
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

export const platformTeasers = platforms.map((platform) => ({
  id: platform.id,
  href: platform.href,
  name: platform.name,
  teaser: platform.teaser,
  colour: platform.colour,
  image: platform.examples[0]?.image ?? "/comparisons/saas.webp",
  imageAlt: platform.examples[0]?.imageAlt ?? `${platform.name} example`,
}));

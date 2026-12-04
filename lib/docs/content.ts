export type DocSection = {
  id: string;
  title: string;
  paragraphs: string[];
  bullets?: string[];
  note?: string;
};

export type DocArticle = {
  slug: string;
  group: "getting-started" | "content" | "control" | "help";
  eyebrow: string;
  title: string;
  description: string;
  sections: DocSection[];
};

export const docGroups = [
  {
    id: "getting-started",
    label: "Get started",
    links: [
      { slug: "", label: "Overview" },
      { slug: "getting-started", label: "Set up your workspace" },
      { slug: "onboarding", label: "Your first onboarding" },
      { slug: "brand-brain", label: "Your Brand Brain" },
    ],
  },
  {
    id: "content",
    label: "Create",
    links: [
      { slug: "creating-posts", label: "Creating posts" },
      { slug: "editing-posts", label: "Editing posts" },
      { slug: "reviewing-posts", label: "Review and approval" },
      { slug: "calendar-and-publishing", label: "Calendar and publishing" },
    ],
  },
  {
    id: "control",
    label: "Make it yours",
    links: [
      { slug: "autopilot", label: "Autopilot" },
      { slug: "sources-and-privacy", label: "Sources and privacy" },
    ],
  },
  {
    id: "help",
    label: "Help",
    links: [{ slug: "troubleshooting", label: "Troubleshooting" }],
  },
] as const;

export const docs: DocArticle[] = [
  {
    slug: "getting-started",
    group: "getting-started",
    eyebrow: "Get started",
    title: "Set up your workspace",
    description:
      "The small amount of context that helps BrandForge make work which feels like it belongs to your business.",
    sections: [
      {
        id: "what-you-need",
        title: "What you need",
        paragraphs: [
          "You can start with your website. BrandForge uses it to understand the basics of your business, including what you offer, who you serve and the language you already use.",
          "If you have them, add your best photographs, a logo and any offers or upcoming moments worth talking about. You do not need a perfect asset library. A few strong, real images are much more useful than a large folder of average ones.",
        ],
        bullets: [
          "Your website address",
          "A few photographs you would be happy to show customers",
          "A logo, if you have one",
          "The service, offer or outcome you most want to promote",
        ],
      },
      {
        id: "what-happens-next",
        title: "What happens next",
        paragraphs: [
          "BrandForge turns those inputs into a working picture of your business. It keeps the useful facts, visual cues and preferences together so you are not asked to repeat yourself every time you create something.",
          "You can change any of this later. The aim is to make the first useful draft quickly, not to trap you in a one-time setup exercise.",
        ],
      },
    ],
  },
  {
    slug: "onboarding",
    group: "getting-started",
    eyebrow: "Get started",
    title: "Your first onboarding",
    description:
      "A short strategy sprint that gives BrandForge enough context to create content with a reason to exist.",
    sections: [
      {
        id: "what-we-look-at",
        title: "What BrandForge looks at",
        paragraphs: [
          "During onboarding, BrandForge brings together the information you provide with the useful, public details it can verify from your website. The purpose is not to copy your site into social posts. It is to find the strongest stories hiding in it.",
        ],
        bullets: [
          "Services, products and offers",
          "Your audience and the result you want over the next month",
          "Your real photos, when you share them",
          "Your preferred visual direction and writing style",
        ],
      },
      {
        id: "the-questions",
        title: "Why we ask questions",
        paragraphs: [
          "The questions are deliberately few. A clear answer about the service you want to sell is more valuable than a long generic questionnaire. Your choices help distinguish a booking-driving post from an authority-building post, and help us make a sensible first-week plan.",
        ],
      },
      {
        id: "your-preview",
        title: "Your preview posts",
        paragraphs: [
          "The first two posts should demonstrate range: usually one practical commercial post and one that builds trust, proof or expertise. They are drafts for you to assess, not anything that will be published without your say-so.",
        ],
        note: "Nothing is sent to a social account simply because it was created in onboarding.",
      },
    ],
  },
  {
    slug: "brand-brain",
    group: "getting-started",
    eyebrow: "Get started",
    title: "Your Brand Brain",
    description:
      "The living brief BrandForge uses so each new post starts with understanding, rather than a blank prompt.",
    sections: [
      {
        id: "what-it-is",
        title: "What it is",
        paragraphs: [
          "Your Brand Brain is a structured brief for your business. It brings together verified business facts, your goals, preferred offers, audience, tone, visual direction and the sources you want us to use.",
          "It is not a mysterious score and it is not a replacement for your judgement. It is simply the shared context that keeps content consistent over time.",
        ],
      },
      {
        id: "how-it-improves",
        title: "How it improves",
        paragraphs: [
          "As you make choices, edit drafts and approve posts, BrandForge has better signals about what feels right. You remain in control of the information and the final creative decision.",
        ],
      },
    ],
  },
  {
    slug: "creating-posts",
    group: "content",
    eyebrow: "Create",
    title: "Creating posts",
    description:
      "How BrandForge combines a real business objective, useful source material and a deliberate creative direction.",
    sections: [
      {
        id: "start-with-a-reason",
        title: "Start with a reason",
        paragraphs: [
          "A strong post is not just a good-looking image. It has a job. BrandForge starts with the outcome you are trying to create, such as more enquiries for a priority service, stronger proof of your expertise, or a timely reason to visit.",
        ],
      },
      {
        id: "choosing-visuals",
        title: "How visuals are chosen",
        paragraphs: [
          "When real business images are available, those come first. If you choose to use website assets, BrandForge uses material that can be traced back to your site. AI-generated visuals can be used when helpful, particularly when there is no suitable real image or a creative concept needs support.",
          "The source of a preview is shown so you can understand what has been used and change direction if it is not right.",
        ],
      },
      {
        id: "quality-checks",
        title: "Quality checks",
        paragraphs: [
          "Before a creative is shown, BrandForge checks that it is usable as a social post: the content should be legible, the composition should be coherent and the image should not contain obvious visual faults. A quality check reduces bad output; it does not replace your own review.",
        ],
      },
    ],
  },
  {
    slug: "editing-posts",
    group: "content",
    eyebrow: "Create",
    title: "Editing posts",
    description:
      "Make a draft feel more like you without starting over or handing over your account to an AI tool.",
    sections: [
      {
        id: "small-changes",
        title: "Start with the useful changes",
        paragraphs: [
          "Most drafts do not need a complete rewrite. You can change the headline, call to action, tone, image choice and creative direction. A small adjustment can be enough to make a post feel unmistakably yours.",
        ],
      },
      {
        id: "creative-control",
        title: "Creative control stays with you",
        paragraphs: [
          "Use the editor for visual adjustments and use the post controls when you want a more premium, more playful or more direct direction. BrandForge is there to remove the repetitive work, not to take the decision away from you.",
        ],
      },
    ],
  },
  {
    slug: "reviewing-posts",
    group: "content",
    eyebrow: "Create",
    title: "Review and approval",
    description:
      "A simple approval step keeps your feed intentional and prevents a draft from becoming a post by accident.",
    sections: [
      {
        id: "reviewing-a-draft",
        title: "Reviewing a draft",
        paragraphs: [
          "Review the creative, caption, call to action and planned timing together. Ask whether the post is true to the business, useful to the customer and worth seeing in the feed. If the answer is no, edit it or create another direction.",
        ],
      },
      {
        id: "approving",
        title: "Approving is deliberate",
        paragraphs: [
          "Approval is a separate action. Creating a draft, opening it or editing it does not publish it. You decide what is ready and what should stay in progress.",
        ],
        note: "BrandForge will never publish a post without an explicit approval and a connected account that has permission to publish it.",
      },
    ],
  },
  {
    slug: "calendar-and-publishing",
    group: "content",
    eyebrow: "Create",
    title: "Calendar and publishing",
    description:
      "Turn good individual ideas into a realistic, balanced rhythm for the week ahead.",
    sections: [
      {
        id: "planning-a-week",
        title: "Planning a week",
        paragraphs: [
          "A useful calendar mixes jobs. One post might create a reason to book, another might show proof, and another might explain a service people do not yet understand. Seeing them together makes repetition much easier to spot before anything goes live.",
        ],
      },
      {
        id: "publishing",
        title: "Publishing",
        paragraphs: [
          "Once you connect a supported social account and approve a post, you can schedule it for the moment that makes sense for your business. If an account is not connected, drafts remain safely in BrandForge until you are ready.",
        ],
      },
    ],
  },
  {
    slug: "autopilot",
    group: "control",
    eyebrow: "Make it yours",
    title: "Autopilot",
    description:
      "Use a repeatable content rhythm without giving up review, choice or control over what gets published.",
    sections: [
      {
        id: "what-autopilot-does",
        title: "What Autopilot does",
        paragraphs: [
          "Autopilot helps you stay ahead of the next post by using your plan, content preferences and Brand Brain. It is most useful when you know you want regular content but do not want to start from a blank page every week.",
        ],
      },
      {
        id: "your-controls",
        title: "Your controls",
        paragraphs: [
          "You decide the cadence, focus and level of involvement. Keep everything as a draft, review each creative before approval, or use the calendar to change the plan. Autopilot should feel like a dependable assistant, not a black box.",
        ],
      },
    ],
  },
  {
    slug: "sources-and-privacy",
    group: "control",
    eyebrow: "Make it yours",
    title: "Sources and privacy",
    description:
      "Where BrandForge gets context and images, and how you stay in control of what is used.",
    sections: [
      {
        id: "source-order",
        title: "Source order",
        paragraphs: [
          "The best source is normally the business itself. That is why uploaded photographs and approved brand assets have priority. Verified assets from your own website can support them. Other creative sources are only used when they match the direction you selected and improve the post.",
        ],
        bullets: [
          "Your uploaded assets",
          "Verified assets from your website",
          "Appropriate licensed or stock-style supporting visuals, when enabled",
          "AI-assisted visuals, when you choose a creative direction that benefits from them",
        ],
      },
      {
        id: "your-control",
        title: "Your control",
        paragraphs: [
          "You can see the sources behind a draft and choose another image or direction. Your content is not published automatically. Read the Privacy Policy for the full explanation of how account and business information is handled.",
        ],
      },
    ],
  },
  {
    slug: "troubleshooting",
    group: "help",
    eyebrow: "Help",
    title: "Troubleshooting",
    description:
      "The straightforward checks to make when a scan, draft or connection needs attention.",
    sections: [
      {
        id: "scan-needs-help",
        title: "If a website scan needs help",
        paragraphs: [
          "First, check that the website address is correct and publicly reachable. Some sites restrict automated access or load their most important content after a long delay. You can still continue by confirming or correcting the details BrandForge found.",
        ],
      },
      {
        id: "a-post-failed",
        title: "If a post did not finish",
        paragraphs: [
          "Refresh the page once, then use the retry option. If only one creative did not finish, the other draft is kept. Retrying should not discard a completed post. If it happens again, contact support with the business name and the time it happened so the team can trace the run.",
        ],
      },
      {
        id: "need-a-human",
        title: "When you need a human",
        paragraphs: [
          "For anything that looks wrong or feels unclear, include a screenshot and a short description of what you expected to happen. That makes it much quicker to help.",
        ],
      },
    ],
  },
];

export const overviewArticle: DocArticle = {
  slug: "",
  group: "getting-started",
  eyebrow: "BrandForge docs",
  title: "Make content that feels like your business.",
  description:
    "A practical guide to the tools, choices and safeguards behind BrandForge. Start here, then follow the parts that matter to you.",
  sections: [
    {
      id: "what-brandforge-does",
      title: "What BrandForge does",
      paragraphs: [
        "BrandForge helps independent businesses turn what they already know and have into social content they would be proud to publish. It starts by understanding the business, then helps plan, create, edit, approve and schedule posts.",
        "It is not designed to flood your channels with generic output. The aim is useful, commercially minded content that sounds like a real business talking to real customers.",
      ],
    },
    {
      id: "how-it-fits-together",
      title: "How it fits together",
      paragraphs: [
        "Your website, your answers and the assets you choose to share build a living Brand Brain. That context informs each content idea. You retain the final say over the words, visuals and timing before anything is published.",
      ],
      bullets: [
        "Understand the business before creating content",
        "Use real assets first, with clear source information",
        "Create posts with a commercial purpose and a distinct role",
        "Edit, approve and schedule with control at every step",
      ],
    },
    {
      id: "choose-a-place-to-start",
      title: "Choose a place to start",
      paragraphs: [
        "New here? Read Your first onboarding. Already have a workspace? Go straight to creating, editing or reviewing posts. If something needs attention, the troubleshooting guide is a good first stop.",
      ],
    },
  ],
};

export function getDoc(slug: string) {
  return docs.find((doc) => doc.slug === slug);
}

"use client";

import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  CalendarCheck2,
  Check,
  CheckCircle2,
  Menu,
  Pause,
  Play,
  Sparkles,
  WandSparkles,
  X as Close,
} from "lucide-react";
import {
  SiFacebook,
  SiInstagram,
  SiTiktok,
  SiX,
  SiYoutube,
} from "react-icons/si";
import { useEffect, useRef, useState } from "react";
import { BrandMark } from "@/components/brandforge/brand-mark";
import {
  CalendarShowcase,
  type CalendarPost,
} from "@/components/marketing/calendar-showcase";
import { ComparisonShowcase } from "@/components/marketing/comparison-showcase";
import {
  annualPricePence,
  PLAN_CONFIG,
  type BillingInterval,
} from "@/lib/billing/plans";
import styles from "./landing-staging.module.css";

const audienceWords = [
  "busy founders",
  "local businesses",
  "shop owners",
  "bars & pubs",
  "salons",
  "restaurants",
] as const;

const platforms = [
  { label: "Instagram", icon: SiInstagram, colour: "#e1306c" },
  { label: "TikTok", icon: SiTiktok, colour: "#181816" },
  { label: "Facebook", icon: SiFacebook, colour: "#1877f2" },
  { label: "X", icon: SiX, colour: "#181816" },
  { label: "YouTube", icon: SiYoutube, colour: "#ff0033" },
] as const;

const steps = [
  {
    icon: WandSparkles,
    title: "Teach us your business",
    body: "Share your website, offers, audience, tone and visual style. BrandForge turns it into a reusable brand brain.",
  },
  {
    icon: Sparkles,
    title: "Get a week of content",
    body: "Receive platform-ready ideas, captions and branded creative shaped around what your business needs to say.",
  },
  {
    icon: CalendarCheck2,
    title: "Approve or go autopilot",
    body: "Edit anything, move the date, approve the week or let Autopilot keep the calendar moving for you.",
  },
  {
    icon: BarChart3,
    title: "Learn what performs",
    body: "See what earns attention, then use those signals to make the next round of content sharper.",
  },
] as const;

const benefits = [
  {
    number: "01",
    title: "Save 5–8 hours every week",
    body: "Replace scattered notes, blank Canva files and Sunday-night caption writing with one ready-to-review week.",
  },
  {
    number: "02",
    title: "One home for every channel",
    body: "Create for Instagram, TikTok, Facebook, X and YouTube without starting from zero five times.",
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
] as const;

const audiences = [
  {
    id: "founders",
    tab: "Founders",
    eyebrow: "FOR FOUNDERS",
    title: "Keep showing up without becoming your own content team.",
    body: "Turn what you are building, learning and selling into a consistent social presence—without losing the hours needed to run the company.",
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
    ],
  },
  {
    id: "local",
    tab: "Local businesses",
    eyebrow: "FOR LOCAL BUSINESSES",
    title: "Make the quality people see in person obvious online.",
    body: "BrandForge turns services, seasonal moments and everyday proof into content that gives nearby customers a reason to choose you.",
    image: "/staging/audiences/local-electrician.webp",
    imageAlt:
      "A local electrician professionally testing a consumer unit in a modern home",
    bullets: [
      "Create around services, availability and local moments",
      "Build trust with useful, specific posts—not generic filler",
      "Stay active even through your busiest weeks",
    ],
    metrics: [
      ["51", "example clicks"],
      ["22", "example saves"],
      ["7 days", "planned"],
    ],
  },
  {
    id: "shops",
    tab: "Coffee shops",
    eyebrow: "FOR COFFEE SHOPS",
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
    ],
  },
  {
    id: "hospitality",
    tab: "Bars & hospitality",
    eyebrow: "FOR HOSPITALITY",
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
    ],
  },
] as const;

const suitability = {
  no: [
    "You only post once every few months and do not want a consistent presence",
    "You want generic viral content with no connection to your business",
    "You need a fully managed agency to make every decision for you",
    "You are not ready to share what makes your business different",
  ],
  yes: [
    "You run a busy business and social media keeps slipping down the list",
    "You want a complete week without spending every evening creating it",
    "You care about sounding and looking like your actual brand",
    "You want control now, with the option to automate more later",
    "You need one calmer system for ideas, creative, scheduling and learning",
  ],
} as const;

const planFeatures = {
  STARTER: [
    "1 brand workspace",
    "100 AI credits every month",
    "5 connected social channels",
    "Content calendar and brand context",
    "Create, edit, schedule and publish",
  ],
  GROWTH: [
    "3 brand workspaces and 3 teammates",
    "300 AI credits every month",
    "15 connected social channels",
    "Campaigns, Autopilot and approvals",
    "Video, analytics and priority generation",
  ],
} as const;

const testimonials = [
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
] as const;

const contentCards = [
  {
    image: "/comparisons/salon.webp",
    label: "Salon",
    title: "Soft shape. Strong identity.",
    platform: "Instagram",
  },
  {
    image: "/comparisons/cafe.webp",
    label: "Cafe",
    title: "The quiet ten minutes customers remember.",
    platform: "TikTok",
  },
  {
    image: "/comparisons/restaurant.webp",
    label: "Restaurant",
    title: "A menu moment worth booking for.",
    platform: "Instagram",
  },
  {
    image: "/comparisons/pub.webp",
    label: "Pub",
    title: "Friday starts here.",
    platform: "Facebook",
  },
  {
    image: "/comparisons/local-service.webp",
    label: "Local service",
    title: "Clean work. Clear communication.",
    platform: "X",
  },
  {
    image: "/comparisons/saas.webp",
    label: "SaaS",
    title: "Make the next decision obvious.",
    platform: "LinkedIn",
  },
] as const;

const pulseboardLaunchWeek = [
  {
    day: "Mon",
    date: "12",
    image: "/staging/calendar/pulseboard/day-1-teaser.webp",
    platform: "Instagram",
    Icon: SiInstagram,
    time: "9:30 AM",
    status: "Published",
    caption:
      "Something calmer is coming. Pulseboard turns scattered product signals into one clear view.",
  },
  {
    day: "Tue",
    date: "13",
    image: "/staging/calendar/pulseboard/day-2-problem.webp",
    platform: "TikTok",
    Icon: SiTiktok,
    time: "12:15 PM",
    status: "Published",
    caption:
      "Spreadsheets tell you what happened. Pulseboard shows where customers get stuck—and what to fix next.",
  },
  {
    day: "Wed",
    date: "14",
    image: "/staging/calendar/pulseboard/day-3-feature.webp",
    platform: "X",
    Icon: SiX,
    time: "10:00 AM",
    status: "Scheduled",
    caption:
      "Meet the live growth view: cohorts, retention and momentum in one dashboard built for small SaaS teams.",
  },
  {
    day: "Thu",
    date: "15",
    image: "/staging/calendar/pulseboard/day-4-team.webp",
    platform: "YouTube",
    Icon: SiYoutube,
    time: "4:45 PM",
    status: "Ready to approve",
    caption:
      "Three people, one shared view. Give product, growth and support the same customer story.",
  },
  {
    day: "Fri",
    date: "16",
    image: "/staging/calendar/pulseboard/day-5-launch.webp",
    platform: "Instagram",
    Icon: SiInstagram,
    time: "9:00 AM",
    status: "Launch day",
    caption:
      "Pulseboard is live. One home for the signals that tell you what users love, miss and need next.",
  },
  {
    day: "Sat",
    date: "17",
    image: "/staging/calendar/pulseboard/day-6-founder.webp",
    platform: "TikTok",
    Icon: SiTiktok,
    time: "11:30 AM",
    status: "Ready to approve",
    caption:
      "Built by a founder tired of stitching together five dashboards before every product decision.",
  },
  {
    day: "Sun",
    date: "18",
    image: "/staging/calendar/pulseboard/day-7-results.webp",
    platform: "X",
    Icon: SiX,
    time: "6:30 PM",
    status: "Next up",
    caption:
      "One week in: faster questions, clearer priorities and a product team moving from the same truth.",
  },
] as const satisfies readonly CalendarPost[];

const faqs = [
  {
    question: "Can I use BrandForge for free?",
    answer:
      "Yes. The Free plan includes 10 generation credits every month and does not require a payment card. Upgrade only when you need more content or features.",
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
      "BrandForge creates content for Instagram, TikTok, Facebook, X and YouTube. Direct publishing availability varies by platform as integrations complete their production rollout.",
  },
  {
    question: "Can I cancel a paid plan?",
    answer:
      "Yes. Cancel from your billing page at any time. Paid features continue until the end of your billing period, then your workspace moves to Free.",
  },
  {
    question: "Is this replacing a designer or social media manager?",
    answer:
      "It is built to remove the repetitive blank-page work. You still own the taste, context and final decision—and can edit or pause anything before it goes live.",
  },
] as const;

function pounds(pence: number) {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency: "GBP",
  }).format(pence / 100);
}

export function LandingStagingPage() {
  const [audienceIndex, setAudienceIndex] = useState(0);
  const [audienceTab, setAudienceTab] =
    useState<(typeof audiences)[number]["id"]>("founders");
  const [billing, setBilling] = useState<BillingInterval>("ANNUAL");
  const [menuOpen, setMenuOpen] = useState(false);
  const [videoPlaying, setVideoPlaying] = useState(true);
  const carouselRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const activeAudience =
    audiences.find((audience) => audience.id === audienceTab) ?? audiences[0];

  useEffect(() => {
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reducedMotion) return;

    const timer = window.setInterval(() => {
      setAudienceIndex((current) => (current + 1) % audienceWords.length);
    }, 2400);

    return () => window.clearInterval(timer);
  }, []);

  function moveCarousel(direction: -1 | 1) {
    carouselRef.current?.scrollBy({
      left: direction * Math.min(window.innerWidth * 0.82, 430),
      behavior: "smooth",
    });
  }

  function toggleVideo() {
    if (!videoRef.current) return;
    if (videoRef.current.paused) {
      void videoRef.current.play();
      setVideoPlaying(true);
    } else {
      videoRef.current.pause();
      setVideoPlaying(false);
    }
  }

  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <nav className={styles.nav} aria-label="Staging page navigation">
          <BrandMark href="/landing-staging" />
          <div className={styles.navLinks}>
            <a href="#how">How it works</a>
            <a href="#built-for">Built for</a>
            <a href="#pricing">Pricing</a>
            <a href="#story">Our story</a>
          </div>
          <div className={styles.navActions}>
            <Link href="/login">Sign in</Link>
            <Link className={styles.primaryButtonSmall} href="/signup">
              Start free <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <button
            className={styles.menuButton}
            type="button"
            aria-expanded={menuOpen}
            aria-label={menuOpen ? "Close menu" : "Open menu"}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <Close /> : <Menu />}
          </button>
        </nav>
        {menuOpen && (
          <div className={styles.mobileMenu}>
            <a href="#how" onClick={() => setMenuOpen(false)}>
              How it works
            </a>
            <a href="#built-for" onClick={() => setMenuOpen(false)}>
              Built for
            </a>
            <a href="#pricing" onClick={() => setMenuOpen(false)}>
              Pricing
            </a>
            <a href="#story" onClick={() => setMenuOpen(false)}>
              Our story
            </a>
            <Link href="/signup">Start creating free</Link>
          </div>
        )}
      </header>

      <section className={styles.hero}>
        <div className={styles.heroGlow} aria-hidden="true" />
        <div className={styles.shell}>
          <div className={styles.platformPromise}>
            <span className={styles.platformStack} aria-hidden="true">
              {platforms.slice(0, 4).map(({ label, icon: Icon }) => (
                <i key={label}>
                  <Icon />
                </i>
              ))}
            </span>
            <strong>One brand. Five channels. A week ready at once.</strong>
          </div>
          <h1>
            Save <em>5–8 hours</em> every week.
            <span>
              Built for{" "}
              <strong key={audienceWords[audienceIndex]} aria-live="polite">
                {audienceWords[audienceIndex]}
              </strong>
            </span>
          </h1>
          <p className={styles.heroCopy}>
            BrandForge learns your business, creates the posts and keeps your
            calendar moving—while you stay in control of every word, visual and
            publish date.
          </p>
          <div className={styles.heroActions}>
            <Link className={styles.primaryButton} href="/signup">
              Create my first week free
              <ArrowRight size={18} aria-hidden="true" />
            </Link>
            <a className={styles.secondaryButton} href="#video">
              <Play size={17} fill="currentColor" aria-hidden="true" />
              Watch BrandForge work
            </a>
          </div>
          <div className={styles.reassurance}>
            <span>
              <Check size={15} /> 10 free credits monthly
            </span>
            <span>No card required</span>
            <span>Approve before publishing</span>
          </div>
        </div>
      </section>

      <section className={styles.platformStrip} aria-label="Content platforms">
        <div className={styles.shell}>
          <p>Shape one idea for every place your customers scroll</p>
          <div className={styles.platforms}>
            {platforms.map(({ label, icon: Icon, colour }) => (
              <div key={label}>
                <span style={{ color: colour }}>
                  <Icon aria-hidden="true" />
                </span>
                {label}
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.videoSection} id="video">
        <div className={`${styles.shell} ${styles.videoGrid}`}>
          <div className={styles.sectionCopy}>
            <p className={styles.kicker}>BRANDFORGE IN ACTION</p>
            <h2>Give it the goal. Get the content week.</h2>
            <p>
              BrandForge turns one business goal into timely, channel-ready
              content—then puts it where you can edit, approve and schedule it.
            </p>
            <ul className={styles.tickList}>
              <li>Brand context learned once and reused</li>
              <li>Captions and creative made together</li>
              <li>Your approval stays in the loop</li>
            </ul>
            <Link className={styles.inlineLink} href="/signup">
              Put my content on autopilot <ArrowRight size={17} />
            </Link>
          </div>
          <div className={styles.videoFrame}>
            <video
              ref={videoRef}
              aria-label="BrandForge creating and preparing social content"
              autoPlay
              loop
              muted
              playsInline
              preload="metadata"
            >
              <source
                src="/videos/brandforge-autopilot-reel.mp4"
                type="video/mp4"
              />
            </video>
            <button
              type="button"
              onClick={toggleVideo}
              aria-label={
                videoPlaying ? "Pause product video" : "Play product video"
              }
            >
              {videoPlaying ? <Pause /> : <Play fill="currentColor" />}
            </button>
          </div>
        </div>
      </section>

      <section className={styles.howSection} id="how">
        <div className={styles.shell}>
          <div className={styles.centredHeading}>
            <p className={styles.kicker}>HOW IT WORKS</p>
            <h2>From “we should post” to a full week in four steps.</h2>
            <p>
              A simple workflow for people who have a business to run, not a
              content department to manage.
            </p>
          </div>
          <div className={styles.steps}>
            {steps.map(({ icon: Icon, title, body }, index) => (
              <article key={title}>
                <span>0{index + 1}</span>
                <div>
                  <Icon aria-hidden="true" />
                </div>
                <h3>{title}</h3>
                <p>{body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.benefitsSection}>
        <div className={styles.shell}>
          <div className={styles.centredHeading}>
            <p className={styles.kicker}>WHAT YOU&apos;LL GET</p>
            <h2>Everything needed to keep the brand moving.</h2>
          </div>
          <div className={styles.benefits}>
            {benefits.map((benefit) => (
              <article key={benefit.number}>
                <span>{benefit.number}</span>
                <h3>{benefit.title}</h3>
                <p>{benefit.body}</p>
              </article>
            ))}
          </div>
          <div className={styles.sectionCta}>
            <Link className={styles.primaryButton} href="/signup">
              Start creating free <ArrowRight size={18} />
            </Link>
            <small>10 free credits every month. No card required.</small>
          </div>
        </div>
      </section>

      <section className={styles.calendarSection}>
        <div className={styles.shell}>
          <div className={styles.splitHeading}>
            <div>
              <p className={styles.kicker}>YOUR WEEK, IN ONE VIEW</p>
              <h2>A calmer way to stay consistent.</h2>
            </div>
            <p>
              See what is ready, what needs approval and what is scheduled
              without switching between five different apps.
            </p>
          </div>
          <CalendarShowcase
            posts={pulseboardLaunchWeek}
            initialIndex={4}
            calendarLabel="PULSEBOARD LAUNCH"
            rangeLabel="12–18 August"
            readyLabel="Campaign ready"
          />
        </div>
      </section>

      <section className={styles.audienceSection} id="built-for">
        <div className={styles.shell}>
          <div className={styles.centredHeading}>
            <p className={styles.kicker}>BUILT FOR YOU</p>
            <h2>Built for the way your business actually works.</h2>
            <p>
              Different businesses need different stories. The hours saved are
              the same.
            </p>
          </div>
          <div
            className={styles.audienceTabs}
            role="tablist"
            aria-label="Choose your business type"
          >
            {audiences.map((audience) => (
              <button
                key={audience.id}
                type="button"
                role="tab"
                aria-selected={activeAudience.id === audience.id}
                onClick={() => setAudienceTab(audience.id)}
              >
                {audience.tab}
              </button>
            ))}
          </div>
          <div
            className={styles.audiencePanel}
            role="tabpanel"
            key={activeAudience.id}
          >
            <div className={styles.audienceCopy}>
              <p className={styles.kicker}>{activeAudience.eyebrow}</p>
              <h3>{activeAudience.title}</h3>
              <p>{activeAudience.body}</p>
              <ul className={styles.tickList}>
                {activeAudience.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
              <Link className={styles.primaryButton} href="/signup">
                Make my first week <ArrowRight size={18} />
              </Link>
            </div>
            <div className={styles.audienceVisual}>
              <div className={styles.audienceImage}>
                <Image
                  src={activeAudience.image}
                  alt={activeAudience.imageAlt}
                  fill
                  sizes="(max-width: 800px) 100vw, 50vw"
                />
                <span>Made with BrandForge</span>
              </div>
              <div className={styles.metricRow}>
                {activeAudience.metrics.map(([value, label]) => (
                  <div key={label}>
                    <strong>{value}</strong>
                    <span>{label}</span>
                  </div>
                ))}
              </div>
              <small>
                Illustrative examples. Results vary by audience, offer and
                account history.
              </small>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.comparisonSection}>
        <div className={styles.shell}>
          <div className={styles.splitHeading}>
            <div>
              <p className={styles.kicker}>CONTENT WITH A POINT OF VIEW</p>
              <h2>See the difference a clearer brand can make.</h2>
            </div>
            <p>
              Move the comparison, switch business types and explore the
              reporting experience already on the current BrandForge site.
            </p>
          </div>
          <ComparisonShowcase />
        </div>
      </section>

      <section className={styles.fitSection}>
        <div className={styles.shell}>
          <div className={styles.centredHeading}>
            <p className={styles.kicker}>A QUICK FIT CHECK</p>
            <h2>Is BrandForge right for you?</h2>
            <p>
              It works best for businesses ready to make consistency a system,
              not another promise for next week.
            </p>
          </div>
          <div className={styles.fitGrid}>
            <article className={styles.notForYou}>
              <span>Probably not</span>
              <h3>This is not for you if…</h3>
              <ul>
                {suitability.no.map((item) => (
                  <li key={item}>
                    <Close aria-hidden="true" /> {item}
                  </li>
                ))}
              </ul>
            </article>
            <article className={styles.forYou}>
              <span>Sounds like you</span>
              <h3>This is for you if…</h3>
              <ul>
                {suitability.yes.map((item) => (
                  <li key={item}>
                    <Check aria-hidden="true" /> {item}
                  </li>
                ))}
              </ul>
            </article>
          </div>
          <div className={styles.sectionCta}>
            <Link className={styles.primaryButton} href="/signup">
              Start my free workspace <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      </section>

      <section className={styles.pricingSection} id="pricing">
        <div className={styles.shell}>
          <div className={styles.centredHeading}>
            <p className={styles.kicker}>SIMPLE PRICING</p>
            <h2>Start free. Upgrade when consistency starts paying back.</h2>
            <p>
              No agency retainer and no complicated seat maths. Choose the
              capacity your business needs.
            </p>
          </div>
          <div className={styles.billingToggle}>
            {(["MONTHLY", "ANNUAL"] as const).map((interval) => (
              <button
                type="button"
                key={interval}
                aria-pressed={billing === interval}
                onClick={() => setBilling(interval)}
              >
                {interval === "MONTHLY" ? "Monthly" : "Yearly"}
                {interval === "ANNUAL" && <span>Save 20%</span>}
              </button>
            ))}
          </div>
          <div className={styles.pricingGrid}>
            {(["STARTER", "GROWTH"] as const).map((plan) => {
              const config = PLAN_CONFIG[plan];
              const yearly = annualPricePence(plan);
              const monthlyPrice =
                billing === "ANNUAL"
                  ? Math.round(yearly / 12)
                  : config.monthlyPricePence;
              const growth = plan === "GROWTH";
              return (
                <article
                  key={plan}
                  className={growth ? styles.featuredPlan : undefined}
                >
                  {growth && <div className={styles.popular}>MOST POPULAR</div>}
                  <p className={styles.kicker}>
                    {growth ? "FOR GROWING TEAMS" : "FOR ONE BUSY BUSINESS"}
                  </p>
                  <h3>{config.name}</h3>
                  <p>{config.description}</p>
                  <div className={styles.price}>
                    <strong>{pounds(monthlyPrice)}</strong>
                    <span>/ month</span>
                  </div>
                  <small>
                    {billing === "ANNUAL"
                      ? `${pounds(yearly)} billed yearly`
                      : "Billed monthly. Cancel anytime."}
                  </small>
                  <ul>
                    {planFeatures[plan].map((feature) => (
                      <li key={feature}>
                        <CheckCircle2 aria-hidden="true" /> {feature}
                      </li>
                    ))}
                  </ul>
                  <Link href="/signup">
                    Start free <ArrowRight size={17} />
                  </Link>
                </article>
              );
            })}
          </div>
          <p className={styles.freePlan}>
            Just exploring? Start on Free with 10 credits every month and no
            payment card. <Link href="/pricing">Compare every plan</Link>
          </p>
        </div>
      </section>

      <section className={styles.storySection} id="story">
        <div className={`${styles.shell} ${styles.storyGrid}`}>
          <div className={styles.storyPortrait} aria-hidden="true">
            <div className={styles.storyIcon}>
              <Image
                src="/brand/brandforge-app-icon-1024.png"
                alt=""
                width={124}
                height={124}
              />
            </div>
            <span>Built for the people doing the work.</span>
          </div>
          <div className={styles.storyCopy}>
            <p className={styles.kicker}>WHY WE BUILT BRANDFORGE</p>
            <h2>
              Great businesses should not disappear online because Tuesday got
              busy.
            </h2>
            <p>
              BrandForge started with a simple frustration: independent
              businesses have stories worth sharing, but rarely have spare hours
              to turn every offer, update and customer moment into polished
              social content.
            </p>
            <p>
              The tools already available tended to solve only one piece. One
              place for graphics. Another for captions. Another for scheduling.
              The business owner was still the person joining everything
              together late at night.
            </p>
            <blockquote>
              We are building BrandForge to be the organised content partner in
              the room—the one that learns the business, prepares the week and
              still leaves the final call with you.
            </blockquote>
            <div className={styles.storySignature}>
              <strong>The BrandForge team</strong>
              <span>Building a calmer way to grow</span>
            </div>
          </div>
        </div>
      </section>

      <section className={styles.faqSection} id="faq">
        <div className={`${styles.shell} ${styles.faqGrid}`}>
          <div className={styles.sectionCopy}>
            <p className={styles.kicker}>QUESTIONS, ANSWERED</p>
            <h2>Everything you need to know before your first week.</h2>
            <p>
              Start small, keep control and only add automation when it earns
              your trust.
            </p>
          </div>
          <div className={styles.faqList}>
            {faqs.map((faq, index) => (
              <details key={faq.question} open={index === 0}>
                <summary>
                  {faq.question}
                  <span aria-hidden="true">+</span>
                </summary>
                <p>{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className={styles.testimonialSection}>
        <div className={styles.shell}>
          <div className={styles.centredHeading}>
            <p className={styles.kicker}>WHAT OUR CUSTOMERS ARE SAYING</p>
            <h2>Less second-guessing. More “that is ready.”</h2>
          </div>
          <div className={styles.testimonialGrid}>
            {testimonials.map((testimonial) => (
              <article key={testimonial.role}>
                <div className={styles.stars} aria-label="Five stars">
                  ★★★★★
                </div>
                <blockquote>“{testimonial.quote}”</blockquote>
                <span>{testimonial.role}</span>
              </article>
            ))}
          </div>
          <p className={styles.previewNote}>
            Preview copy carried over from the current site. Replace with
            verified customer quotes before publishing this staging page.
          </p>
        </div>
      </section>

      <section className={styles.carouselSection}>
        <div className={styles.shell}>
          <div className={styles.carouselHeading}>
            <div>
              <p className={styles.kicker}>CREATED WITH BRANDFORGE</p>
              <h2>A week of content should look this considered.</h2>
            </div>
            <div className={styles.carouselControls}>
              <button
                type="button"
                onClick={() => moveCarousel(-1)}
                aria-label="Previous content examples"
              >
                <ArrowLeft />
              </button>
              <button
                type="button"
                onClick={() => moveCarousel(1)}
                aria-label="Next content examples"
              >
                <ArrowRight />
              </button>
            </div>
          </div>
        </div>
        <div className={styles.carousel} ref={carouselRef}>
          <div className={styles.carouselLead} aria-hidden="true" />
          {contentCards.map((card) => (
            <article key={card.label}>
              <div className={styles.carouselImage}>
                <Image
                  src={card.image}
                  alt={`BrandForge content example for a ${card.label.toLowerCase()}`}
                  fill
                  sizes="(max-width: 700px) 78vw, 360px"
                />
              </div>
              <div>
                <span>
                  {card.label} · {card.platform}
                </span>
                <h3>{card.title}</h3>
              </div>
            </article>
          ))}
          <div className={styles.carouselTrail} aria-hidden="true" />
        </div>
      </section>

      <section className={styles.finalCta}>
        <div className={styles.shell}>
          <div>
            <Sparkles aria-hidden="true" />
            <p className={styles.kicker}>YOUR NEXT WEEK CAN BE READY TODAY</p>
            <h2>
              Give the business your time. Let BrandForge handle the blank page.
            </h2>
            <p>
              Create your first content for free. Keep every edit, approval and
              publish decision in your hands.
            </p>
            <Link className={styles.lightButton} href="/signup">
              Create my first week <ArrowRight size={18} />
            </Link>
            <small>10 free credits monthly. No card required.</small>
          </div>
        </div>
      </section>

      <footer className={styles.footer}>
        <div className={`${styles.shell} ${styles.footerGrid}`}>
          <div>
            <BrandMark href="/landing-staging" />
            <p>Better social content, handled.</p>
          </div>
          <div>
            <strong>Product</strong>
            <a href="#how">How it works</a>
            <a href="#built-for">Built for</a>
            <a href="#pricing">Pricing</a>
          </div>
          <div>
            <strong>Company</strong>
            <a href="#story">Our story</a>
            <Link href="/blog">Blog</Link>
            <Link href="/privacy">Privacy</Link>
          </div>
          <div>
            <strong>Account</strong>
            <Link href="/signup">Start free</Link>
            <Link href="/login">Sign in</Link>
            <Link href="/terms">Terms</Link>
          </div>
        </div>
        <div className={`${styles.shell} ${styles.footerBottom}`}>
          <span>© {new Date().getFullYear()} BrandForge</span>
          <span>Staging concept — not linked from the live homepage</span>
        </div>
      </footer>
    </main>
  );
}

import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  ChevronRight,
  CirclePlay,
  Clock3,
  LayoutGrid,
  MessageCircle,
  MousePointerClick,
  Palette,
  ShieldCheck,
  Sparkles,
  WandSparkles,
  Zap,
} from "lucide-react";
import { BrandMark } from "@/components/brandforge/brand-mark";
import { productConfig } from "@/lib/config/product";

const week = [
  {
    day: "MON",
    date: "27",
    label: "Behind the scenes",
    caption: "The small details that make every order feel special.",
    tone: "coffee",
    status: "Approved",
  },
  {
    day: "TUE",
    date: "28",
    label: "Quick tip",
    caption: "Three ways to get more from your morning routine.",
    tone: "sage",
    status: "Scheduled",
  },
  {
    day: "WED",
    date: "29",
    label: "Product story",
    caption: "Made slowly. Enjoyed in seconds.",
    tone: "orange",
    status: "Scheduled",
  },
  {
    day: "THU",
    date: "30",
    label: "Customer favourite",
    caption: "The one everyone keeps coming back for.",
    tone: "cream",
    status: "Scheduled",
  },
  {
    day: "FRI",
    date: "31",
    label: "Weekend offer",
    caption: "Your Friday treat is waiting.",
    tone: "ink",
    status: "Scheduled",
  },
  {
    day: "SAT",
    date: "01",
    label: "Local story",
    caption: "A good day starts just around the corner.",
    tone: "blue",
    status: "Scheduled",
  },
  {
    day: "SUN",
    date: "02",
    label: "Sunday reset",
    caption: "A slower start for a better week.",
    tone: "rose",
    status: "Scheduled",
  },
] as const;

const benefits = [
  {
    icon: Clock3,
    title: "Get your time back",
    copy: "No more losing evenings to content planning, captions and Canva.",
  },
  {
    icon: Palette,
    title: "Always look on-brand",
    copy: "Every post follows your colours, voice, offers and visual style.",
  },
  {
    icon: CalendarDays,
    title: "Never wonder what to post",
    copy: "Open your calendar and see a complete week ready for approval.",
  },
  {
    icon: Zap,
    title: "Keep showing up",
    copy: "Stay consistent even when running the business gets busy.",
  },
  {
    icon: MousePointerClick,
    title: "Approve in one click",
    copy: "Review, edit or approve. BrandForge handles everything after that.",
  },
  {
    icon: ShieldCheck,
    title: "You stay in control",
    copy: "Choose approval mode or switch on autopilot when you are ready.",
  },
] as const;

const faqs = [
  {
    question: "Does BrandForge post automatically?",
    answer:
      "It can. Choose approval mode to review every post first, or turn on autopilot and let approved content publish to your connected Instagram account on schedule.",
  },
  {
    question: "Will the posts actually look like my business?",
    answer:
      "Yes. During setup, BrandForge learns your brand colours, tone of voice, audience, services and goals. That profile guides every idea, caption and creative.",
  },
  {
    question: "Can I edit a post before it goes live?",
    answer:
      "Absolutely. You can review the creative and caption, make changes, move the scheduled date or approve it exactly as it is.",
  },
  {
    question: "Do I need design or social media experience?",
    answer:
      "No. BrandForge is built for business owners, not marketers. Give it the basics about your business and it turns them into a usable content plan.",
  },
  {
    question: "What social platform does it support?",
    answer:
      "The MVP is focused on Instagram so the experience stays simple and reliable. More channels can be added as the platform grows.",
  },
] as const;

function PrimaryCta({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <Link
      href={`${productConfig.appUrl}/signup`}
      className={`marketing-primary-cta ${className}`}
    >
      {children}
      <ArrowRight aria-hidden="true" size={18} />
    </Link>
  );
}

export default function Home() {
  return (
    <main className="marketing-site">
      <header className="marketing-nav-wrap">
        <nav className="marketing-shell marketing-nav" aria-label="Main">
          <BrandMark />
          <div className="marketing-nav-links">
            <a href="#product">Product</a>
            <a href="#benefits">Benefits</a>
            <a href="#how-it-works">How it works</a>
            <a href="#faq">FAQ</a>
          </div>
          <div className="marketing-nav-actions">
            <Link
              className="marketing-sign-in"
              href={`${productConfig.appUrl}/login`}
            >
              Sign in
            </Link>
            <PrimaryCta className="marketing-nav-cta">
              Get your first week
            </PrimaryCta>
          </div>
        </nav>
      </header>

      <section className="marketing-hero">
        <div className="marketing-shell marketing-hero-inner">
          <div className="marketing-pill">
            <Sparkles aria-hidden="true" size={15} />
            Your social content team, without the overhead
          </div>
          <h1>
            7 days of content.
            <br />
            <span>Ready to go.</span>
          </h1>
          <p className="marketing-hero-copy">
            BrandForge creates your posts, writes the captions and fills your
            content calendar. You run the business—we&apos;ll handle the
            content.
          </p>
          <div className="marketing-hero-actions">
            <PrimaryCta>Get my first 7 days</PrimaryCta>
            <a className="marketing-secondary-cta" href="#how-it-works">
              <CirclePlay aria-hidden="true" size={18} />
              See how it works
            </a>
          </div>
          <div className="marketing-reassurance" aria-label="Key benefits">
            <span>
              <Check aria-hidden="true" size={15} /> No content planning
            </span>
            <span>
              <Check aria-hidden="true" size={15} /> No design work
            </span>
            <span>
              <Check aria-hidden="true" size={15} /> You approve the posts
            </span>
          </div>
        </div>

        <div className="marketing-shell marketing-product-stage" id="product">
          <div className="marketing-stage-glow" />
          <div className="marketing-calendar-window">
            <div className="marketing-window-topbar">
              <div>
                <span className="marketing-window-eyebrow">YOUR CONTENT</span>
                <h2>Next seven days—done.</h2>
              </div>
              <div className="marketing-window-actions">
                <span>
                  <span className="marketing-live-dot" /> Instagram connected
                </span>
                <button type="button">
                  <WandSparkles aria-hidden="true" size={15} />
                  Autopilot on
                </button>
              </div>
            </div>
            <div className="marketing-week">
              {week.map((post) => (
                <article
                  className="marketing-day"
                  key={`${post.day}-${post.date}`}
                >
                  <div className="marketing-day-heading">
                    <span>{post.day}</span>
                    <strong>{post.date}</strong>
                  </div>
                  <div className={`marketing-post-art art-${post.tone}`}>
                    <div className="marketing-art-brand">
                      <span>ORBIT</span>
                      <small>COFFEE CO.</small>
                    </div>
                    <p>{post.label}</p>
                    <Camera aria-hidden="true" size={18} />
                  </div>
                  <div className="marketing-post-body">
                    <span>
                      <CheckCircle2 aria-hidden="true" size={13} />
                      {post.status}
                    </span>
                    <p>{post.caption}</p>
                  </div>
                </article>
              ))}
            </div>
            <div className="marketing-window-footer">
              <span>
                <CheckCircle2 aria-hidden="true" size={16} />7 posts created
              </span>
              <span>Captions included</span>
              <span>Scheduled automatically</span>
            </div>
          </div>
        </div>
      </section>

      <section className="marketing-outcomes">
        <div className="marketing-shell marketing-outcome-grid">
          <div className="marketing-outcome-intro">
            <p className="marketing-kicker">YOUR WEEK, TRANSFORMED</p>
            <h2>
              From &ldquo;what should I post?&rdquo; to{" "}
              <span>&ldquo;already sorted.&rdquo;</span>
            </h2>
          </div>
          <div className="marketing-before-after">
            <article className="marketing-before">
              <span>BEFORE BRANDFORGE</span>
              <h3>Sunday night, 9:47pm</h3>
              <ul>
                <li>
                  <span>×</span> Staring at a blank Canva page
                </li>
                <li>
                  <span>×</span> Rewriting the same caption
                </li>
                <li>
                  <span>×</span> Posting only when you remember
                </li>
              </ul>
              <p className="marketing-before-note">
                &ldquo;I&apos;ll deal with it tomorrow.&rdquo;
              </p>
            </article>
            <article className="marketing-after">
              <span>WITH BRANDFORGE</span>
              <h3>Monday morning, 8:02am</h3>
              <ul>
                <li>
                  <CheckCircle2 aria-hidden="true" /> 7 branded posts ready
                </li>
                <li>
                  <CheckCircle2 aria-hidden="true" /> Captions already written
                </li>
                <li>
                  <CheckCircle2 aria-hidden="true" /> Your week already
                  scheduled
                </li>
              </ul>
              <p className="marketing-after-note">
                &ldquo;Approved. Back to the business.&rdquo;
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className="marketing-section" id="benefits">
        <div className="marketing-shell">
          <div className="marketing-section-heading">
            <p className="marketing-kicker">LESS MARKETING. MORE BUSINESS.</p>
            <h2>Everything content usually takes from you, given back.</h2>
            <p>
              BrandForge removes the planning, writing, designing and scheduling
              that makes social media feel like another full-time job.
            </p>
          </div>
          <div className="marketing-benefit-grid">
            {benefits.map(({ icon: Icon, title, copy }) => (
              <article className="marketing-benefit-card" key={title}>
                <span className="marketing-icon-box">
                  <Icon aria-hidden="true" size={22} />
                </span>
                <h3>{title}</h3>
                <p>{copy}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="marketing-section marketing-how" id="how-it-works">
        <div className="marketing-shell">
          <div className="marketing-section-heading marketing-heading-light">
            <p className="marketing-kicker">HOW IT WORKS</p>
            <h2>Set it up once. Let the content keep moving.</h2>
          </div>
          <div className="marketing-steps">
            <article>
              <span className="marketing-step-number">01</span>
              <div className="marketing-step-icon">
                <MessageCircle aria-hidden="true" />
              </div>
              <h3>Tell us about your business</h3>
              <p>
                Share your brand, audience, services and goals in a short guided
                setup.
              </p>
            </article>
            <span className="marketing-step-arrow" aria-hidden="true">
              <ChevronRight />
            </span>
            <article>
              <span className="marketing-step-number">02</span>
              <div className="marketing-step-icon">
                <WandSparkles aria-hidden="true" />
              </div>
              <h3>We build your content week</h3>
              <p>
                BrandForge creates the ideas, designs and captions around your
                real business.
              </p>
            </article>
            <span className="marketing-step-arrow" aria-hidden="true">
              <ChevronRight />
            </span>
            <article>
              <span className="marketing-step-number">03</span>
              <div className="marketing-step-icon">
                <CalendarDays aria-hidden="true" />
              </div>
              <h3>Approve it—or use autopilot</h3>
              <p>
                Review each post or let it publish automatically while you get
                on with your day.
              </p>
            </article>
          </div>
          <div className="marketing-how-cta">
            <PrimaryCta>Build my first week</PrimaryCta>
            <span>One short setup. A complete content calendar.</span>
          </div>
        </div>
      </section>

      <section className="marketing-section marketing-control">
        <div className="marketing-shell marketing-control-grid">
          <div className="marketing-control-copy">
            <p className="marketing-kicker">AUTOPILOT, YOUR WAY</p>
            <h2>Hands-off when you want it. Hands-on when it matters.</h2>
            <p>
              Start by approving every post. When BrandForge knows your business
              and you are happy with the results, switch on autopilot.
            </p>
            <ul>
              <li>
                <CheckCircle2 aria-hidden="true" />
                Review every creative and caption
              </li>
              <li>
                <CheckCircle2 aria-hidden="true" />
                Reschedule or edit before publishing
              </li>
              <li>
                <CheckCircle2 aria-hidden="true" />
                Turn autopilot on or off at any time
              </li>
            </ul>
            <PrimaryCta>Start in approval mode</PrimaryCta>
          </div>
          <div className="marketing-approval-demo">
            <div className="marketing-demo-head">
              <div>
                <span>THURSDAY · 10:30</span>
                <strong>Ready for your approval</strong>
              </div>
              <span className="marketing-demo-badge">Instagram</span>
            </div>
            <div className="marketing-demo-post">
              <div className="marketing-demo-creative">
                <span>THE LITTLE THINGS</span>
                <strong>
                  make a big
                  <br />
                  difference.
                </strong>
                <small>ORBIT COFFEE CO.</small>
              </div>
              <div className="marketing-demo-caption">
                <span>Caption</span>
                <p>
                  It starts with the beans, but it&apos;s the care in every cup
                  that keeps our regulars coming back. ☕
                </p>
              </div>
            </div>
            <div className="marketing-demo-actions">
              <button type="button">Edit</button>
              <button type="button" className="marketing-approve-button">
                <Check aria-hidden="true" size={16} /> Approve post
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="marketing-section marketing-built-for">
        <div className="marketing-shell">
          <div className="marketing-section-heading">
            <p className="marketing-kicker">BUILT FOR BUSY BUSINESSES</p>
            <h2>Your content system, not another tool to manage.</h2>
          </div>
          <div className="marketing-business-grid">
            <article>
              <span>
                <LayoutGrid aria-hidden="true" />
              </span>
              <h3>One place for every post</h3>
              <p>
                See drafts, approvals, scheduled posts and published content in
                one clear library.
              </p>
            </article>
            <article>
              <span>
                <CalendarDays aria-hidden="true" />
              </span>
              <h3>A calendar you can trust</h3>
              <p>
                Know what is going live and when, without juggling notes or
                spreadsheets.
              </p>
            </article>
            <article>
              <span>
                <Camera aria-hidden="true" />
              </span>
              <h3>Connected to Instagram</h3>
              <p>
                Publish through a secure connected account—no copying, pasting
                or phone reminders.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className="marketing-section marketing-faq" id="faq">
        <div className="marketing-shell marketing-faq-grid">
          <div className="marketing-faq-heading">
            <p className="marketing-kicker">QUESTIONS, ANSWERED</p>
            <h2>Everything you need to know before your first week.</h2>
            <p>
              Still unsure? Start in approval mode and stay in control of every
              post.
            </p>
          </div>
          <div className="marketing-faq-list">
            {faqs.map((faq, index) => (
              <details key={faq.question} open={index === 0}>
                <summary>
                  {faq.question}
                  <span>+</span>
                </summary>
                <p>{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="marketing-final">
        <div className="marketing-shell marketing-final-card">
          <div className="marketing-final-mark">
            <Sparkles aria-hidden="true" />
          </div>
          <p className="marketing-kicker">YOUR NEXT WEEK CAN ALREADY BE DONE</p>
          <h2>
            Stop fitting content around your business.
            <br />
            <span>Let BrandForge handle it.</span>
          </h2>
          <p>
            Get seven days of branded content ready to approve, schedule and
            publish.
          </p>
          <PrimaryCta>Get my first 7 days</PrimaryCta>
          <small>No design skills needed. You stay in control.</small>
        </div>
      </section>

      <footer className="marketing-footer">
        <div className="marketing-shell marketing-footer-main">
          <div>
            <BrandMark />
            <p>Great content, handled. So you can run the business.</p>
          </div>
          <div className="marketing-footer-links">
            <div>
              <strong>Product</strong>
              <a href="#product">Content calendar</a>
              <a href="#benefits">Benefits</a>
              <a href="#how-it-works">How it works</a>
            </div>
            <div>
              <strong>Account</strong>
              <Link href={`${productConfig.appUrl}/signup`}>Get started</Link>
              <Link href={`${productConfig.appUrl}/login`}>Sign in</Link>
              <a href="#faq">FAQ</a>
            </div>
          </div>
        </div>
        <div className="marketing-shell marketing-footer-bottom">
          <span>© {new Date().getFullYear()} BrandForge</span>
          <span>Made for businesses with better things to do.</span>
        </div>
      </footer>
    </main>
  );
}

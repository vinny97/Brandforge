import Link from "next/link";
import {
  CalendarDays,
  Camera,
  Check,
  CheckCircle2,
  MessageCircle,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { SiInstagram, SiTiktok, SiX, SiYoutube } from "react-icons/si";
import { CalendarShowcase } from "@/components/marketing/calendar-showcase";
import { ComparisonShowcase } from "@/components/marketing/comparison-showcase";
import {
  MarketingFooter,
  MarketingHeader,
  TrialCta,
} from "@/components/marketing/site-chrome";

const testimonials = [
  {
    quote:
      "It feels like having the organised person in the room who has already thought about next week.",
    name: "Preview quote",
    role: "Independent salon owner",
  },
  {
    quote:
      "The captions actually sound like our business. I can approve the week without rewriting everything.",
    name: "Preview quote",
    role: "Neighbourhood cafe owner",
  },
  {
    quote:
      "I stopped saving social media for Sunday night. It is ready before I even think about it.",
    name: "Preview quote",
    role: "Local service founder",
  },
] as const;

const heroPlatforms = [
  { label: "Instagram", icon: SiInstagram },
  { label: "TikTok", icon: SiTiktok },
  { label: "X", icon: SiX },
  { label: "YouTube", icon: SiYoutube },
] as const;

const faqs = [
  {
    question: "Can I use BrandForge for free?",
    answer:
      "Yes. The Free plan includes 10 generation credits every month and does not require a payment card. Upgrade only when you need more content or features.",
  },
  {
    question: "Can I cancel a paid plan?",
    answer:
      "Yes. You can cancel through your billing page at any time. Your paid features continue until the end of the current billing period, then your workspace moves to Free.",
  },
  {
    question: "Does BrandForge publish automatically?",
    answer:
      "Only when you want it to. Start in approval mode, edit anything you like, then turn on autopilot once you are comfortable.",
  },
  {
    question: "Which platforms are supported?",
    answer:
      "Connect Instagram, TikTok, X and YouTube from one workspace. Publishing capabilities vary by platform while each integration completes its production rollout.",
  },
  {
    question: "Will the posts look like my business?",
    answer:
      "BrandForge learns your colours, tone of voice, services, audience and visual preferences. Those details guide every idea, caption and creative.",
  },
] as const;

export default function Home() {
  return (
    <main className="bf-site">
      <MarketingHeader />

      <section className="bf-hero">
        <div className="marketing-shell bf-hero-grid">
          <div className="bf-hero-copy">
            <div className="bf-platform-pill">
              <span>Four channels. One content engine.</span>
              <span
                className="bf-platform-pill-icons"
                aria-label="Instagram, TikTok, X and YouTube"
              >
                {heroPlatforms.map(({ label, icon: Icon }) => (
                  <Icon key={label} aria-label={label} />
                ))}
              </span>
            </div>
            <h1>
              Your full content week.
              <span> Ready before it starts.</span>
            </h1>
            <p>
              BrandForge creates, plans and keeps your calendar full with posts
              that sound and look like your business. You choose what to edit,
              approve or publish.
            </p>
            <div className="bf-hero-actions">
              <TrialCta>Start creating free</TrialCta>
              <Link className="bf-secondary-cta" href="#calendar">
                Explore the calendar
              </Link>
            </div>
            <div className="bf-trial-line">
              <span>
                <Check size={14} aria-hidden="true" /> 10 free credits monthly
              </span>
              <span>No card required</span>
              <span>Upgrade anytime</span>
            </div>
          </div>

          <div id="calendar">
            <CalendarShowcase />
          </div>
        </div>
      </section>

      <section className="bf-autopilot-proof">
        <div className="marketing-shell bf-autopilot-proof-inner">
          <div>
            <p className="marketing-kicker">AUTOPILOT KEEPS IT MOVING</p>
            <strong>The quiet engine behind a full calendar.</strong>
          </div>
          <ol>
            <li>Brand context learned</li>
            <li>Posts prepared</li>
            <li>Calendar filled</li>
            <li>Approve, pause or publish</li>
          </ol>
        </div>
      </section>

      <section className="bf-autopilot-reel" id="autopilot">
        <div className="marketing-shell bf-autopilot-reel-grid">
          <div className="bf-autopilot-reel-copy">
            <p className="marketing-kicker">AUTOPILOT IN ACTION</p>
            <h2>Give BrandForge the goal. It keeps every channel moving.</h2>
            <p>
              BrandForge learns what your business sells, creates timely
              channel-ready content, and publishes it when you are ready.
            </p>
            <ul>
              <li>Launch posts written for X</li>
              <li>Instagram content created and scheduled</li>
              <li>TikTok carousels ready to publish</li>
            </ul>
            <TrialCta>Put content on autopilot</TrialCta>
          </div>
          <div className="bf-autopilot-reel-frame">
            <video
              aria-label="BrandForge Autopilot creating and publishing content across social channels"
              autoPlay
              controls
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
          </div>
        </div>
      </section>

      <section className="bf-influocial">
        <div className="marketing-shell bf-influocial-inner">
          <div className="bf-influocial-mark">I</div>
          <div>
            <strong>Built with Influocial</strong>
            <p>
              “BrandForge is refreshingly easy to use. It turns a task most
              business owners avoid into a clear week they can approve in
              minutes.”
            </p>
            <span>Influocial product team</span>
          </div>
        </div>
      </section>

      <section className="bf-examples" id="examples">
        <div className="marketing-shell">
          <div className="bf-section-heading bf-heading-centre">
            <p className="marketing-kicker">A CLOSER LOOK</p>
            <h2>See the whole workspace in motion.</h2>
            <p>
              From brand context to a finished calendar, BrandForge keeps the
              process simple enough to approve in minutes.
            </p>
          </div>
          <div className="bf-product-tour">
            <video
              aria-label="A tour of the BrandForge application and autopilot features"
              autoPlay
              controls
              loop
              muted
              playsInline
              preload="metadata"
            >
              <source
                src="/videos/brandforge-application-tour.mp4"
                type="video/mp4"
              />
            </video>
          </div>
          <div className="bf-quality-intro bf-heading-centre">
            <p className="marketing-kicker">CONTENT THAT FEELS CONSIDERED</p>
            <h3>Looks like a brand, not a prompt.</h3>
            <p>
              Choose a business, then drag the slider to see the difference a
              clearer visual direction makes.
            </p>
          </div>
          <ComparisonShowcase />
        </div>
      </section>

      <section className="bf-testimonials">
        <div className="marketing-shell">
          <div className="bf-section-heading">
            <p className="marketing-kicker">THE FEELING WE ARE BUILDING FOR</p>
            <h2>Less second-guessing. More “that is ready.”</h2>
          </div>
          <div className="bf-testimonial-grid">
            {testimonials.map((testimonial) => (
              <article key={testimonial.role}>
                <div className="bf-stars" aria-label="Five stars">
                  ★★★★★
                </div>
                <blockquote>“{testimonial.quote}”</blockquote>
                <div>
                  <span>{testimonial.name}</span>
                  <small>{testimonial.role}</small>
                </div>
              </article>
            ))}
          </div>
          <p className="bf-preview-note">
            These are draft examples for layout review. Replace them with
            verified customer words before using them as endorsements.
          </p>
        </div>
      </section>

      <section className="bf-how" id="how-it-works">
        <div className="marketing-shell">
          <div className="bf-section-heading bf-heading-centre">
            <p className="marketing-kicker">ONE SETUP. A COMPLETE WEEK.</p>
            <h2>From business details to posts in three steps.</h2>
          </div>
          <div className="bf-step-grid">
            <article>
              <span>01</span>
              <MessageCircle aria-hidden="true" />
              <h3>Teach us your business</h3>
              <p>
                Add your site, offers, audience, voice and visual preferences.
              </p>
            </article>
            <article>
              <span>02</span>
              <Sparkles aria-hidden="true" />
              <h3>Get a complete week</h3>
              <p>
                Receive seven ideas, branded creatives and captions for
                Instagram, TikTok, X and YouTube.
              </p>
            </article>
            <article>
              <span>03</span>
              <CalendarDays aria-hidden="true" />
              <h3>Approve or use autopilot</h3>
              <p>
                Edit, reschedule or approve. You stay in control of what gets
                published.
              </p>
            </article>
          </div>
        </div>
      </section>

      <section className="bf-value">
        <div className="marketing-shell bf-value-grid">
          <div>
            <p className="marketing-kicker">BUILT FOR BUSY BUSINESSES</p>
            <h2>Get your evenings back without letting your feed go quiet.</h2>
          </div>
          <div className="bf-value-list">
            <div>
              <CheckCircle2 aria-hidden="true" />
              <span>
                <strong>A week ready at once</strong>
                No blank calendar and no last-minute Canva session.
              </span>
            </div>
            <div>
              <ShieldCheck aria-hidden="true" />
              <span>
                <strong>Your brand stays yours</strong>
                Approve, edit or pause any post before it goes live.
              </span>
            </div>
            <div>
              <Camera aria-hidden="true" />
              <span>
                <strong>Made for the channels you use</strong>
                Connect Instagram, TikTok, X and YouTube from one workspace.
              </span>
            </div>
          </div>
        </div>
      </section>

      <section className="bf-trial-card-section">
        <div className="marketing-shell bf-trial-card">
          <div>
            <p className="marketing-kicker">START WITHOUT A CARD</p>
            <h2>Create your first content for free.</h2>
            <p>
              The Free plan includes 10 generation credits every month. Move to
              Starter or Growth only when your business needs more.
            </p>
          </div>
          <div>
            <TrialCta>Start free</TrialCta>
            <Link href="/pricing">See plans and credits</Link>
          </div>
        </div>
      </section>

      <section className="bf-faq" id="faq">
        <div className="marketing-shell bf-faq-grid">
          <div className="bf-section-heading">
            <p className="marketing-kicker">QUESTIONS, ANSWERED</p>
            <h2>Know exactly what happens next.</h2>
          </div>
          <div className="bf-faq-list">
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

      <section className="bf-final">
        <div className="marketing-shell bf-final-card">
          <Sparkles aria-hidden="true" />
          <p className="marketing-kicker">YOUR NEXT WEEK CAN BE READY TODAY</p>
          <h2>Stop wondering what to post.</h2>
          <p>
            Give BrandForge your business once. Get a week you are proud to
            publish.
          </p>
          <TrialCta>Create my free content week</TrialCta>
          <small>10 free credits monthly. No card required.</small>
        </div>
      </section>

      <MarketingFooter />
    </main>
  );
}

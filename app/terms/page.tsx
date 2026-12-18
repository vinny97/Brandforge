import type { Metadata } from "next";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/site-chrome";

export const metadata: Metadata = { title: "Terms and Conditions" };

export default function TermsPage() {
  return (
    <main className="bf-content-page">
      <MarketingHeader />
      <section className="bf-content-hero">
        <div className="marketing-shell">
          <p className="marketing-kicker">LEGAL</p>
          <h1>Terms and Conditions</h1>
          <p>Effective 24 July 2026</p>
        </div>
      </section>
      <section className="bf-content-body">
        <div className="marketing-shell bf-prose">
          <p>
            These terms govern access to BrandForge, including paid
            subscriptions, credit purchases, generated content and connected
            social publishing.
          </p>
          <h2>Accounts</h2>
          <p>
            You must provide accurate account information, keep your login
            details secure and use BrandForge only for businesses and social
            accounts you are authorised to manage.
          </p>
          <h2>Subscriptions and generation credits</h2>
          <p>
            Starter and Growth plans require an active subscription paid through
            Stripe. Monthly credits reset each billing cycle and do not roll
            over. Purchased top-up credits do not expire and are used only after
            plan credits are exhausted.
          </p>
          <h2>Paid subscriptions and cancellation</h2>
          <p>
            Starter and Growth subscriptions begin immediately upon checkout and
            renew automatically on the billing interval you selected at checkout
            — either monthly (Starter £11.99/month, Growth £24.99/month) or
            annually (Starter £115.10/year, Growth £239.90/year) — until
            cancelled. Early customers who subscribe to Starter at the
            £11.99/month (or £115.10/year) founding rate keep that rate locked
            for as long as their subscription remains continuously active; if a
            subscription is cancelled and later restarted, standard published
            pricing applies. You can cancel at any time from your billing
            settings. Cancellation stops future renewals and takes effect at the
            end of the current paid billing period. Purchased top-up credits
            remain available after a subscription ends.
          </p>
          <h2>Credit purchases and usage</h2>
          <p>
            Credit-pack prices and quantities are shown before payment.
            Generation credits are charged only for the stated AI creation
            actions. Failed generations are reversed automatically. Consumed
            credits are not automatically refundable.
          </p>
          <h2>Your content and brand assets</h2>
          <p>
            You retain your rights in content and assets you upload. You give
            BrandForge the limited permission needed to store, process, adapt
            and publish those materials as part of the service.
          </p>
          <h2>Generated content</h2>
          <p>
            You are responsible for reviewing generated copy and creative work
            before publication. Do not publish content that is inaccurate,
            unlawful, misleading or infringes another person&apos;s rights.
          </p>
          <h2>Social platform connections</h2>
          <p>
            Instagram, TikTok and other connected social accounts are also
            subject to each platform&apos;s terms and availability. Platform
            changes, account restrictions or outages may interrupt publishing.
          </p>
          <h2>Acceptable use</h2>
          <p>
            You may not use BrandForge to distribute illegal, abusive or
            deceptive content, interfere with the service, access another
            customer&apos;s data or attempt to bypass usage and security
            controls.
          </p>
          <h2>Availability, governing law and contact</h2>
          <p>
            BrandForge is provided with reasonable care, though uninterrupted
            availability is not guaranteed. These terms are governed by the laws
            of England and Wales, without affecting mandatory consumer rights.
            For billing or legal enquiries, contact{" "}
            <a href="mailto:hello@brand-forge.co.uk">hello@brand-forge.co.uk</a>
            .
          </p>
        </div>
      </section>
      <MarketingFooter />
    </main>
  );
}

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
            These terms govern access to BrandForge, including the free trial,
            paid plans, generated content and connected social publishing.
          </p>
          <h2>Accounts</h2>
          <p>
            You must provide accurate account information, keep your login
            details secure and use BrandForge only for businesses and social
            accounts you are authorised to manage.
          </p>
          <h2>Seven-day free trial</h2>
          <p>
            Eligible new customers receive seven days of access without a
            subscription charge. A valid payment card is required to begin. The
            signup and checkout flow must show the plan, price and renewal date
            before you confirm the trial.
          </p>
          <h2>Automatic renewal and cancellation</h2>
          <p>
            Unless you cancel before the trial ends, your selected paid plan
            starts automatically and the payment method on file is charged. You
            can cancel at any time from your account. Cancellation takes effect
            at the end of the current paid billing period unless the checkout
            terms state otherwise.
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
            Instagram and TikTok access is also subject to each platform&apos;s
            terms and availability. Platform changes, account restrictions or
            outages may interrupt publishing.
          </p>
          <h2>Acceptable use</h2>
          <p>
            You may not use BrandForge to distribute illegal, abusive or
            deceptive content, interfere with the service, access another
            customer&apos;s data or attempt to bypass usage and security
            controls.
          </p>
          <h2>Availability and liability</h2>
          <p>
            BrandForge is provided with reasonable care but uninterrupted
            service is not guaranteed. Any liability limits, governing law and
            consumer rights wording must be confirmed for the business entity
            operating the service.
          </p>
          <h2>Terms status</h2>
          <p>
            These launch terms require review by qualified legal counsel before
            public release. Company identity, contact information, pricing,
            refund rights, governing law and jurisdiction must be completed.
          </p>
        </div>
      </section>
      <MarketingFooter />
    </main>
  );
}

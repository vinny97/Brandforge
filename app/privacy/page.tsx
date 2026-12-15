import type { Metadata } from "next";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/marketing/site-chrome";

export const metadata: Metadata = { title: "Privacy Policy" };

export default function PrivacyPage() {
  return (
    <main className="bf-content-page">
      <MarketingHeader />
      <section className="bf-content-hero">
        <div className="marketing-shell">
          <p className="marketing-kicker">LEGAL</p>
          <h1>Privacy Policy</h1>
          <p>Effective 24 July 2026</p>
        </div>
      </section>
      <section className="bf-content-body">
        <div className="marketing-shell bf-prose">
          <p>
            BrandForge uses account, business and content information to provide
            the service, generate creative work and publish content you approve.
            This policy explains the main categories of information involved.
          </p>
          <h2>Information we collect</h2>
          <p>
            We may collect your name, email address, workspace details, business
            information, brand assets, content briefs, generated content and
            account activity. When you connect Instagram or TikTok, we receive
            the permissions and account details required to provide the
            connection.
          </p>
          <h2>How we use information</h2>
          <ul>
            <li>To create and manage your BrandForge account.</li>
            <li>
              To generate, store, schedule and publish content you request.
            </li>
            <li>
              To maintain security, prevent abuse and troubleshoot problems.
            </li>
            <li>
              To communicate about your account, plan and service updates.
            </li>
            <li>To improve product reliability and the user experience.</li>
          </ul>
          <h2>Payments</h2>
          <p>
            Stripe handles payment card details at checkout. BrandForge stores
            Stripe customer, subscription and transaction references but does
            not store full card numbers or card security codes.
          </p>
          <h2>Connected social accounts</h2>
          <p>
            You can disconnect a social account from BrandForge. Disconnecting
            stops future publishing through that connection but does not remove
            content already published on the social platform.
          </p>
          <h2>Sharing and service providers</h2>
          <p>
            We may use service providers for hosting, authentication, payments,
            analytics, content generation and social publishing. Information is
            shared only as needed to provide those services or meet legal
            obligations.
          </p>
          <h2>Retention and your rights</h2>
          <p>
            Information is retained while your account is active and as needed
            for legal, security and operational purposes. Under UK GDPR and
            applicable data protection laws, you may request access to,
            correction of, export of, or deletion of your personal information
            at any time.
          </p>
          <h2>Contact</h2>
          <p>
            For privacy questions or data requests, email{" "}
            <a href="mailto:hello@brand-forge.co.uk">hello@brand-forge.co.uk</a>
            .
          </p>
        </div>
      </section>
      <MarketingFooter />
    </main>
  );
}

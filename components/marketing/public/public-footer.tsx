import Link from "next/link";
import { BrandMark } from "@/components/brandforge/brand-mark";
import {
  companyLinks,
  featureLinks,
  platformLinks,
  resourceLinks,
} from "@/lib/marketing/content/nav";

export function PublicFooter() {
  return (
    <footer className="pub-footer">
      <div className="pub-shell grid gap-8 py-10 sm:gap-10 sm:py-14 md:grid-cols-[1.2fr_2fr]">
        <div>
          <BrandMark href="/" />
          <p className="mt-3 max-w-xs text-sm leading-6 text-[#74606A] sm:mt-4">
            Create content while you build. BrandForge learns your business and
            keeps social media moving.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-7 sm:grid-cols-4 sm:gap-8">
          <FooterCol title="Features" links={featureLinks.slice(0, 5)} />
          <FooterCol title="Solutions" links={platformLinks} />
          <FooterCol title="Resources" links={resourceLinks} />
          <FooterCol title="Company" links={companyLinks} />
        </div>
      </div>
      <div className="pub-shell flex flex-col gap-3 border-t border-[rgba(106,75,88,0.12)] py-5 text-xs text-[#74606A] sm:flex-row sm:items-center sm:justify-between sm:text-[#9a8790]">
        <span>© {new Date().getFullYear()} BrandForge</span>
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          <Link href="/privacy" className="py-1 hover:text-[#392A34]">
            Privacy
          </Link>
          <Link href="/terms" className="py-1 hover:text-[#392A34]">
            Terms
          </Link>
          <a
            href="mailto:hello@brand-forge.co.uk"
            className="py-1 hover:text-[#392A34]"
          >
            Contact
          </a>
        </div>
      </div>
    </footer>
  );
}

function FooterCol({
  title,
  links,
}: {
  title: string;
  links: readonly { href: string; label: string }[];
}) {
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#9a8790]">
        {title}
      </p>
      <ul className="mt-2.5 space-y-1 sm:mt-3 sm:space-y-1.5">
        {links.map((link) => (
          <li key={title + link.href + link.label}>
            <Link
              href={link.href}
              className="inline-flex min-h-9 items-center text-sm font-medium text-[#392A34] transition hover:text-[#F36A4A] sm:min-h-0 sm:py-0.5"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

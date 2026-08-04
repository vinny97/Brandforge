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
    <footer className="border-t border-[rgba(70,52,40,0.08)] bg-[#f6efe6]">
      <div className="pub-shell grid gap-10 py-14 md:grid-cols-[1.2fr_2fr]">
        <div>
          <BrandMark href="/" />
          <p className="mt-4 max-w-xs text-sm leading-6 text-[#6f625a]">
            Create content while you build. BrandForge learns your business and
            keeps social media moving.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-4">
          <FooterCol title="Features" links={featureLinks.slice(0, 5)} />
          <FooterCol title="Solutions" links={platformLinks} />
          <FooterCol title="Resources" links={resourceLinks} />
          <FooterCol title="Company" links={companyLinks} />
        </div>
      </div>
      <div className="pub-shell flex flex-col gap-2 border-t border-[rgba(70,52,40,0.08)] py-5 text-xs text-[#8a7f76] sm:flex-row sm:items-center sm:justify-between">
        <span>© {new Date().getFullYear()} BrandForge</span>
        <div className="flex gap-4">
          <Link href="/privacy" className="hover:text-[#2a211c]">
            Privacy
          </Link>
          <Link href="/terms" className="hover:text-[#2a211c]">
            Terms
          </Link>
          <Link href="/login" className="hover:text-[#2a211c]">
            Contact
          </Link>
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
      <p className="text-xs font-bold uppercase tracking-[0.12em] text-[#8a7f76]">
        {title}
      </p>
      <ul className="mt-3 space-y-2">
        {links.map((link) => (
          <li key={title + link.href + link.label}>
            <Link
              href={link.href}
              className="text-sm font-medium text-[#4f463f] transition hover:text-[#e85d3b]"
            >
              {link.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

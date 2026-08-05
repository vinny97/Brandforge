import Link from "next/link";
import { StaticImage } from "@/components/marketing/public/static-image";

export function BrandMark({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 font-semibold tracking-[-0.04em] text-[#392A34]"
      aria-label="BrandForge home"
    >
      <StaticImage
        src="/brand/brandforge-app-icon-64.webp"
        alt=""
        width={34}
        height={34}
        priority
        className="size-[34px] shrink-0 rounded-[10px] shadow-[0_7px_18px_rgba(243,106,74,0.22)]"
      />
      <span className="text-[1.18rem] font-bold">BrandForge</span>
    </Link>
  );
}

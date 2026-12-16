import Link from "next/link";
import { StaticImage } from "@/components/marketing/public/static-image";

export function BrandMark({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 font-semibold tracking-[-0.03em] text-[#18181B]"
      aria-label="BrandForge home"
    >
      <StaticImage
        src="/brand/brandforge-app-icon-64.webp"
        alt=""
        width={30}
        height={30}
        priority
        className="size-[30px] shrink-0 rounded-lg ring-1 ring-black/10"
      />
      <span className="text-[1.06rem] font-semibold">BrandForge</span>
    </Link>
  );
}

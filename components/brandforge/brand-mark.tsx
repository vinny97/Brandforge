import Image from "next/image";
import Link from "next/link";

export function BrandMark({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 font-semibold tracking-[-0.04em] text-[#171716]"
      aria-label="BrandForge home"
    >
      <Image
        src="/brand/brandforge-app-icon-1024.png"
        alt=""
        width={34}
        height={34}
        priority
        className="size-[34px] shrink-0 rounded-[10px] shadow-[0_7px_18px_rgba(255,92,53,.22)]"
      />
      <span className="text-[1.18rem] font-bold">BrandForge</span>
    </Link>
  );
}

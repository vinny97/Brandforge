import Link from "next/link";

export function BrandMark({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 font-semibold tracking-[-0.03em] text-[#171716]"
    >
      <span className="grid size-8 place-items-center rounded-[10px] bg-gradient-to-br from-[#d69dff] via-[#9d5bd1] to-[#5d347a] text-sm font-black text-white shadow-[0_5px_12px_rgba(133,70,180,.28)]">
        B
      </span>
      <span className="text-lg">BrandForge</span>
    </Link>
  );
}

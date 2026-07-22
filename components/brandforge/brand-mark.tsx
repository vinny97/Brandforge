import Link from "next/link";

export function BrandMark({ href = "/" }: { href?: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-2.5 font-semibold tracking-[-0.03em] text-[#171716]"
    >
      <span className="grid size-8 place-items-center rounded-[10px] bg-[#ff5c35] text-sm font-black text-white">
        B
      </span>
      <span className="text-lg">BrandForge</span>
    </Link>
  );
}

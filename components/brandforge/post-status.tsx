import {
  postStatusCopy,
  type SocialPostStatus,
} from "@/lib/content/scheduling";

const tones = {
  neutral: "bg-[#eeece6] text-[#625f58]",
  warning: "bg-[#fff2cf] text-[#7a5800]",
  success: "bg-[#dff3e4] text-[#21643b]",
  danger: "bg-[#ffe3dc] text-[#9c321b]",
  accent: "bg-[#e9e3ff] text-[#5e45a6]",
};

export function PostStatus({ status }: { status: SocialPostStatus }) {
  const copy = postStatusCopy[status];
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-bold uppercase tracking-[.08em] ${tones[copy.tone]}`}
    >
      {copy.label}
    </span>
  );
}

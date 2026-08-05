import Image from "next/image";
import {
  SiFacebook,
  SiInstagram,
  SiTiktok,
  SiX,
  SiYoutube,
} from "react-icons/si";
import { FaLinkedin } from "react-icons/fa6";
import { Heart, MessageCircle, Play, Repeat2 } from "lucide-react";

const platformMeta = {
  instagram: { label: "Instagram", Icon: SiInstagram, colour: "#E1306C" },
  tiktok: { label: "TikTok", Icon: SiTiktok, colour: "#392A34" },
  linkedin: { label: "LinkedIn", Icon: FaLinkedin, colour: "#0A66C2" },
  x: { label: "X", Icon: SiX, colour: "#392A34" },
  youtube: { label: "YouTube", Icon: SiYoutube, colour: "#FF0033" },
  facebook: { label: "Facebook", Icon: SiFacebook, colour: "#1877F2" },
} as const;

export type ContentCardData = {
  platform: keyof typeof platformMeta;
  title: string;
  body?: string;
  brand?: string;
  image?: string;
  variant?: "product" | "video" | "article" | "text" | "community";
  meta?: string;
};

export function ContentCard({
  platform,
  title,
  body,
  brand,
  image,
  variant = "product",
  meta,
}: ContentCardData) {
  const metaInfo = platformMeta[platform];
  const Icon = metaInfo.Icon;
  const tintClass =
    platform === "instagram"
      ? "pub-card-instagram"
      : platform === "tiktok"
        ? "pub-card-tiktok"
        : platform === "linkedin"
          ? "pub-card-linkedin"
          : platform === "youtube"
            ? "pub-card-youtube"
            : platform === "facebook"
              ? "pub-card-facebook"
              : "pub-card-x";

  return (
    <article
      className={`pub-card ${tintClass} flex w-[260px] shrink-0 flex-col overflow-hidden sm:w-[280px]`}
    >
      <div className="flex items-center gap-2 px-3.5 pt-3.5">
        <span
          className="grid size-7 place-items-center rounded-full"
          style={{ background: `${metaInfo.colour}14` }}
        >
          <Icon size={13} color={metaInfo.colour} aria-hidden="true" />
        </span>
        <span className="text-xs font-semibold text-[#74606A]">
          {metaInfo.label}
        </span>
      </div>

      {variant === "text" ? (
        <div className="flex flex-1 flex-col px-4 py-5">
          <p className="text-[1.05rem] font-semibold leading-snug tracking-[-0.02em] text-[#392A34]">
            {title}
          </p>
          {body && (
            <p className="mt-3 text-sm leading-6 text-[#74606A]">{body}</p>
          )}
          {meta && (
            <div className="mt-auto flex items-center gap-3 pt-6 text-[11px] font-medium text-[#9a8790]">
              <span className="inline-flex items-center gap-1">
                <MessageCircle size={12} /> {meta.split("·")[0]?.trim()}
              </span>
              <span className="inline-flex items-center gap-1">
                <Repeat2 size={12} /> {meta.split("·")[1]?.trim()}
              </span>
              <span className="inline-flex items-center gap-1">
                <Heart size={12} /> {meta.split("·")[2]?.trim()}
              </span>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="relative mx-3.5 mt-3 aspect-[4/3] overflow-hidden rounded-xl bg-[#f0e7dc]">
            {image ? (
              <Image
                src={image}
                alt=""
                fill
                unoptimized
                loading="lazy"
                className="object-cover"
                sizes="280px"
              />
            ) : null}
            {(variant === "video" || platform === "youtube") && (
              <span className="absolute inset-0 grid place-items-center">
                <span className="grid size-11 place-items-center rounded-full bg-[rgba(255,252,248,0.92)] shadow-lg">
                  <Play size={18} className="ml-0.5 text-[#392A34]" fill="currentColor" />
                </span>
              </span>
            )}
            {meta && variant === "video" && (
              <span className="absolute bottom-2 right-2 rounded-md bg-[rgba(57,42,52,0.72)] px-1.5 py-0.5 text-[10px] font-semibold text-[#FFF8F3]">
                {meta}
              </span>
            )}
          </div>
          <div className="flex flex-1 flex-col px-4 py-3.5">
            <p className="text-[0.98rem] font-semibold leading-snug tracking-[-0.02em] text-[#392A34]">
              {title}
            </p>
            {body && (
              <p className="mt-1.5 text-sm leading-5 text-[#74606A]">{body}</p>
            )}
            {brand && (
              <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#9a8790]">
                {brand}
              </p>
            )}
          </div>
        </>
      )}
    </article>
  );
}

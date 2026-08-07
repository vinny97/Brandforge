"use client";

import Link from "next/link";
import {
  ArrowRight,
  Bookmark,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Play,
  Repeat2,
  Share2,
  ThumbsUp,
} from "lucide-react";
import {
  SiFacebook,
  SiInstagram,
  SiTiktok,
  SiX,
  SiYoutube,
} from "react-icons/si";
import { FaLinkedin } from "react-icons/fa6";
import { FadeInSection } from "./fade-in-section";
import { StaticImage } from "./static-image";
import {
  marketingEvents,
  trackMarketingEvent,
} from "@/lib/marketing/analytics";

const icons = {
  instagram: SiInstagram,
  tiktok: SiTiktok,
  x: SiX,
  linkedin: FaLinkedin,
  youtube: SiYoutube,
  facebook: SiFacebook,
} as const;

const HANDLE = "brandforge";
const DISPLAY_NAME = "BrandForge";
const AVATAR = "/brand/brandforge-app-icon-64.webp";

/** Shared mock viewport so every platform card is the same height. */
const MOCK_MEDIA = "h-[118px] w-full sm:h-[128px]";

function Avatar({ size = 22 }: { size?: number }) {
  return (
    <span
      className="relative shrink-0 overflow-hidden rounded-full bg-white ring-1 ring-black/8"
      style={{ width: size, height: size }}
    >
      <StaticImage
        src={AVATAR}
        alt=""
        width={size}
        height={size}
        // Slight scale so the rounded app-icon fills the circle without empty corners
        className="size-full scale-[1.12] object-cover object-center"
      />
    </span>
  );
}

function PlayOverlay() {
  return (
    <span
      className="absolute left-1/2 top-1/2 z-[2] grid size-9 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-[#201f29] shadow-[0_8px_20px_rgba(0,0,0,.28)] sm:size-10"
      aria-hidden="true"
    >
      <Play size={15} fill="currentColor" className="ml-0.5" />
    </span>
  );
}

function Media({
  image,
  imageAlt,
  className = MOCK_MEDIA,
  play = false,
}: {
  image: string;
  imageAlt: string;
  className?: string;
  play?: boolean;
}) {
  return (
    <div className={`relative overflow-hidden bg-[#f0e7dc] ${className}`}>
      <StaticImage
        src={image}
        alt={imageAlt}
        fill
        className="object-cover transition duration-500 group-hover:scale-[1.03]"
        sizes="(max-width: 768px) 50vw, 280px"
      />
      {play ? (
        <>
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-black/10 to-transparent" />
          <PlayOverlay />
        </>
      ) : null}
    </div>
  );
}

function InstagramMock({
  image,
  imageAlt,
  caption,
}: {
  image: string;
  imageAlt: string;
  caption: string;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-[#ece7ec] bg-white">
      <div className="flex items-center justify-between px-2.5 py-1.5">
        <div className="flex min-w-0 items-center gap-1.5">
          <span className="shrink-0 rounded-full bg-gradient-to-br from-[#f6bd4b] via-[#e94d79] to-[#8157c8] p-[1.5px]">
            <span className="block overflow-hidden rounded-full bg-white p-[1px]">
              <Avatar size={20} />
            </span>
          </span>
          <p className="truncate text-[11px] font-bold text-[#242124]">
            {HANDLE}
          </p>
        </div>
        <MoreHorizontal size={14} className="text-[#4b464b]" aria-hidden />
      </div>
      <Media image={image} imageAlt={imageAlt} />
      <div className="flex items-center gap-2.5 px-2.5 py-1.5 text-[#242124]">
        <Heart size={13} aria-hidden />
        <MessageCircle size={13} aria-hidden />
        <Share2 size={12} aria-hidden />
        <Bookmark size={12} className="ml-auto" aria-hidden />
      </div>
      <p className="line-clamp-1 px-2.5 pb-2 text-[10px] leading-4 text-[#392A34]">
        <span className="font-bold">{HANDLE}</span>{" "}
        <span className="text-[#5c5560]">{caption}</span>
      </p>
    </div>
  );
}

function TikTokMock({
  image,
  imageAlt,
  caption,
}: {
  image: string;
  imageAlt: string;
  caption: string;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-[#1f1f1f] bg-[#111111] text-white">
      <div className={`relative ${MOCK_MEDIA}`}>
        <StaticImage
          src={image}
          alt={imageAlt}
          fill
          className="object-cover transition duration-500 group-hover:scale-[1.03]"
          sizes="(max-width: 768px) 50vw, 280px"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-black/15" />
        <PlayOverlay />
        <div className="absolute bottom-0 left-0 right-0 p-2">
          <div className="mb-1 flex items-center gap-1.5">
            <Avatar size={18} />
            <p className="text-[10px] font-bold">@{HANDLE}</p>
          </div>
          <p className="line-clamp-1 text-[10px] leading-3.5 text-white/90">
            {caption}
          </p>
        </div>
      </div>
    </div>
  );
}

function XMock({
  image,
  imageAlt,
  caption,
}: {
  image: string;
  imageAlt: string;
  caption: string;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-[#e6e6e6] bg-white">
      <div className="flex items-center gap-1.5 px-2.5 pt-2">
        <Avatar size={20} />
        <div className="min-w-0 flex-1 truncate text-[10px]">
          <span className="font-bold text-[#0f1419]">{DISPLAY_NAME}</span>{" "}
          <span className="text-[#536471]">@{HANDLE} · 2h</span>
        </div>
      </div>
      <p className="line-clamp-1 px-2.5 pt-1 text-[11px] leading-4 text-[#0f1419]">
        {caption}
      </p>
      <div className="mx-2.5 mt-1.5 overflow-hidden rounded-lg border border-[#eff3f4]">
        <Media image={image} imageAlt={imageAlt} className="h-[88px] w-full sm:h-[96px]" />
      </div>
      <div className="flex items-center justify-between px-3 py-1.5 text-[#536471]">
        <span className="inline-flex items-center gap-0.5 text-[10px]">
          <MessageCircle size={11} /> 18
        </span>
        <span className="inline-flex items-center gap-0.5 text-[10px]">
          <Repeat2 size={11} /> 64
        </span>
        <span className="inline-flex items-center gap-0.5 text-[10px]">
          <Heart size={11} /> 412
        </span>
        <Share2 size={11} />
      </div>
    </div>
  );
}

function LinkedInMock({
  image,
  imageAlt,
  caption,
}: {
  image: string;
  imageAlt: string;
  caption: string;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-[#e8e8e8] bg-white">
      <div className="flex items-center gap-1.5 px-2.5 pt-2">
        <Avatar size={20} />
        <div className="min-w-0">
          <p className="text-[11px] font-bold leading-none text-[#191919]">
            {DISPLAY_NAME}
          </p>
          <p className="mt-0.5 text-[9px] text-[#666666]">3h · 🌐</p>
        </div>
        <MoreHorizontal size={13} className="ml-auto text-[#666]" aria-hidden />
      </div>
      <p className="line-clamp-1 px-2.5 py-1.5 text-[11px] leading-4 text-[#191919]">
        {caption}
      </p>
      <Media image={image} imageAlt={imageAlt} className="h-[88px] w-full sm:h-[96px]" />
      <div className="flex items-center gap-3 border-t border-[#e8e8e8] px-2.5 py-1.5 text-[10px] font-semibold text-[#666666]">
        <span className="inline-flex items-center gap-0.5">
          <ThumbsUp size={11} /> Like
        </span>
        <span className="inline-flex items-center gap-0.5">
          <MessageCircle size={11} /> Comment
        </span>
        <span className="inline-flex items-center gap-0.5">
          <Repeat2 size={11} /> Repost
        </span>
      </div>
    </div>
  );
}

function YouTubeMock({
  image,
  imageAlt,
  caption,
}: {
  image: string;
  imageAlt: string;
  caption: string;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-[#e8e8e8] bg-white">
      <div className="relative">
        <Media image={image} imageAlt={imageAlt} play />
        <span className="absolute bottom-1.5 right-1.5 rounded bg-black/85 px-1 py-0.5 text-[9px] font-bold text-white">
          0:45
        </span>
      </div>
      <div className="flex gap-1.5 px-2.5 py-2">
        <Avatar size={20} />
        <div className="min-w-0">
          <p className="line-clamp-1 text-[11px] font-bold leading-snug text-[#0f0f0f]">
            {caption}
          </p>
          <p className="mt-0.5 text-[9px] text-[#606060]">
            {DISPLAY_NAME} · 12K views
          </p>
        </div>
      </div>
    </div>
  );
}

function FacebookMock({
  image,
  imageAlt,
  caption,
}: {
  image: string;
  imageAlt: string;
  caption: string;
}) {
  return (
    <div className="overflow-hidden rounded-lg border border-[#e4e6eb] bg-white">
      <div className="flex items-center gap-1.5 px-2.5 pt-2">
        <Avatar size={20} />
        <div className="min-w-0">
          <p className="text-[11px] font-bold leading-none text-[#050505]">
            {DISPLAY_NAME}
          </p>
          <p className="mt-0.5 text-[9px] text-[#65676b]">2h · 🌍</p>
        </div>
        <MoreHorizontal size={13} className="ml-auto text-[#65676b]" aria-hidden />
      </div>
      <p className="line-clamp-1 px-2.5 py-1.5 text-[11px] leading-4 text-[#050505]">
        {caption}
      </p>
      <Media image={image} imageAlt={imageAlt} className="h-[88px] w-full sm:h-[96px]" />
      <div className="flex items-center justify-between border-t border-[#e4e6eb] px-2.5 py-1.5 text-[10px] font-semibold text-[#65676b]">
        <span className="inline-flex items-center gap-0.5">
          <ThumbsUp size={11} /> Like
        </span>
        <span className="inline-flex items-center gap-0.5">
          <MessageCircle size={11} /> Comment
        </span>
        <span className="inline-flex items-center gap-0.5">
          <Share2 size={11} /> Share
        </span>
      </div>
    </div>
  );
}

function PlatformMock({
  id,
  image,
  imageAlt,
  caption,
}: {
  id: keyof typeof icons;
  image: string;
  imageAlt: string;
  caption: string;
}) {
  switch (id) {
    case "instagram":
      return (
        <InstagramMock image={image} imageAlt={imageAlt} caption={caption} />
      );
    case "tiktok":
      return <TikTokMock image={image} imageAlt={imageAlt} caption={caption} />;
    case "x":
      return <XMock image={image} imageAlt={imageAlt} caption={caption} />;
    case "linkedin":
      return (
        <LinkedInMock image={image} imageAlt={imageAlt} caption={caption} />
      );
    case "youtube":
      return (
        <YouTubeMock image={image} imageAlt={imageAlt} caption={caption} />
      );
    case "facebook":
      return (
        <FacebookMock image={image} imageAlt={imageAlt} caption={caption} />
      );
    default:
      return null;
  }
}

export function PlatformPageCard({
  id,
  href,
  name,
  teaser,
  colour,
  image,
  imageAlt,
  caption,
}: {
  id: keyof typeof icons;
  href: string;
  name: string;
  teaser: string;
  colour: string;
  image: string;
  imageAlt: string;
  caption: string;
}) {
  const Icon = icons[id];

  return (
    <FadeInSection>
      <Link
        href={href}
        className="pub-card group flex h-full flex-col overflow-hidden !p-0"
        onClick={() =>
          trackMarketingEvent(marketingEvents.platformCardClick, {
            platform: id,
          })
        }
      >
        <div className="flex items-center gap-2 px-3.5 pt-3.5">
          <span
            className="grid size-7 place-items-center rounded-full"
            style={{ background: `${colour}14` }}
          >
            <Icon size={12} color={colour} aria-hidden="true" />
          </span>
          <span className="text-[13px] font-bold text-[#392A34]">{name}</span>
        </div>
        <p className="mt-1.5 line-clamp-2 px-3.5 text-xs leading-5 text-[#74606A]">
          {teaser}
        </p>

        <div className="mx-3.5 mt-3">
          <PlatformMock
            id={id}
            image={image}
            imageAlt={imageAlt}
            caption={caption}
          />
        </div>

        <div className="mt-auto flex items-center gap-1 px-3.5 py-3 text-xs font-semibold text-[#F36A4A]">
          View page
          <ArrowRight
            size={13}
            className="transition group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </div>
      </Link>
    </FadeInSection>
  );
}

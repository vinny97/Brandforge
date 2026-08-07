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

function Avatar({ size = 28 }: { size?: number }) {
  return (
    <span
      className="relative shrink-0 overflow-hidden rounded-full bg-[#f0e7dc] ring-1 ring-black/5"
      style={{ width: size, height: size }}
    >
      <StaticImage
        src={AVATAR}
        alt=""
        width={size}
        height={size}
        className="size-full object-cover"
      />
    </span>
  );
}

function PlayOverlay({ large = false }: { large?: boolean }) {
  return (
    <span
      className={`absolute left-1/2 top-1/2 z-[2] grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-white/95 text-[#201f29] shadow-[0_10px_28px_rgba(0,0,0,.28)] ${
        large ? "size-14" : "size-12"
      }`}
      aria-hidden="true"
    >
      <Play
        size={large ? 22 : 18}
        fill="currentColor"
        className="ml-0.5"
      />
    </span>
  );
}

function Media({
  image,
  imageAlt,
  className = "aspect-[4/3]",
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
        sizes="(max-width: 768px) 100vw, 33vw"
      />
      {play ? (
        <>
          <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-black/10 to-transparent" />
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
    <div className="overflow-hidden rounded-xl border border-[#ece7ec] bg-white">
      <div className="flex items-center justify-between px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <span className="rounded-full bg-gradient-to-br from-[#f6bd4b] via-[#e94d79] to-[#8157c8] p-[1.5px]">
            <span className="block rounded-full bg-white p-[1.5px]">
              <Avatar size={26} />
            </span>
          </span>
          <div className="min-w-0">
            <p className="truncate text-[12px] font-bold text-[#242124]">
              {HANDLE}
            </p>
            <p className="text-[10px] text-[#8a8389]">Sponsored</p>
          </div>
        </div>
        <MoreHorizontal size={16} className="text-[#4b464b]" aria-hidden />
      </div>
      <Media image={image} imageAlt={imageAlt} className="aspect-square" />
      <div className="flex items-center gap-3 px-3 py-2 text-[#242124]">
        <Heart size={17} aria-hidden />
        <MessageCircle size={17} aria-hidden />
        <Share2 size={16} aria-hidden />
        <Bookmark size={16} className="ml-auto" aria-hidden />
      </div>
      <p className="px-3 pb-3 text-[12px] leading-5 text-[#392A34]">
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
    <div className="overflow-hidden rounded-xl border border-[#1f1f1f] bg-[#111111] text-white">
      <div className="relative aspect-[9/12] max-h-[240px]">
        <StaticImage
          src={image}
          alt={imageAlt}
          fill
          className="object-cover transition duration-500 group-hover:scale-[1.03]"
          sizes="(max-width: 768px) 100vw, 33vw"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-black/20" />
        <PlayOverlay large />
        <div className="absolute bottom-0 left-0 right-0 p-3">
          <div className="mb-2 flex items-center gap-2">
            <Avatar size={24} />
            <p className="text-[12px] font-bold">@{HANDLE}</p>
          </div>
          <p className="line-clamp-2 text-[12px] leading-4 text-white/90">
            {caption}
          </p>
          <p className="mt-1.5 text-[10px] font-medium text-white/55">
            original sound · BrandForge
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
    <div className="overflow-hidden rounded-xl border border-[#e6e6e6] bg-white">
      <div className="flex items-start gap-2.5 px-3 pt-3">
        <Avatar size={32} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1 text-[12px]">
            <span className="font-bold text-[#0f1419]">{DISPLAY_NAME}</span>
            <span className="text-[#536471]">@{HANDLE}</span>
            <span className="text-[#536471]">· 2h</span>
          </div>
          <p className="mt-1 text-[13px] leading-5 text-[#0f1419]">{caption}</p>
        </div>
      </div>
      <div className="mx-3 mt-2 overflow-hidden rounded-2xl border border-[#eff3f4]">
        <Media image={image} imageAlt={imageAlt} className="aspect-[16/10]" />
      </div>
      <div className="flex items-center justify-between px-5 py-2.5 text-[#536471]">
        <span className="inline-flex items-center gap-1 text-[11px]">
          <MessageCircle size={14} /> 18
        </span>
        <span className="inline-flex items-center gap-1 text-[11px]">
          <Repeat2 size={14} /> 64
        </span>
        <span className="inline-flex items-center gap-1 text-[11px]">
          <Heart size={14} /> 412
        </span>
        <span className="inline-flex items-center gap-1 text-[11px]">
          <Share2 size={13} />
        </span>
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
    <div className="overflow-hidden rounded-xl border border-[#e8e8e8] bg-white">
      <div className="flex items-center gap-2.5 px-3 pt-3">
        <Avatar size={34} />
        <div className="min-w-0">
          <p className="text-[13px] font-bold text-[#191919]">{DISPLAY_NAME}</p>
          <p className="text-[11px] text-[#666666]">
            Social content for real businesses · 3h
          </p>
        </div>
        <MoreHorizontal size={16} className="ml-auto text-[#666]" aria-hidden />
      </div>
      <p className="px-3 py-2 text-[13px] leading-5 text-[#191919]">{caption}</p>
      <Media image={image} imageAlt={imageAlt} className="aspect-[16/10]" />
      <div className="flex items-center gap-4 border-t border-[#e8e8e8] px-3 py-2 text-[11px] font-semibold text-[#666666]">
        <span className="inline-flex items-center gap-1">
          <ThumbsUp size={13} /> Like
        </span>
        <span className="inline-flex items-center gap-1">
          <MessageCircle size={13} /> Comment
        </span>
        <span className="inline-flex items-center gap-1">
          <Repeat2 size={13} /> Repost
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
    <div className="overflow-hidden rounded-xl border border-[#e8e8e8] bg-white">
      <div className="relative">
        <Media
          image={image}
          imageAlt={imageAlt}
          className="aspect-video"
          play
        />
        <span className="absolute bottom-2 right-2 rounded bg-black/85 px-1.5 py-0.5 text-[10px] font-bold text-white">
          0:45
        </span>
      </div>
      <div className="flex gap-2.5 px-3 py-3">
        <Avatar size={32} />
        <div className="min-w-0">
          <p className="line-clamp-2 text-[13px] font-bold leading-snug text-[#0f0f0f]">
            {caption}
          </p>
          <p className="mt-1 text-[11px] text-[#606060]">
            {DISPLAY_NAME} · 12K views · 2 days ago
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
    <div className="overflow-hidden rounded-xl border border-[#e4e6eb] bg-white">
      <div className="flex items-center gap-2.5 px-3 pt-3">
        <Avatar size={34} />
        <div className="min-w-0">
          <p className="text-[13px] font-bold text-[#050505]">{DISPLAY_NAME}</p>
          <p className="text-[11px] text-[#65676b]">2h · 🌍</p>
        </div>
        <MoreHorizontal size={16} className="ml-auto text-[#65676b]" aria-hidden />
      </div>
      <p className="px-3 py-2 text-[13px] leading-5 text-[#050505]">{caption}</p>
      <Media image={image} imageAlt={imageAlt} className="aspect-[4/3]" />
      <div className="flex items-center justify-between border-t border-[#e4e6eb] px-3 py-2 text-[11px] font-semibold text-[#65676b]">
        <span className="inline-flex items-center gap-1">
          <ThumbsUp size={13} /> Like
        </span>
        <span className="inline-flex items-center gap-1">
          <MessageCircle size={13} /> Comment
        </span>
        <span className="inline-flex items-center gap-1">
          <Share2 size={13} /> Share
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
        className="pub-card group flex h-full flex-col overflow-hidden"
        onClick={() =>
          trackMarketingEvent(marketingEvents.platformCardClick, {
            platform: id,
          })
        }
      >
        <div className="flex items-center gap-2.5 px-4 pt-4">
          <span
            className="grid size-8 place-items-center rounded-full"
            style={{ background: `${colour}14` }}
          >
            <Icon size={14} color={colour} aria-hidden="true" />
          </span>
          <span className="text-sm font-bold text-[#392A34]">{name}</span>
        </div>
        <p className="mt-2 px-4 text-sm leading-6 text-[#74606A]">{teaser}</p>

        <div className="mx-4 mt-4 flex-1">
          <PlatformMock
            id={id}
            image={image}
            imageAlt={imageAlt}
            caption={caption}
          />
        </div>

        <div className="flex items-center gap-1.5 px-4 py-4 text-sm font-semibold text-[#F36A4A]">
          View page
          <ArrowRight
            size={15}
            className="transition group-hover:translate-x-0.5"
            aria-hidden="true"
          />
        </div>
      </Link>
    </FadeInSection>
  );
}

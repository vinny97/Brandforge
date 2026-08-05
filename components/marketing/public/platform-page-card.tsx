"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  SiFacebook,
  SiInstagram,
  SiTiktok,
  SiX,
  SiYoutube,
} from "react-icons/si";
import { FaLinkedin } from "react-icons/fa6";
import { FadeInSection } from "./fade-in-section";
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

export function PlatformPageCard({
  id,
  href,
  name,
  teaser,
  colour,
  image,
  imageAlt,
}: {
  id: keyof typeof icons;
  href: string;
  name: string;
  teaser: string;
  colour: string;
  image: string;
  imageAlt: string;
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
        <p className="mt-3 flex-1 px-4 text-sm leading-6 text-[#74606A]">
          {teaser}
        </p>
        <div className="relative mx-4 mt-4 aspect-[4/3] overflow-hidden rounded-xl bg-[#f0e7dc]">
          <Image
            src={image}
            alt={imageAlt}
            fill
            unoptimized
            loading="lazy"
            className="object-cover transition duration-500 group-hover:scale-[1.03]"
            sizes="(max-width: 768px) 100vw, 33vw"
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

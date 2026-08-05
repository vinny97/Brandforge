"use client";

import { useState } from "react";
import { CheckCircle2, Clock3, ShieldCheck } from "lucide-react";
import type { IconType } from "react-icons";
import { SiInstagram, SiTiktok, SiX, SiYoutube } from "react-icons/si";

export type CalendarPost = {
  day: string;
  date: string;
  image: string;
  platform: string;
  Icon: IconType;
  time: string;
  status: string;
  caption: string;
};

const week = [
  {
    day: "Mon",
    date: "12",
    image: "/comparisons/salon.webp",
    platform: "Instagram",
    Icon: SiInstagram,
    time: "9:30 AM",
    status: "Ready to approve",
    caption:
      "Soft shape, natural movement and a finish that still feels like you.",
  },
  {
    day: "Tue",
    date: "13",
    image: "/comparisons/cafe.webp",
    platform: "TikTok",
    Icon: SiTiktok,
    time: "12:15 PM",
    status: "Scheduled",
    caption: "How we source beans this season, in five short slides.",
  },
  {
    day: "Wed",
    date: "14",
    image: "/comparisons/restaurant.webp",
    platform: "X",
    Icon: SiX,
    time: "5:45 PM",
    status: "Ready to approve",
    caption:
      "Day-boat hake special is on from 5pm. Two counters still open for walk-ins.",
  },
  {
    day: "Thu",
    date: "15",
    image: "/comparisons/pub.webp",
    platform: "YouTube",
    Icon: SiYoutube,
    time: "6:00 PM",
    status: "Scheduled",
    caption: "Shorts plan: Friday tasting menu, shot list and title options.",
  },
  {
    day: "Fri",
    date: "16",
    image: "/comparisons/local-service.webp",
    platform: "Instagram",
    Icon: SiInstagram,
    time: "8:45 AM",
    status: "Ready to approve",
    caption:
      "Clean work, clear communication and your home left as we found it.",
  },
  {
    day: "Sat",
    date: "17",
    image: "/comparisons/saas.webp",
    platform: "TikTok",
    Icon: SiTiktok,
    time: "10:30 AM",
    status: "Scheduled",
    caption:
      "What changed after we shipped team permissions, told in five frames.",
  },
  {
    day: "Sun",
    date: "18",
    image: "/comparisons/salon.webp",
    platform: "YouTube",
    Icon: SiYoutube,
    time: "6:30 PM",
    status: "Next up",
    caption:
      "This week’s appointments, restocks and two services worth booking early.",
  },
] as const satisfies readonly CalendarPost[];

export function CalendarShowcase({
  posts = week,
  initialIndex = 1,
  calendarLabel = "CONTENT CALENDAR",
  rangeLabel = "12–18 August",
  readyLabel = "Week ready",
}: {
  posts?: readonly CalendarPost[];
  initialIndex?: number;
  calendarLabel?: string;
  rangeLabel?: string;
  readyLabel?: string;
}) {
  const [selectedIndex, setSelectedIndex] = useState(initialIndex);
  const selected = posts[selectedIndex] ?? posts[0];
  const PlatformIcon = selected.Icon;

  return (
    <section
      className="bf-calendar-showcase"
      aria-label="Example BrandForge content calendar"
    >
      <div className="bf-calendar-showcase-top">
        <div>
          <span>{calendarLabel}</span>
          <strong>{rangeLabel}</strong>
        </div>
        <span className="bf-calendar-ready">
          <i aria-hidden="true" /> {readyLabel}
        </span>
      </div>

      <div
        className="bf-calendar-days"
        role="tablist"
        aria-label="Posts for the week"
      >
        {posts.map((post, index) => {
          const Icon = post.Icon;
          const selectedPost = index === selectedIndex;
          return (
            <button
              key={`${post.day}-${post.platform}`}
              type="button"
              role="tab"
              aria-selected={selectedPost}
              aria-controls="selected-post"
              className={selectedPost ? "is-selected" : undefined}
              onClick={() => setSelectedIndex(index)}
            >
              <span className="bf-calendar-date">
                {post.day} <b>{post.date}</b>
              </span>
              <span className="bf-calendar-thumbnail">
                <img
                  src={post.image}
                  alt=""
                  loading={selectedPost ? "eager" : "lazy"}
                  decoding="async"
                  width={120}
                  height={120}
                />
                <i aria-hidden="true">
                  <Icon />
                </i>
              </span>
              <small>{post.status}</small>
            </button>
          );
        })}
      </div>

      <div id="selected-post" className="bf-calendar-inspector" role="tabpanel">
        <div className="bf-calendar-inspector-image">
          <img
            src={selected.image}
            alt=""
            loading="eager"
            decoding="async"
            width={480}
            height={480}
          />
        </div>
        <div className="bf-calendar-inspector-copy">
          <div className="bf-calendar-inspector-meta">
            <span>
              <PlatformIcon aria-hidden="true" /> {selected.platform}
            </span>
            <span>
              <Clock3 aria-hidden="true" /> {selected.day} {selected.date},{" "}
              {selected.time}
            </span>
          </div>
          <p>{selected.caption}</p>
          <div className="bf-calendar-inspector-status">
            <span>
              <CheckCircle2 aria-hidden="true" /> {selected.status}
            </span>
            <span>
              <ShieldCheck aria-hidden="true" /> You&apos;re in control
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}

"use client";

import { useEffect, useState, type CSSProperties } from "react";
import {
  Bookmark,
  ChevronDown,
  Heart,
  MessageCircle,
  MousePointerClick,
  Send,
} from "lucide-react";

const examples = [
  {
    id: "salon",
    label: "Salon",
    handle: "studio.muse",
    location: "Manchester",
    caption:
      "Soft shape, natural movement and a finish that still feels like you.",
    before: { likes: "34", saves: "2", clicks: "4" },
    after: { likes: "286", saves: "47", clicks: "38" },
  },
  {
    id: "cafe",
    label: "Cafe",
    handle: "fieldnote.coffee",
    location: "Bristol",
    caption: "A quiet table, a good cup and ten minutes that belong to you.",
    before: { likes: "41", saves: "3", clicks: "5" },
    after: { likes: "319", saves: "62", clicks: "44" },
  },
  {
    id: "restaurant",
    label: "Restaurant",
    handle: "fallow.and.fennel",
    location: "London",
    caption:
      "Day boat hake, summer herbs and the kind of sauce worth mopping up.",
    before: { likes: "57", saves: "5", clicks: "8" },
    after: { likes: "412", saves: "89", clicks: "61" },
  },
  {
    id: "pub",
    label: "Pub",
    handle: "the.fox.and.fir",
    location: "York",
    caption: "The first pint of Friday always tastes a little better.",
    before: { likes: "29", saves: "1", clicks: "3" },
    after: { likes: "238", saves: "31", clicks: "29" },
  },
  {
    id: "local-service",
    label: "Local service",
    handle: "northline.electrical",
    location: "Leeds",
    caption:
      "Clean work, clear communication and your home left exactly as we found it.",
    before: { likes: "18", saves: "1", clicks: "6" },
    after: { likes: "146", saves: "22", clicks: "51" },
  },
  {
    id: "saas",
    label: "SaaS",
    handle: "metriclane",
    location: "Remote",
    caption:
      "One view of the numbers your team actually needs to make the next decision.",
    before: { likes: "22", saves: "2", clicks: "7" },
    after: { likes: "194", saves: "54", clicks: "73" },
  },
] as const;

const comparisonImageSrc = (id: (typeof examples)[number]["id"]) =>
  `/comparisons/${id}.webp`;

export function ComparisonShowcase() {
  const [activeId, setActiveId] =
    useState<(typeof examples)[number]["id"]>("salon");
  const [position, setPosition] = useState(58);
  const active = examples.find((example) => example.id === activeId)!;
  const image = comparisonImageSrc(active.id);

  // Warm the default slide immediately, then idle-prefetch the rest so tab
  // switches do not wait on free-tier origin latency.
  useEffect(() => {
    const preload = (src: string) => {
      const img = new window.Image();
      img.decoding = "async";
      img.src = src;
    };
    preload(comparisonImageSrc("salon"));
    const warmRest = () => {
      for (const example of examples) {
        if (example.id !== "salon") preload(comparisonImageSrc(example.id));
      }
    };
    const win = window as Window & {
      requestIdleCallback?: (
        callback: IdleRequestCallback,
        options?: IdleRequestOptions,
      ) => number;
      cancelIdleCallback?: (handle: number) => void;
    };
    if (typeof win.requestIdleCallback === "function") {
      const idleId = win.requestIdleCallback(warmRest, { timeout: 2500 });
      return () => win.cancelIdleCallback?.(idleId);
    }
    const timer = globalThis.setTimeout(warmRest, 400);
    return () => globalThis.clearTimeout(timer);
  }, []);

  return (
    <div className="bf-comparison-wrap">
      <div className="bf-proof-grid">
        <div className="bf-instagram-card">
          <div className="bf-ig-header">
            <span className="bf-ig-avatar">{active.handle.charAt(0)}</span>
            <div>
              <strong>{active.handle}</strong>
              <small>{active.location}</small>
            </div>
            <span aria-hidden="true">•••</span>
          </div>

          <div
            className="bf-slider"
            style={{ "--slider-position": `${position}%` } as CSSProperties}
          >
            <div
              className="bf-slider-image bf-before-image"
              style={{ backgroundImage: `url(${image})` }}
              aria-label={`Generic before post for a ${active.label.toLowerCase()}`}
            />
            <div className="bf-after-clip">
              <div
                className="bf-slider-image bf-after-image"
                style={{ backgroundImage: `url(${image})` }}
                aria-label={`BrandForge after post for a ${active.label.toLowerCase()}`}
              />
            </div>
            <span className="bf-image-label bf-label-before">Before</span>
            <span className="bf-image-label bf-label-after">BrandForge</span>
            <span className="bf-slider-line" aria-hidden="true">
              <span>‹ ›</span>
            </span>
            <input
              aria-label="Compare before and after social posts"
              type="range"
              min="12"
              max="88"
              value={position}
              onChange={(event) => setPosition(Number(event.target.value))}
            />
          </div>

          <div className="bf-ig-actions" aria-hidden="true">
            <div>
              <Heart />
              <MessageCircle />
              <Send />
            </div>
            <Bookmark />
          </div>
          <div className="bf-ig-caption">
            <strong>{active.handle}</strong> {active.caption}
          </div>
        </div>

        <div className="bf-proof-panel">
          <p className="bf-proof-eyebrow">PERFORMANCE ANALYTICS</p>
          <h3>See the difference clearer content can make.</h3>

          <div
            className="bf-example-tabs"
            role="tablist"
            aria-label="Business type"
          >
            {examples.map((example) => (
              <button
                key={example.id}
                type="button"
                role="tab"
                aria-selected={active.id === example.id}
                onClick={() => {
                  setActiveId(example.id);
                  setPosition(58);
                }}
              >
                {example.label}
              </button>
            ))}
          </div>

          <div className="bf-metric-compare">
            <div>
              <span>Typical current post</span>
              <Metric icon={Heart} label="Likes" value={active.before.likes} />
              <Metric
                icon={Bookmark}
                label="Saves"
                value={active.before.saves}
              />
              <Metric
                icon={MousePointerClick}
                label="Clicks"
                value={active.before.clicks}
              />
            </div>
            <div className="bf-metric-after">
              <span>BrandForge example</span>
              <Metric icon={Heart} label="Likes" value={active.after.likes} />
              <Metric
                icon={Bookmark}
                label="Saves"
                value={active.after.saves}
              />
              <Metric
                icon={MousePointerClick}
                label="Clicks"
                value={active.after.clicks}
              />
            </div>
          </div>
          <small className="bf-metric-note">
            Illustrative performance to show the reporting experience. Results
            vary by audience, offer and account history.
          </small>
          <a className="bf-inline-link" href="#how-it-works">
            See how BrandForge gets there <ChevronDown size={16} />
          </a>
        </div>
      </div>
    </div>
  );
}

function Metric({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Heart;
  label: string;
  value: string;
}) {
  return (
    <div className="bf-metric">
      <Icon aria-hidden="true" size={17} />
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}

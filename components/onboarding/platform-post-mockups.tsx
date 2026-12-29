"use client";

import { useEffect, useRef, useState } from "react";
import {
  BarChart2,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Globe,
  Heart,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Repeat2,
  Send,
  Share2,
  ThumbsUp,
} from "lucide-react";

export type PlatformMockupProps = {
  brandName?: string | null;
  imageUrl?: string | null;
  caption?: string | null;
  headline?: string | null;
  format?: string | null;
  state?: "ready" | "loading" | "failed";
  loadingLabel?: string;
};

function toHandle(brandName?: string | null): string {
  const slug = (brandName?.trim() || "yourbrand")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "")
    .slice(0, 22);
  return `@${slug || "yourbrand"}`;
}

function isVideoMedia(imageUrl?: string | null, format?: string | null) {
  const isImg = Boolean(
    imageUrl && /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(imageUrl),
  );
  const isVid = Boolean(
    imageUrl && /\.(mp4|webm|mov|m4v)(\?|$)/i.test(imageUrl),
  );
  return (
    isVid || ((format ?? "").toUpperCase().includes("REEL") && !isImg)
  );
}

function LoadingOverlay({
  label,
  brandName,
  dark = false,
}: {
  label?: string;
  brandName: string;
  dark?: boolean;
}) {
  return (
    <div
      className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center"
      role="status"
      aria-live="polite"
    >
      <div
        className="absolute inset-0 opacity-85"
        style={{
          background: dark
            ? "linear-gradient(110deg, #16161a 8%, #26262e 18%, #16161a 33%)"
            : "linear-gradient(110deg, #e8e0da 8%, #f5f0eb 18%, #e8e0da 33%)",
          backgroundSize: "200% 100%",
          animation: "onboarding-shimmer 1.6s linear infinite",
        }}
      />
      <div
        className={`relative z-[1] rounded-2xl px-4 py-3 shadow-sm backdrop-blur-sm ${
          dark ? "bg-black/65 text-white" : "bg-white/85 text-[#2a2430]"
        }`}
      >
        <Loader2
          size={18}
          className={`mx-auto animate-spin ${dark ? "text-white" : "text-[#9161b0]"}`}
        />
        <p className="mt-2 text-sm font-semibold tracking-[-.02em]">
          {label ?? "Creating your post…"}
        </p>
        <p
          className={`mt-1 text-[11px] ${
            dark ? "text-white/65" : "text-[#8a8391]"
          }`}
        >
          Built for {brandName}
        </p>
      </div>
    </div>
  );
}

/**
 * Native 9:16 TikTok vertical video preview frame with right-side engagement rail,
 * handle, caption, and audio marquee.
 */
export function TikTokVideoMockup({
  brandName,
  imageUrl,
  caption,
  headline,
  format,
  state = "ready",
  loadingLabel,
}: PlatformMockupProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const name = brandName?.trim() || "Your brand";
  const handle = toHandle(name);
  const initial = name.charAt(0).toLocaleUpperCase() || "B";
  const isVideo = isVideoMedia(imageUrl, format);
  const videoSrc =
    imageUrl && isVideo && !imageUrl.includes("#t=")
      ? `${imageUrl}#t=0.1`
      : imageUrl;
  const body =
    caption?.trim() ||
    headline?.trim() ||
    "Short-form vertical video built for TikTok discovery.";

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !isVideo || state !== "ready" || !videoSrc) return;
    el.muted = true;
    el.defaultMuted = true;
    void el.play().catch(() => {});
  }, [isVideo, state, videoSrc]);

  return (
    <div className="mx-auto flex w-full max-w-[360px] flex-col overflow-hidden rounded-[24px] border border-[#232329] bg-[#0c0c0f] shadow-[0_18px_42px_rgba(15,15,20,.26)] sm:max-w-[320px]">
      <div className="relative aspect-[9/16] w-full overflow-hidden bg-[#121216]">
        {/* Top TikTok header */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-center justify-center gap-4 bg-gradient-to-b from-black/65 to-transparent px-4 pb-6 pt-3 text-[11px] font-semibold">
          <span className="text-white/55">Following</span>
          <span className="border-b-2 border-white pb-0.5 text-white">
            For You
          </span>
        </div>

        {/* Media */}
        {imageUrl && state === "ready" ? (
          isVideo ? (
            <video
              ref={videoRef}
              src={videoSrc ?? undefined}
              controls
              autoPlay
              playsInline
              loop
              muted
              preload="auto"
              aria-label={
                headline ? `${headline} TikTok preview` : "TikTok video preview"
              }
              className="size-full object-cover animate-[onboarding-fade-in_360ms_ease-out] motion-reduce:animate-none"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt={headline ? `${headline} on TikTok` : "TikTok post preview"}
              className="size-full object-cover animate-[onboarding-fade-in_360ms_ease-out] motion-reduce:animate-none"
            />
          )
        ) : null}

        {state === "loading" ? (
          <LoadingOverlay
            label={loadingLabel ?? "Rendering your TikTok video…"}
            brandName={name}
            dark
          />
        ) : null}

        {state === "failed" ? (
          <div className="absolute inset-0 grid place-items-center bg-black/65 p-6 text-center text-white">
            <p className="text-sm font-semibold">Needs another attempt</p>
          </div>
        ) : null}

        {/* Right-side TikTok action rail */}
        <div className="pointer-events-none absolute bottom-16 right-2.5 z-10 flex flex-col items-center gap-3.5 text-white drop-shadow-[0_2px_6px_rgba(0,0,0,0.65)]">
          <div className="relative">
            <span className="grid size-9 place-items-center rounded-full border-2 border-white bg-[#1f1f24] text-xs font-black text-white">
              {initial}
            </span>
            <span className="absolute -bottom-1.5 left-1/2 grid size-4 -translate-x-1/2 place-items-center rounded-full bg-[#fe2c55] text-[10px] font-bold leading-none text-white">
              +
            </span>
          </div>
          <div className="flex flex-col items-center gap-0.5">
            <Heart size={20} className="fill-white/90 text-white" />
            <span className="text-[10px] font-semibold">2.4K</span>
          </div>
          <div className="flex flex-col items-center gap-0.5">
            <MessageCircle size={20} className="fill-white/90 text-white" />
            <span className="text-[10px] font-semibold">84</span>
          </div>
          <div className="flex flex-col items-center gap-0.5">
            <Bookmark size={20} className="fill-white/90 text-white" />
            <span className="text-[10px] font-semibold">312</span>
          </div>
          <div className="flex flex-col items-center gap-0.5">
            <Share2 size={19} className="text-white" />
            <span className="text-[10px] font-semibold">Share</span>
          </div>
        </div>

        {/* Bottom caption + sound overlay (kept above native video controls) */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-3.5 pb-12 pt-10 pr-14 text-white">
          <p className="text-xs font-bold tracking-tight">{handle}</p>
          <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-white/90">
            {body}
          </p>
          <div className="mt-2 flex items-center gap-1.5 text-[10px] text-white/80">
            <Music2 size={11} className="shrink-0" />
            <span className="truncate">Original sound — {name}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * Native LinkedIn feed & interactive Carousel preview frame.
 */
export function LinkedInPostMockup({
  brandName,
  imageUrl,
  caption,
  headline,
  format,
  state = "ready",
  loadingLabel,
}: PlatformMockupProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const name = brandName?.trim() || "Your brand";
  const initial = name.charAt(0).toLocaleUpperCase() || "B";
  const isCarousel = (format ?? "").toUpperCase().includes("CAROUSEL");
  const isVideo = isVideoMedia(imageUrl, format);
  const videoSrc =
    imageUrl && isVideo && !imageUrl.includes("#t=")
      ? `${imageUrl}#t=0.1`
      : imageUrl;
  const body =
    caption?.trim() ||
    headline?.trim() ||
    "Built to turn B2B readers into inbound conversations.";

  // Interactive slide preview for LinkedIn Carousel cards
  const carouselSlides = [
    { label: "Slide 1 — Hook", summary: headline?.trim() || name },
    {
      label: "Slide 2 — Key Insight",
      summary: "Why teams switch and what changes in week one",
    },
    {
      label: "Slide 3 — Proof & Action",
      summary: `See how ${name} delivers measurable results`,
    },
  ];
  const [slideIdx, setSlideIdx] = useState(0);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !isVideo || state !== "ready" || !videoSrc) return;
    el.muted = true;
    el.defaultMuted = true;
    void el.play().catch(() => {});
  }, [isVideo, state, videoSrc]);

  return (
    <div className="mx-auto flex w-full max-w-[360px] flex-col overflow-hidden rounded-[20px] border border-[#d9dde2] bg-white shadow-[0_14px_36px_rgba(15,23,42,.09)] sm:max-w-[350px]">
      {/* LinkedIn Header */}
      <div className="flex items-start justify-between px-3.5 pb-2 pt-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-md bg-[#0a66c2] text-xs font-black text-white">
            {initial}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-[#191919]">{name}</p>
            <p className="flex items-center gap-1 text-[10px] text-[#666666]">
              <span>LinkedIn · {isCarousel ? "Carousel" : isVideo ? "Video" : "Post"}</span>
              <span>·</span>
              <Globe size={10} />
            </p>
          </div>
        </div>
        <MoreHorizontal size={16} className="shrink-0 text-[#666666]" />
      </div>

      {/* LinkedIn Post Copy */}
      <p className="line-clamp-3 px-3.5 pb-2.5 text-[11.5px] leading-relaxed text-[#191919]">
        {body}
      </p>

      {/* Media / Carousel Frame */}
      <div
        className={`relative overflow-hidden bg-[#f3f2ef] ${
          isVideo ? "aspect-[9/16] max-h-[380px]" : "aspect-[4/5]"
        }`}
      >
        {imageUrl && state === "ready" ? (
          isVideo ? (
            <video
              ref={videoRef}
              src={videoSrc ?? undefined}
              controls
              autoPlay
              playsInline
              loop
              muted
              preload="auto"
              aria-label={
                headline
                  ? `${headline} LinkedIn video preview`
                  : "LinkedIn video preview"
              }
              className="size-full object-cover animate-[onboarding-fade-in_360ms_ease-out] motion-reduce:animate-none"
            />
          ) : slideIdx === 0 || !isCarousel ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt={
                headline
                  ? `${headline} on LinkedIn`
                  : "LinkedIn post preview"
              }
              className="size-full object-cover animate-[onboarding-fade-in_360ms_ease-out] motion-reduce:animate-none"
            />
          ) : (
            <div className="flex size-full flex-col justify-between bg-[#14171f] p-6 text-white">
              <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-widest text-white/60">
                <span>{name}</span>
                <span>
                  {slideIdx + 1} / {carouselSlides.length}
                </span>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#70b5f9]">
                  {carouselSlides[slideIdx]?.label}
                </p>
                <p className="mt-2 text-lg font-bold leading-snug tracking-tight">
                  {carouselSlides[slideIdx]?.summary}
                </p>
              </div>
              <p className="text-[10px] text-white/50">
                Swipe to preview multi-slide LinkedIn carousel
              </p>
            </div>
          )
        ) : null}

        {state === "loading" ? (
          <LoadingOverlay
            label={loadingLabel ?? "Designing your LinkedIn post…"}
            brandName={name}
          />
        ) : null}

        {state === "failed" ? (
          <div className="absolute inset-0 grid place-items-center bg-[#1f2937]/70 p-6 text-center text-white">
            <p className="text-sm font-semibold">Needs another attempt</p>
          </div>
        ) : null}

        {/* Carousel Slide Controls */}
        {state === "ready" && isCarousel && !isVideo ? (
          <>
            <span className="absolute right-2.5 top-2.5 rounded-full bg-black/70 px-2.5 py-0.5 text-[10px] font-bold text-white">
              {slideIdx + 1} / {carouselSlides.length}
            </span>
            <button
              type="button"
              onClick={() =>
                setSlideIdx((prev) =>
                  prev === 0 ? carouselSlides.length - 1 : prev - 1,
                )
              }
              aria-label="Previous slide"
              className="absolute left-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full bg-black/60 text-white transition hover:bg-black/80"
            >
              <ChevronLeft size={15} />
            </button>
            <button
              type="button"
              onClick={() =>
                setSlideIdx((prev) => (prev + 1) % carouselSlides.length)
              }
              aria-label="Next slide"
              className="absolute right-2 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-full bg-black/60 text-white transition hover:bg-black/80"
            >
              <ChevronRight size={15} />
            </button>
            <div className="absolute inset-x-0 bottom-2.5 flex justify-center gap-1.5">
              {carouselSlides.map((s, idx) => (
                <span
                  key={s.label}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === slideIdx ? "w-4 bg-white" : "w-1.5 bg-white/50"
                  }`}
                />
              ))}
            </div>
          </>
        ) : null}
      </div>

      {/* LinkedIn Action Bar */}
      <div className="grid grid-cols-4 border-t border-[#e8eaed] px-2 py-2 text-[10.5px] font-semibold text-[#5e5e5e]">
        <span className="flex items-center justify-center gap-1">
          <ThumbsUp size={13} /> Like
        </span>
        <span className="flex items-center justify-center gap-1">
          <MessageCircle size={13} /> Comment
        </span>
        <span className="flex items-center justify-center gap-1">
          <Repeat2 size={14} /> Repost
        </span>
        <span className="flex items-center justify-center gap-1">
          <Send size={13} /> Send
        </span>
      </div>
    </div>
  );
}

/**
 * Native X (Twitter) post preview frame with handle, tweet copy, media card,
 * and engagement row.
 */
export function XPostMockup({
  brandName,
  imageUrl,
  caption,
  headline,
  format,
  state = "ready",
  loadingLabel,
}: PlatformMockupProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const name = brandName?.trim() || "Your brand";
  const handle = toHandle(name);
  const initial = name.charAt(0).toLocaleUpperCase() || "B";
  const isVideo = isVideoMedia(imageUrl, format);
  const videoSrc =
    imageUrl && isVideo && !imageUrl.includes("#t=")
      ? `${imageUrl}#t=0.1`
      : imageUrl;
  const tweetText = (
    caption?.trim() ||
    headline?.trim() ||
    "Built to spark replies and shares on X."
  ).slice(0, 260);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !isVideo || state !== "ready" || !videoSrc) return;
    el.muted = true;
    el.defaultMuted = true;
    void el.play().catch(() => {});
  }, [isVideo, state, videoSrc]);

  return (
    <div className="mx-auto flex w-full max-w-[360px] flex-col overflow-hidden rounded-[20px] border border-[#e1e4e8] bg-white p-3.5 shadow-[0_14px_36px_rgba(15,23,42,.08)] sm:max-w-[350px]">
      {/* X Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[#0f1419] text-xs font-black text-white">
            {initial}
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-1">
              <p className="truncate text-xs font-bold text-[#0f1419]">{name}</p>
              <span className="inline-grid size-3.5 shrink-0 place-items-center rounded-full bg-[#1d9bf0] text-[8px] font-bold text-white">
                ✓
              </span>
            </div>
            <p className="truncate text-[10.5px] text-[#536471]">
              {handle} · X
            </p>
          </div>
        </div>
        <span className="text-xs font-black text-[#0f1419]">𝕏</span>
      </div>

      {/* Tweet Copy */}
      <p className="mt-2.5 line-clamp-3 text-[12px] leading-snug text-[#0f1419]">
        {tweetText}
      </p>

      {/* Media Card */}
      <div
        className={`relative mt-2.5 overflow-hidden rounded-2xl border border-[#cfd9de] bg-[#f7f9f9] ${
          isVideo ? "aspect-[9/16] max-h-[360px]" : "aspect-[4/5]"
        }`}
      >
        {imageUrl && state === "ready" ? (
          isVideo ? (
            <video
              ref={videoRef}
              src={videoSrc ?? undefined}
              controls
              autoPlay
              playsInline
              loop
              muted
              preload="auto"
              aria-label={
                headline ? `${headline} X video preview` : "X video preview"
              }
              className="size-full object-cover animate-[onboarding-fade-in_360ms_ease-out] motion-reduce:animate-none"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt={headline ? `${headline} on X` : "X post preview"}
              className="size-full object-cover animate-[onboarding-fade-in_360ms_ease-out] motion-reduce:animate-none"
            />
          )
        ) : null}

        {state === "loading" ? (
          <LoadingOverlay
            label={loadingLabel ?? "Creating your X visual…"}
            brandName={name}
          />
        ) : null}

        {state === "failed" ? (
          <div className="absolute inset-0 grid place-items-center bg-[#0f1419]/70 p-6 text-center text-white">
            <p className="text-sm font-semibold">Needs another attempt</p>
          </div>
        ) : null}
      </div>

      {/* X Engagement Bar */}
      <div className="mt-3 flex items-center justify-between px-1 text-[11px] text-[#536471]">
        <span className="flex items-center gap-1">
          <MessageCircle size={13} /> 18
        </span>
        <span className="flex items-center gap-1">
          <Repeat2 size={14} /> 42
        </span>
        <span className="flex items-center gap-1">
          <Heart size={13} /> 216
        </span>
        <span className="flex items-center gap-1">
          <BarChart2 size={13} /> 4.8K
        </span>
        <Share2 size={13} />
      </div>
    </div>
  );
}

/**
 * Native Facebook feed post preview frame.
 */
export function FacebookPostMockup({
  brandName,
  imageUrl,
  caption,
  headline,
  format,
  state = "ready",
  loadingLabel,
}: PlatformMockupProps) {
  const name = brandName?.trim() || "Your brand";
  const initial = name.charAt(0).toLocaleUpperCase() || "B";
  const isVideo = isVideoMedia(imageUrl, format);
  const body =
    caption?.trim() ||
    headline?.trim() ||
    "Built to reach local customers on Facebook.";

  return (
    <div className="mx-auto flex w-full max-w-[360px] flex-col overflow-hidden rounded-[20px] border border-[#dce0e6] bg-white shadow-[0_14px_36px_rgba(15,23,42,.08)] sm:max-w-[340px]">
      <div className="flex items-center justify-between px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#1877f2] text-xs font-black text-white">
            {initial}
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-[#050505]">{name}</p>
            <p className="flex items-center gap-1 text-[10px] text-[#65676b]">
              <span>Facebook</span>
              <span>·</span>
              <Globe size={10} />
            </p>
          </div>
        </div>
        <MoreHorizontal size={16} className="shrink-0 text-[#65676b]" />
      </div>

      <p className="line-clamp-2 px-3.5 pb-2.5 text-[11.5px] leading-snug text-[#050505]">
        {body}
      </p>

      <div
        className={`relative overflow-hidden bg-[#f0f2f5] ${
          isVideo ? "aspect-[9/16]" : "aspect-[4/5]"
        }`}
      >
        {imageUrl && state === "ready" ? (
          isVideo ? (
            <video
              src={imageUrl}
              controls
              playsInline
              loop
              muted
              className="size-full object-cover"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt={headline ? `${headline} on Facebook` : "Facebook post preview"}
              className="size-full object-cover animate-[onboarding-fade-in_360ms_ease-out] motion-reduce:animate-none"
            />
          )
        ) : null}

        {state === "loading" ? (
          <LoadingOverlay
            label={loadingLabel ?? "Creating your Facebook post…"}
            brandName={name}
          />
        ) : null}

        {state === "failed" ? (
          <div className="absolute inset-0 grid place-items-center bg-[#1f2937]/70 p-6 text-center text-white">
            <p className="text-sm font-semibold">Needs another attempt</p>
          </div>
        ) : null}
      </div>

      <div className="grid grid-cols-3 border-t border-[#e4e6eb] px-2 py-2 text-[11px] font-semibold text-[#65676b]">
        <span className="flex items-center justify-center gap-1">
          <ThumbsUp size={13} /> Like
        </span>
        <span className="flex items-center justify-center gap-1">
          <MessageCircle size={13} /> Comment
        </span>
        <span className="flex items-center justify-center gap-1">
          <Share2 size={13} /> Share
        </span>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useRef } from "react";
import {
  Bookmark,
  Heart,
  Loader2,
  MessageCircle,
  MoreHorizontal,
  Send,
} from "lucide-react";

/**
 * Instagram feed-style chrome for free onboarding previews.
 * Loading state: intentional skeleton + shimmer, never fake final content.
 */
export function InstagramPostMockup({
  brandName,
  imageUrl,
  caption,
  headline,
  format,
  state = "ready",
  loadingLabel,
}: {
  brandName?: string | null;
  imageUrl?: string | null;
  caption?: string | null;
  headline?: string | null;
  format?: string | null;
  state?: "ready" | "loading" | "failed";
  loadingLabel?: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const name = brandName?.trim() || "Your brand";
  const initial = name.charAt(0).toLocaleUpperCase() || "B";
  const isCarousel = (format ?? "").toUpperCase().includes("CAROUSEL");
  const isImageUrl = Boolean(
    imageUrl && /\.(png|jpe?g|webp|gif|avif)(\?|$)/i.test(imageUrl),
  );
  const isVideoUrl = Boolean(
    imageUrl && /\.(mp4|webm|mov|m4v)(\?|$)/i.test(imageUrl),
  );
  const isReel =
    isVideoUrl ||
    ((format ?? "").toUpperCase().includes("REEL") && !isImageUrl);
  const videoSrc =
    imageUrl && isReel && !imageUrl.includes("#t=")
      ? `${imageUrl}#t=0.1`
      : imageUrl;
  const body =
    caption?.trim() ||
    headline?.trim() ||
    "Created from what we learned about your brand.";

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !isReel || state !== "ready" || !videoSrc) return;
    el.muted = true;
    el.defaultMuted = true;
    void el.play().catch(() => {});
  }, [isReel, state, videoSrc]);

  return (
    <div className="mx-auto flex w-full max-w-[360px] flex-col overflow-hidden rounded-[22px] border border-[#ddd7dc] bg-white shadow-[0_16px_40px_rgba(35,25,37,.12)] sm:max-w-[340px]">
      <div className="flex items-center justify-between px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-gradient-to-br from-[#f6bd4b] via-[#e94d79] to-[#8157c8] p-[2px]">
            <span className="grid size-full place-items-center rounded-full bg-white text-[10px] font-black text-[#6e426f]">
              {initial}
            </span>
          </span>
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-[#242124]">{name}</p>
            <p className="text-[10px] text-[#777078]">Instagram</p>
          </div>
        </div>
        <MoreHorizontal size={18} className="shrink-0 text-[#4b464b]" />
      </div>

      <div
        className={`relative overflow-hidden bg-[#f0ebe6] ${
          isReel ? "aspect-[9/16]" : "aspect-[4/5]"
        }`}
      >
        {imageUrl && state === "ready" ? (
          isReel ? (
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
                headline ? `${headline} reel preview` : "Instagram reel preview"
              }
              className="size-full object-cover animate-[onboarding-fade-in_360ms_ease-out] motion-reduce:animate-none"
            />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={imageUrl}
              alt={headline ? `${headline} on Instagram` : "Instagram post preview"}
              className="size-full object-cover animate-[onboarding-fade-in_360ms_ease-out] motion-reduce:animate-none"
            />
          )
        ) : null}

        {state === "loading" ? (
          <div
            className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center"
            role="status"
            aria-live="polite"
          >
            {/* Subtle shimmer skeleton */}
            <div
              className="absolute inset-0 opacity-80"
              style={{
                background:
                  "linear-gradient(110deg, #e8e0da 8%, #f5f0eb 18%, #e8e0da 33%)",
                backgroundSize: "200% 100%",
                animation: "onboarding-shimmer 1.6s linear infinite",
              }}
            />
            <div className="relative z-[1] rounded-2xl bg-white/80 px-4 py-3 shadow-sm backdrop-blur-sm">
              <Loader2
                size={18}
                className="mx-auto animate-spin text-[#9161b0]"
              />
              <p className="mt-2 text-sm font-semibold tracking-[-.02em] text-[#2a2430]">
                {loadingLabel ?? "Creating your post…"}
              </p>
              <p className="mt-1 text-[11px] text-[#8a8391]">
                Built for {name}
              </p>
            </div>
            {/* Structural hint: image + headline regions */}
            <div className="relative z-[1] mt-2 w-full max-w-[70%] space-y-2 opacity-50">
              <div className="mx-auto h-2 w-2/3 rounded-full bg-[#d9d2cc]" />
              <div className="mx-auto h-2 w-1/2 rounded-full bg-[#d9d2cc]" />
            </div>
          </div>
        ) : null}

        {state === "failed" ? (
          <div className="absolute inset-0 grid place-items-center bg-[#3a3036]/55 p-6 text-center text-white">
            <p className="text-sm font-semibold">Needs another attempt</p>
          </div>
        ) : null}

        {state === "ready" && isCarousel ? (
          <span className="absolute right-2.5 top-2.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-bold text-white">
            Carousel
          </span>
        ) : null}
      </div>

      <div className="px-3.5 pb-3 pt-2.5">
        <div className="flex items-center justify-between text-[#242124]">
          <div className="flex items-center gap-3.5">
            <Heart size={20} strokeWidth={1.75} />
            <MessageCircle size={19} strokeWidth={1.75} />
            <Send size={18} strokeWidth={1.75} />
          </div>
          <Bookmark size={19} strokeWidth={1.75} />
        </div>
        {state === "ready" ? (
          <p className="mt-2.5 line-clamp-3 whitespace-pre-wrap text-xs leading-5 text-[#4e484e]">
            <strong className="font-bold text-[#292529]">{name}</strong> {body}
          </p>
        ) : (
          <p className="mt-2.5 text-xs leading-5 text-[#9a949a]">
            Caption appears when the post is ready.
          </p>
        )}
      </div>
    </div>
  );
}

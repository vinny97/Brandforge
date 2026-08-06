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
 * Matches the quick-create Instagram mock template (header, 4:5 media, actions, caption).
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
  const name = brandName?.trim() || "Your brand";
  const initial = name.charAt(0).toLocaleUpperCase() || "B";
  const isCarousel = (format ?? "").toUpperCase().includes("CAROUSEL");
  const body =
    caption?.trim() ||
    headline?.trim() ||
    "Created from what we learned about your brand.";

  return (
    <div className="mx-auto flex w-full max-w-[340px] flex-col overflow-hidden rounded-[22px] border border-[#ddd7dc] bg-white shadow-[0_16px_40px_rgba(35,25,37,.12)]">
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
        className={`relative overflow-hidden bg-gradient-to-br from-[#eadcf0] via-[#f6e8dd] to-[#d7c4df] ${
          isCarousel ? "aspect-[4/5]" : "aspect-[4/5]"
        }`}
      >
        {imageUrl && state === "ready" ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageUrl}
            alt={headline ? `${headline} on Instagram` : "Instagram post preview"}
            className="size-full object-cover"
          />
        ) : null}

        {state === "loading" ? (
          <div
            className="absolute inset-0 grid place-items-center bg-[#2a242b]/30 p-6 text-center text-white backdrop-blur-[1px]"
            role="status"
            aria-live="polite"
          >
            <div>
              <Loader2
                size={22}
                className="mx-auto animate-spin text-white/90"
              />
              <p className="mt-3 text-sm font-semibold tracking-[-.02em]">
                {loadingLabel ?? "Creating your Instagram post"}
              </p>
              <p className="mt-1 text-[11px] text-white/75">
                This is not the final post yet.
              </p>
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

"use client";

import Image from "next/image";
import {
  AtSign,
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  Camera,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Coins,
  ExternalLink,
  Eye,
  Music2,
  Images,
  LayoutGrid,
  LoaderCircle,
  Heart,
  MessageCircle,
  MoreHorizontal,
  PenLine,
  RectangleHorizontal,
  SlidersHorizontal,
  Sparkles,
  RefreshCw,
  Repeat2,
  Send,
  Share2,
  ThumbsUp,
  Type,
  Upload,
  Video,
  WandSparkles,
  X,
} from "lucide-react";
import {
  type Dispatch,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { ConnectedAccountAvatar } from "@/components/social/connected-account-avatar";
import { ConceptPreviewCards } from "@/components/content-generation/concept-preview-cards";
import { createCreativeEditorLaunchHref } from "@/lib/creative-editor/launch-context";
import { getTikTokSlideshowTemplate } from "@/lib/creatives/tiktok-slideshow/templates";
import {
  ADMIN_IMAGE_MODEL_OPTIONS,
  ADMIN_VIDEO_MODEL_OPTIONS,
  type AdminImageModelOption,
  type AdminVideoModelOption,
} from "@/lib/quick-create/admin-models";
import { QuickCreateMediaTray } from "./quick-create-media-tray";
import { TikTokSlideshowTemplatePicker } from "./tiktok-slideshow-template-picker";
import type { QuickCreateAction } from "./quick-create-reducer";
import type {
  QuickCreateFormat,
  QuickCreateMediaAsset,
  QuickCreateSession,
} from "./quick-create-types";
import type { QuickCreateStructuredRevision } from "@/lib/quick-create/revision-command";

type QuickCreateRevision =
  | QuickCreateStructuredRevision
  | { kind: "FOLLOW_UP"; command: string };

type PreviewPlatform = "INSTAGRAM" | "FACEBOOK" | "TIKTOK" | "TWITTER";

const previewPlatforms: Array<{
  id: PreviewPlatform;
  label: string;
  icon: typeof Sparkles;
}> = [
  { id: "INSTAGRAM", label: "Instagram", icon: Camera },
  { id: "FACEBOOK", label: "Facebook", icon: ThumbsUp },
  { id: "TIKTOK", label: "TikTok", icon: Music2 },
  { id: "TWITTER", label: "X (Twitter)", icon: AtSign },
];

function getPreviewPlatform(session: QuickCreateSession): PreviewPlatform {
  if (session.format === "SLIDESHOW") return "TIKTOK";
  if (session.platform === "FACEBOOK") return "FACEBOOK";
  if (session.platform === "TIKTOK") return "TIKTOK";
  if (["TWITTER", "X"].includes(session.platform)) return "TWITTER";
  return "INSTAGRAM";
}

function previewFormatLabel(
  platform: PreviewPlatform,
  format: QuickCreateFormat,
) {
  if (format === "REEL") return "Reel 9:16";
  if (format === "SLIDESHOW") return "Slideshow 9:16";
  if (format === "CAROUSEL") return "Carousel 4:5";
  if (platform === "FACEBOOK") return "Feed 4:5";
  if (platform === "TWITTER") return "Post 16:9";
  return "Portrait 4:5";
}

const formats: Array<{
  id: QuickCreateFormat;
  title: string;
  detail: string;
  icon: typeof Sparkles;
}> = [
  {
    id: "AUTO",
    title: "Auto",
    detail: "BrandForge chooses the strongest format.",
    icon: WandSparkles,
  },
  {
    id: "IMAGE",
    title: "Image",
    detail: "One polished branded creative.",
    icon: RectangleHorizontal,
  },
  {
    id: "CAROUSEL",
    title: "Carousel",
    detail: "A connected multi-slide story.",
    icon: LayoutGrid,
  },
  {
    id: "SLIDESHOW",
    title: "Slideshow",
    detail: "A vertical TikTok photo-mode story.",
    icon: Images,
  },
  {
    id: "REEL",
    title: "Reel",
    detail: "A short branded motion post.",
    icon: Video,
  },
  {
    id: "UPLOAD_VIDEO",
    title: "Upload video",
    detail: "Use your own footage.",
    icon: Upload,
  },
];

const visualPreferenceOptions = [
  {
    value: "workspace_default" as const,
    label: "Follow workspace preference",
    detail: "Use the default saved in Settings.",
  },
  {
    value: "real_assets" as const,
    label: "Real business images only",
    detail: "Prioritise approved brand, product and website images.",
  },
  {
    value: "balanced" as const,
    label: "Balanced mix",
    detail: "Blend genuine assets with relevant supporting visuals.",
  },
  {
    value: "general_images" as const,
    label: "General supporting images",
    detail: "Use broader licensed imagery where it supports the story.",
  },
];

function sourceLabel(sourceType: string) {
  const labels: Record<string, string> = {
    brand_asset: "Brand image",
    customer_upload: "Uploaded image",
    approved_website_asset: "Website image",
    website_capture: "Website capture",
    product_screenshot: "Product screenshot",
    asset_variation: "Brand variation",
    licensed_stock: "Licensed stock",
    ai_supporting_visual: "AI supporting image",
    structured_visual: "Branded graphic",
    typography: "Typography",
  };
  return labels[sourceType] ?? "Branded graphic";
}

const focusableSelector =
  'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function InstagramPostMockup({
  session,
  state,
}: {
  session: QuickCreateSession;
  state: "DRAFT" | "CREATING" | "READY";
}) {
  const [activeSlide, setActiveSlide] = useState(0);
  const selectedAsset = session.selectedAssetIds
    .map((id) => session.assets.find((asset) => asset.id === id))
    .find(Boolean);
  const carouselSlideUrls = session.result?.carouselSlideUrls ?? [];
  const isCarousel =
    session.result?.mediaType === "CAROUSEL" ||
    ["CAROUSEL", "SLIDESHOW"].includes(session.proposal?.format ?? "") ||
    ["CAROUSEL", "SLIDESHOW"].includes(session.format);
  const isReel =
    session.result?.mediaType === "VIDEO" ||
    session.proposal?.format === "REEL" ||
    session.format === "REEL";
  const isTikTokSlideshow =
    session.proposal?.format === "SLIDESHOW" || session.format === "SLIDESHOW";
  const imageUrl =
    carouselSlideUrls[activeSlide] ??
    session.result?.imageUrl ??
    selectedAsset?.url;
  const headline =
    session.result?.headline ??
    session.proposal?.headlineDirection ??
    "Your post will appear here";
  const caption =
    session.result?.caption ??
    (session.prompt.trim()
      ? session.prompt.trim()
      : "Describe what you want to promote and BrandForge will create the post.");
  const brandName = session.brandIdentity?.brandName?.trim() || "Your brand";
  const brandInitial = brandName.charAt(0).toLocaleUpperCase() || "B";

  return (
    <div
      className={`mx-auto flex w-full flex-col overflow-hidden rounded-[18px] border border-[rgba(24,24,27,0.12)] bg-white shadow-[0_14px_40px_rgba(24,24,27,0.09)] ${
        isReel || isTikTokSlideshow ? "max-w-[244px]" : "max-w-[292px]"
      }`}
    >
      <div className="flex items-center justify-between px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <span className="grid size-8 place-items-center rounded-full bg-gradient-to-br from-[#f6bd4b] via-[#EA5837] to-[#c93d64] p-[1.5px]">
            <ConnectedAccountAvatar
              accountName={session.brandIdentity?.instagramAccountName}
              metadata={
                session.brandIdentity?.profileImageUrl
                  ? { profileImageUrl: session.brandIdentity.profileImageUrl }
                  : undefined
              }
              fallback={brandInitial}
              className="grid size-full place-items-center rounded-full bg-white text-[10px] font-bold text-[#18181B]"
            />
          </span>
          <div className="min-w-0">
            <p className="max-w-[170px] truncate text-xs font-semibold text-[#18181B]">
              {brandName}
            </p>
            <p className="text-[10px] text-[#71717A]">Instagram</p>
          </div>
        </div>
        <MoreHorizontal size={17} className="text-[#71717A]" />
      </div>
      <div
        className={`relative overflow-hidden bg-[#EAE6DF] ${
          isReel || isTikTokSlideshow ? "aspect-[9/16]" : "aspect-[4/5]"
        }`}
      >
        {state === "READY" && isReel && session.result?.videoUrl ? (
          <video
            src={session.result.videoUrl}
            poster={session.result.imageUrl}
            controls
            autoPlay
            muted
            loop
            playsInline
            className="size-full object-cover"
          />
        ) : imageUrl ? (
          <Image
            src={imageUrl}
            alt={
              state === "READY"
                ? `${headline} Instagram post`
                : "Selected post image"
            }
            fill
            unoptimized
            priority={state === "READY"}
            sizes="320px"
            className={`object-cover ${state === "CREATING" ? "scale-[1.03] opacity-45 blur-[2px]" : ""}`}
          />
        ) : null}
        {!imageUrl && state !== "CREATING" && (
          <div className="absolute inset-0 flex flex-col justify-between p-5 text-[#18181B]">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-md border border-[rgba(24,24,27,0.1)] bg-white/80 px-2 py-1 text-[10px] font-medium text-[#52525B]">
              <span className="size-1.5 rounded-full bg-[#EA5837]" />
              {isReel
                ? "9:16 Reel"
                : isCarousel
                  ? "Multi-slide carousel"
                  : "4:5 Portrait"}
            </span>
            <div>
              <p className="line-clamp-4 text-[22px] font-semibold leading-[1.15] tracking-[-0.03em] text-[#18181B]">
                {headline}
              </p>
              <p className="mt-2 text-[11px] text-[#71717A]">
                BrandForge will compose visuals & copy from your brand kit.
              </p>
            </div>
          </div>
        )}
        {state === "CREATING" && (
          <div
            className="absolute inset-0 grid place-items-center bg-[#18181B]/30 p-6 text-center text-white backdrop-blur-[2px]"
            role="status"
            aria-live="polite"
          >
            <div>
              <span className="mx-auto grid size-12 place-items-center rounded-xl bg-white text-[#EA5837] shadow-md">
                <LoaderCircle
                  size={20}
                  className="animate-spin motion-reduce:animate-none"
                />
              </span>
              <p className="mt-3 text-sm font-semibold">Creating your post…</p>
              <p className="mt-1 text-[11px] text-white/85">
                We’ll notify you when it’s ready.
              </p>
            </div>
          </div>
        )}
        {state !== "CREATING" && isCarousel && carouselSlideUrls.length > 1 && (
          <>
            <button
              type="button"
              onClick={() =>
                setActiveSlide(
                  (activeSlide - 1 + carouselSlideUrls.length) %
                    carouselSlideUrls.length,
                )
              }
              className="absolute left-2.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white backdrop-blur"
              aria-label="Previous carousel slide"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={() =>
                setActiveSlide((activeSlide + 1) % carouselSlideUrls.length)
              }
              className="absolute right-2.5 top-1/2 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white backdrop-blur"
              aria-label="Next carousel slide"
            >
              <ChevronRight size={16} />
            </button>
            <span className="absolute right-2.5 top-2.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold tabular-nums text-white">
              {activeSlide + 1}/{carouselSlideUrls.length}
            </span>
          </>
        )}
        {state === "DRAFT" && (isCarousel || isReel) && (
          <span className="absolute right-2.5 top-2.5 rounded-md bg-[#18181B]/75 px-2 py-0.5 text-[10px] font-medium text-white">
            {isReel ? "Reel · 9:16" : "Carousel · 5 slides"}
          </span>
        )}
      </div>
      <div className="px-3.5 pb-3 pt-2.5">
        <div className="flex items-center justify-between text-[#18181B]">
          <div className="flex items-center gap-3.5">
            <Heart size={18} />
            <MessageCircle size={18} />
            <Send size={17} />
          </div>
          <Bookmark size={18} />
        </div>
        <div
          className={`mt-2 pr-1 ${
            state === "READY"
              ? "max-h-20 overflow-y-auto overscroll-contain"
              : ""
          }`}
        >
          <p
            className={`whitespace-pre-wrap text-[11px] leading-4 text-[#52525B] ${
              state === "READY" ? "" : "line-clamp-2"
            }`}
          >
            <strong className="font-semibold text-[#18181B]">{brandName}</strong>{" "}
            {caption}
          </p>
          {state === "READY" && session.result?.hashtags.length ? (
            <p className="mt-1 text-[11px] leading-4 text-[#52525B]">
              {session.result.hashtags.join(" ")}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function MockupArtwork({
  session,
  state,
  aspectClass,
  alt,
  darkPlaceholder = false,
}: {
  session: QuickCreateSession;
  state: "DRAFT" | "CREATING" | "READY";
  aspectClass: string;
  alt: string;
  darkPlaceholder?: boolean;
}) {
  const selectedAsset = session.selectedAssetIds
    .map((id) => session.assets.find((asset) => asset.id === id))
    .find(Boolean);
  const isVideo =
    session.result?.mediaType === "VIDEO" ||
    session.proposal?.format === "REEL" ||
    session.format === "REEL";
  const imageUrl = session.result?.imageUrl ?? selectedAsset?.url;
  const headline =
    session.result?.headline ??
    session.proposal?.headlineDirection ??
    (session.prompt.trim()
      ? session.prompt.trim().slice(0, 72)
      : "Your post will appear here");

  return (
    <div
      className={`relative overflow-hidden ${
        darkPlaceholder ? "bg-[#1C1B20]" : "bg-[#EAE6DF]"
      } ${aspectClass}`}
    >
      {state === "READY" && isVideo && session.result?.videoUrl ? (
        <video
          src={session.result.videoUrl}
          poster={session.result.imageUrl}
          controls
          autoPlay
          muted
          loop
          playsInline
          className="size-full object-cover"
        />
      ) : imageUrl ? (
        <Image
          src={imageUrl}
          alt={alt}
          fill
          unoptimized
          priority={state === "READY"}
          sizes="320px"
          className={`object-cover ${state === "CREATING" ? "scale-[1.03] opacity-45 blur-[2px]" : ""}`}
        />
      ) : null}
      {!imageUrl && state !== "CREATING" && (
        <div
          className={`absolute inset-0 flex flex-col justify-center p-5 ${
            darkPlaceholder ? "text-white" : "text-[#18181B]"
          }`}
        >
          <p className="line-clamp-4 text-lg font-semibold leading-6 tracking-[-0.02em]">
            {headline}
          </p>
        </div>
      )}
      {state === "CREATING" && (
        <div className="absolute inset-0 grid place-items-center bg-[#18181B]/30 p-6 text-center text-white backdrop-blur-[2px]">
          <div>
            <span className="mx-auto grid size-11 place-items-center rounded-xl bg-white text-[#EA5837] shadow-md">
              <LoaderCircle
                size={19}
                className="animate-spin motion-reduce:animate-none"
              />
            </span>
            <p className="mt-3 text-xs font-semibold">Creating your post…</p>
          </div>
        </div>
      )}
    </div>
  );
}

function FacebookPostMockup({
  session,
  state,
}: {
  session: QuickCreateSession;
  state: "DRAFT" | "CREATING" | "READY";
}) {
  const brandName = session.brandIdentity?.brandName?.trim() || "Your brand";
  const brandInitial = brandName.charAt(0).toLocaleUpperCase() || "B";
  const caption = session.result?.caption ?? session.prompt.trim();

  return (
    <div className="mx-auto w-full max-w-[292px] overflow-hidden rounded-[16px] border border-[rgba(24,24,27,0.12)] bg-white shadow-[0_14px_40px_rgba(24,24,27,0.09)]">
      <div className="flex items-center gap-2 px-3.5 pb-2 pt-2.5">
        <ConnectedAccountAvatar
          accountName={session.brandIdentity?.instagramAccountName}
          metadata={
            session.brandIdentity?.profileImageUrl
              ? { profileImageUrl: session.brandIdentity.profileImageUrl }
              : undefined
          }
          fallback={brandInitial}
          className="grid size-8 place-items-center rounded-full bg-[#1877f2] text-[10px] font-bold text-white"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-[#18181B]">
            {brandName}
          </p>
          <p className="text-[10px] text-[#71717A]">Facebook · Public</p>
        </div>
        <MoreHorizontal size={17} className="text-[#71717A]" />
      </div>
      <div className="line-clamp-2 px-3.5 pb-2.5 text-[11px] leading-4 text-[#18181B]">
        {caption || "Your promotion will appear here."}
      </div>
      <MockupArtwork
        session={session}
        state={state}
        aspectClass="aspect-[4/5]"
        alt={`${brandName} Facebook post`}
      />
      <div className="px-3.5 py-2.5 text-[#52525B]">
        <div className="flex items-center justify-between border-b border-[rgba(24,24,27,0.08)] pb-1.5 text-[10px] text-[#71717A]">
          <span>You and others</span>
          <span>12 comments · 4 shares</span>
        </div>
        <div className="mt-2 grid grid-cols-3 text-center text-[11px] font-medium">
          <span className="inline-flex items-center justify-center gap-1">
            <ThumbsUp size={13} /> Like
          </span>
          <span className="inline-flex items-center justify-center gap-1">
            <MessageCircle size={13} /> Comment
          </span>
          <span className="inline-flex items-center justify-center gap-1">
            <Share2 size={13} /> Share
          </span>
        </div>
      </div>
    </div>
  );
}

function TikTokPostMockup({
  session,
  state,
}: {
  session: QuickCreateSession;
  state: "DRAFT" | "CREATING" | "READY";
}) {
  const brandName = session.brandIdentity?.brandName?.trim() || "Your brand";
  const brandInitial = brandName.charAt(0).toLocaleUpperCase() || "B";
  const caption = session.result?.caption ?? session.prompt.trim();
  const isSlideshow =
    session.format === "SLIDESHOW" ||
    session.proposal?.format === "SLIDESHOW" ||
    (session.platform === "TIKTOK" && session.format === "AUTO");
  const activeTemplate = getTikTokSlideshowTemplate(
    session.slideshowTemplateId,
  );
  const slideTotal = activeTemplate?.defaultSlideCount ?? 5;

  return (
    <div className="mx-auto w-full max-w-[244px] sm:max-w-[258px] overflow-hidden rounded-[22px] border border-[rgba(24,24,27,0.2)] bg-[#141318] shadow-[0_18px_48px_rgba(24,24,27,0.22)]">
      <div className="relative">
        <MockupArtwork
          session={session}
          state={state}
          aspectClass="aspect-[9/16]"
          alt={`${brandName} TikTok post`}
          darkPlaceholder
        />
        {isSlideshow && (
          <div className="absolute inset-x-3 top-2.5 flex gap-1">
            {Array.from({ length: slideTotal }, (_, index) => (
              <span
                key={index}
                className={`h-0.5 flex-1 rounded-full ${
                  index === 0 ? "bg-white" : "bg-white/30"
                }`}
              />
            ))}
          </div>
        )}
        <div className="absolute inset-x-0 top-4 flex items-center justify-between px-3.5 py-2 text-[10px] font-semibold text-white/90">
          <span>Following</span>
          <span className="rounded-full border border-white/60 bg-black/25 px-2 py-0.5 text-white">
            For You
          </span>
        </div>
        {isSlideshow && state === "DRAFT" && (
          <div className="absolute left-3 top-12 rounded-md bg-[#EA5837] px-2 py-0.5 text-[9px] font-semibold text-white shadow-sm">
            {activeTemplate
              ? `${activeTemplate.shortLabel} · ${slideTotal} slides`
              : `Photo Mode · ${slideTotal} slides`}
          </div>
        )}
        <div className="absolute bottom-3.5 left-3.5 right-12 text-white drop-shadow-[0_1px_3px_rgba(0,0,0,.75)]">
          <p className="text-[11px] font-bold">
            @{brandName.replaceAll(/\s+/g, "").toLocaleLowerCase()}
          </p>
          <p className="mt-1 line-clamp-2 text-[10px] leading-3.5 text-white/90">
            {caption || "Your TikTok caption will appear here."}
          </p>
          <p className="mt-1.5 text-[9px] text-white/75">
            ♫ Original sound · {brandName}
          </p>
        </div>
        <div className="absolute bottom-3.5 right-2.5 flex flex-col items-center gap-3 text-white drop-shadow-[0_1px_3px_rgba(0,0,0,.75)]">
          <ConnectedAccountAvatar
            accountName={session.brandIdentity?.instagramAccountName}
            metadata={
              session.brandIdentity?.profileImageUrl
                ? { profileImageUrl: session.brandIdentity.profileImageUrl }
                : undefined
            }
            fallback={brandInitial}
            className="grid size-7 place-items-center rounded-full border border-white bg-[#1d1a1f] text-[9px] font-bold"
          />
          <span className="grid justify-items-center gap-0.5">
            <Heart size={18} fill="currentColor" />
            <small className="text-[8px] tabular-nums">1.2K</small>
          </span>
          <span className="grid justify-items-center gap-0.5">
            <MessageCircle size={18} fill="currentColor" />
            <small className="text-[8px] tabular-nums">48</small>
          </span>
          <span className="grid justify-items-center gap-0.5">
            <Bookmark size={17} fill="currentColor" />
            <small className="text-[8px]">Save</small>
          </span>
          <Send size={17} fill="currentColor" />
        </div>
      </div>
    </div>
  );
}

function TwitterPostMockup({
  session,
  state,
}: {
  session: QuickCreateSession;
  state: "DRAFT" | "CREATING" | "READY";
}) {
  const brandName = session.brandIdentity?.brandName?.trim() || "Your brand";
  const brandInitial = brandName.charAt(0).toLocaleUpperCase() || "B";
  const caption = session.result?.caption ?? session.prompt.trim();

  return (
    <div className="mx-auto w-full max-w-[316px] overflow-hidden rounded-[16px] border border-[rgba(24,24,27,0.12)] bg-white p-3.5 shadow-[0_14px_40px_rgba(24,24,27,0.09)]">
      <div className="flex gap-2.5">
        <ConnectedAccountAvatar
          accountName={session.brandIdentity?.instagramAccountName}
          metadata={
            session.brandIdentity?.profileImageUrl
              ? { profileImageUrl: session.brandIdentity.profileImageUrl }
              : undefined
          }
          fallback={brandInitial}
          className="grid size-9 shrink-0 place-items-center rounded-full bg-[#18181B] text-[11px] font-bold text-white"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1 text-xs">
            <p className="truncate font-semibold text-[#18181B]">{brandName}</p>
            <span className="truncate text-[#71717A]">
              @{brandName.replaceAll(/\s+/g, "").toLocaleLowerCase()} · now
            </span>
            <MoreHorizontal
              size={15}
              className="ml-auto shrink-0 text-[#71717A]"
            />
          </div>
          <p className="mt-1.5 line-clamp-3 text-xs leading-4.5 text-[#18181B]">
            {caption || "Your post copy will appear here."}
          </p>
          <div className="mt-2.5 overflow-hidden rounded-xl border border-[rgba(24,24,27,0.1)]">
            <MockupArtwork
              session={session}
              state={state}
              aspectClass="aspect-[16/9]"
              alt={`${brandName} X post`}
            />
          </div>
          <div className="mt-2.5 flex items-center justify-between pr-3 text-[#71717A]">
            <MessageCircle size={15} />
            <Repeat2 size={15} />
            <Heart size={15} />
            <Share2 size={15} />
          </div>
        </div>
      </div>
    </div>
  );
}

function SocialPreviewMockup({
  session,
  state,
  platform,
}: {
  session: QuickCreateSession;
  state: "DRAFT" | "CREATING" | "READY";
  platform: PreviewPlatform;
}) {
  if (platform === "FACEBOOK") {
    return <FacebookPostMockup session={session} state={state} />;
  }
  if (platform === "TIKTOK") {
    return <TikTokPostMockup session={session} state={state} />;
  }
  if (platform === "TWITTER") {
    return <TwitterPostMockup session={session} state={state} />;
  }
  return <InstagramPostMockup session={session} state={state} />;
}

export function QuickCreateDialog({
  session,
  isAdmin = false,
  dispatch,
  onRequestClose,
  onDiscard,
  onCancelClose,
  onRetryMedia,
  onAssetUploaded,
  onUploadFailed,
  proposalEnabled,
  onCreatePost,
  resultsEnabled,
  followUpEnabled,
  onConfirmGeneration,
  onContinueInBackground,
  onSaveDraft,
  onSchedule,
  onRequestRevision,
}: {
  session: QuickCreateSession;
  isAdmin?: boolean;
  dispatch: Dispatch<QuickCreateAction>;
  onRequestClose: () => void;
  onDiscard: () => void;
  onCancelClose: () => void;
  onRetryMedia: () => void;
  onAssetUploaded: (asset: QuickCreateMediaAsset) => void;
  onUploadFailed: (message: string) => void;
  proposalEnabled: boolean;
  onCreatePost: (options?: { compareThreeConcepts?: boolean }) => void;
  resultsEnabled: boolean;
  followUpEnabled: boolean;
  onConfirmGeneration: () => void;
  onContinueInBackground: () => void;
  onSaveDraft: () => void;
  onSchedule: (scheduledFor: string) => void;
  onRequestRevision: (revision: QuickCreateRevision) => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const cancelCloseRef = useRef<HTMLButtonElement>(null);
  const [scheduleAt, setScheduleAt] = useState(() => {
    if (!session.suggestedDate) return "";
    const date = new Date(session.suggestedDate);
    const offset = date.getTimezoneOffset() * 60_000;
    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
  });
  const [followUpCommand, setFollowUpCommand] = useState("");
  const [imageChoicesOpen, setImageChoicesOpen] = useState(false);
  const [mobileTab, setMobileTab] = useState<"COMPOSE" | "PREVIEW">("COMPOSE");
  const [advancedOptionsOpen, setAdvancedOptionsOpen] = useState(false);
  const [previewSelection, setPreviewSelection] = useState<{
    sessionId: string;
    platform: PreviewPlatform;
  }>(() => ({
    sessionId: session.id,
    platform: getPreviewPlatform(session),
  }));
  const previewPlatform =
    session.format === "SLIDESHOW"
      ? "TIKTOK"
      : previewSelection.sessionId === session.id
        ? previewSelection.platform
        : getPreviewPlatform(session);
  const setPreviewPlatform = (platform: PreviewPlatform) =>
    setPreviewSelection({ sessionId: session.id, platform });

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const target =
      session.state === "CONFIRM_CLOSE"
        ? cancelCloseRef.current
        : (promptRef.current ?? dialogRef.current);
    window.setTimeout(() => target?.focus(), 0);
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [session.state]);

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      if (session.state === "CONFIRM_CLOSE") onCancelClose();
      else onRequestClose();
      return;
    }
    if (event.key !== "Tab" || !dialogRef.current) return;
    const focusable = Array.from(
      dialogRef.current.querySelectorAll<HTMLElement>(focusableSelector),
    );
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  const selectedAssets = session.selectedAssetIds
    .map((id) => session.assets.find((asset) => asset.id === id))
    .filter((asset): asset is QuickCreateMediaAsset => Boolean(asset));

  return createPortal(
    <div className="fixed inset-0 z-[100] bg-[#18181B]/50 backdrop-blur-[2px] sm:grid sm:place-items-center sm:p-4 lg:p-6">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-create-title"
        aria-describedby="quick-create-description"
        onKeyDown={handleKeyDown}
        tabIndex={-1}
        className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#FAF9F7] text-[#18181B] shadow-[0_24px_80px_rgba(24,24,27,0.22)] outline-none sm:h-[min(88dvh,780px)] sm:max-w-[1160px] sm:rounded-[20px] sm:border sm:border-[rgba(24,24,27,0.1)]"
      >
        {session.state === "CONFIRM_CLOSE" ? (
          <div className="flex min-h-[420px] flex-col items-center justify-center px-6 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-[#f0e4f3] text-[#75479a]">
              <WandSparkles size={21} />
            </span>
            <h2
              id="quick-create-title"
              className="mt-5 text-2xl font-semibold tracking-[-.04em]"
            >
              Leave this post unfinished?
            </h2>
            <p
              id="quick-create-description"
              className="mt-2 max-w-sm text-sm leading-6 text-[#746d74]"
            >
              Your prompt and selected images will be discarded.
            </p>
            <div className="mt-7 flex flex-wrap justify-center gap-2">
              <button
                ref={cancelCloseRef}
                type="button"
                onClick={onCancelClose}
                className="inline-flex h-11 items-center justify-center rounded-full bg-[#171716] px-5 text-sm font-semibold text-white transition hover:bg-[#353531] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5c35] focus-visible:ring-offset-2"
              >
                Keep working
              </button>
              <Button type="button" variant="outline" onClick={onDiscard}>
                Discard post
              </Button>
            </div>
          </div>
        ) : session.state === "PLANNING" || session.state === "GENERATING" ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <header className="flex shrink-0 items-start justify-between gap-4 px-5 pb-4 pt-6 sm:px-8">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#8b5a9f]">
                  Master Creator
                </p>
                <h1
                  id="quick-create-title"
                  className="mt-2 text-3xl font-semibold tracking-[-.05em]"
                >
                  Creating your{" "}
                  {session.format === "REEL"
                    ? "Reel"
                    : session.format === "SLIDESHOW"
                      ? "TikTok slideshow"
                      : session.format === "CAROUSEL"
                        ? "carousel"
                        : "Instagram post"}
                </h1>
                <p
                  id="quick-create-description"
                  className="mt-1 text-sm text-[#756d75]"
                >
                  {session.state === "GENERATING"
                    ? "We’ll let you know in Notifications as soon as it’s ready."
                    : "We’re preparing everything needed to create your post."}
                </p>
              </div>
              <button
                type="button"
                onClick={
                  session.state === "GENERATING"
                    ? onContinueInBackground
                    : onRequestClose
                }
                className="grid size-10 shrink-0 place-items-center rounded-full bg-[#eee9e3]"
                aria-label="Close Quick Create"
              >
                <X size={18} />
              </button>
            </header>
            <div className="grid min-h-0 flex-1 overflow-y-auto px-5 pb-6 sm:px-8 lg:grid-cols-2 lg:items-center lg:gap-10">
              <div className="py-6 lg:py-0">
                <span className="grid size-12 place-items-center rounded-2xl bg-[#eadcf0] text-[#75479a]">
                  <WandSparkles size={22} />
                </span>
                <h2 className="mt-5 max-w-sm text-3xl font-semibold leading-9 tracking-[-.045em]">
                  BrandForge is turning your idea into a finished post.
                </h2>
                <p className="mt-3 max-w-md text-sm leading-6 text-[#746d74]">
                  {session.state === "GENERATING"
                    ? "You don’t need to wait here. You can close this tab or continue working elsewhere in BrandForge—we’ll add a notification when your post is ready."
                    : "We’re finalising the creative plan before generation begins."}
                </p>
                {session.state === "GENERATING" && (
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-6"
                    onClick={onContinueInBackground}
                  >
                    Continue working
                  </Button>
                )}
              </div>
              <aside className="border-t border-[#e6dfda] py-6 lg:border-l lg:border-t-0 lg:pl-10">
                <InstagramPostMockup session={session} state="CREATING" />
              </aside>
            </div>
          </div>
        ) : session.state === "PLAN_READY" && session.proposal ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <header className="flex shrink-0 items-start justify-between gap-4 px-5 pb-4 pt-6 sm:px-8">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#8b5a9f]">
                  BrandForge recommends
                </p>
                <h1
                  id="quick-create-title"
                  className="mt-2 text-3xl font-semibold tracking-[-.05em]"
                >
                  {session.proposal.format === "SLIDESHOW"
                    ? "TikTok slideshow"
                    : `Instagram ${
                        session.proposal.format === "REEL"
                          ? "Reel"
                          : session.proposal.format === "CAROUSEL"
                            ? "carousel"
                            : "portrait image"
                      }`}
                </h1>
                <p
                  id="quick-create-description"
                  className="mt-1 text-sm text-[#756d75]"
                >
                  Review the direction before BrandForge creates anything.
                </p>
              </div>
              <button
                type="button"
                onClick={onRequestClose}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-[#eee9e3]"
                aria-label="Close Quick Create"
              >
                <X size={18} />
              </button>
            </header>
            <div className="grid min-h-0 flex-1 overflow-y-auto px-5 pb-6 sm:px-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(300px,.8fr)] lg:gap-8">
              <div>
                {session.proposal.concepts &&
                  session.proposal.concepts.length > 1 && (
                    <div className="mb-5">
                      <ConceptPreviewCards
                        concepts={session.proposal.concepts}
                        selectedConceptId={session.proposal.selectedConceptId}
                        onSelect={(conceptId) =>
                          dispatch({ type: "SELECT_CONCEPT", conceptId })
                        }
                      />
                    </div>
                  )}
                <dl className="grid gap-5 rounded-[24px] bg-white p-5 shadow-[0_12px_34px_rgba(53,39,55,.06)] sm:p-6">
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-[.14em] text-[#918891]">
                      Angle
                    </dt>
                    <dd className="mt-1.5 text-sm font-semibold leading-6">
                      {session.proposal.creativeAngle}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] font-bold uppercase tracking-[.14em] text-[#918891]">
                      Headline direction
                    </dt>
                    <dd className="mt-1.5 text-xl font-semibold tracking-[-.025em]">
                      “{session.proposal.headlineDirection}”
                    </dd>
                  </div>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-[.14em] text-[#918891]">
                        Call to action
                      </dt>
                      <dd className="mt-1.5 text-sm font-semibold">
                        {session.proposal.callToAction}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] font-bold uppercase tracking-[.14em] text-[#918891]">
                        Approval
                      </dt>
                      <dd className="mt-1.5 text-sm font-semibold">
                        {session.proposal.approvalRequired
                          ? "Review required"
                          : "Normal workspace flow"}
                      </dd>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-3 border-t border-[#eee8ea] pt-5">
                    <div>
                      <p className="text-sm font-semibold">BrandForge Design</p>
                      <p className="mt-0.5 text-xs text-[#807880]">
                        Reliable branded design using approved media.
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff0eb] px-3 py-2 text-sm font-bold text-[#9d402a]">
                      <Coins size={15} />
                      {session.proposal.estimatedCredits} credits
                    </span>
                  </div>
                </dl>
                {session.proposal.missingMediaRecommendation && (
                  <div className="mt-3 rounded-2xl bg-[#fff8e9] p-4 text-sm leading-6 text-[#765c25]">
                    {session.proposal.missingMediaRecommendation}
                  </div>
                )}
                {session.proposal.warnings.map((warning) => (
                  <div
                    key={warning}
                    className="mt-3 flex gap-2 rounded-2xl bg-[#fff0eb] p-4 text-sm text-[#8b3b27]"
                  >
                    <AlertTriangle size={17} className="mt-0.5 shrink-0" />
                    {warning}
                  </div>
                ))}
              </div>
              <aside className="mt-5 lg:mt-0">
                <div className="overflow-hidden rounded-[24px] bg-[#2d2730] p-4 text-white">
                  {session.proposal.selectedAssetIds[0] &&
                  session.assets.find(
                    (asset) =>
                      asset.id === session.proposal?.selectedAssetIds[0],
                  ) ? (
                    <div className="relative aspect-[4/5] overflow-hidden rounded-[18px]">
                      <Image
                        src={
                          session.assets.find(
                            (asset) =>
                              asset.id ===
                              session.proposal?.selectedAssetIds[0],
                          )!.url
                        }
                        alt="Selected image for the proposed post"
                        fill
                        unoptimized
                        sizes="360px"
                        className="object-cover opacity-75"
                      />
                      <div className="absolute inset-x-5 bottom-5 rounded-2xl bg-[#241f26]/88 p-4 backdrop-blur">
                        <p className="text-lg font-semibold leading-6">
                          {session.proposal.headlineDirection}
                        </p>
                        <p className="mt-2 text-xs font-bold uppercase tracking-wider text-[#f4cfff]">
                          {session.proposal.callToAction}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex aspect-[4/5] flex-col justify-end rounded-[18px] bg-[#75479a] p-6">
                      <Sparkles size={22} className="text-[#f5d6ff]" />
                      <p className="mt-5 text-3xl font-semibold leading-9 tracking-[-.045em]">
                        {session.proposal.headlineDirection}
                      </p>
                      <p className="mt-4 text-sm font-semibold text-white/75">
                        {session.proposal.callToAction}
                      </p>
                    </div>
                  )}
                </div>
                <p className="mt-3 flex items-center gap-1.5 text-xs text-[#716a72]">
                  <CheckCircle2 size={14} className="text-[#4e8a60]" />
                  Balance after creation:{" "}
                  {Math.max(
                    0,
                    session.proposal.currentBalance -
                      session.proposal.estimatedCredits,
                  )}{" "}
                  credits
                </p>
              </aside>
            </div>
            <footer className="shrink-0 border-t border-[#e6dfda] bg-[#fbf8f4]/95 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:flex sm:items-center sm:justify-between sm:px-8 sm:py-4">
              <button
                type="button"
                onClick={() => dispatch({ type: "BACK_TO_DESCRIBE" })}
                className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-[#645d65] sm:mb-0"
              >
                <ArrowLeft size={16} /> Change direction
              </button>
              <Button
                type="button"
                size="lg"
                disabled={
                  !resultsEnabled || session.proposal.warnings.length > 0
                }
                onClick={onConfirmGeneration}
              >
                <Sparkles size={17} /> Create my post
              </Button>
            </footer>
          </div>
        ) : session.state === "RESULT_READY" && session.result ? (
          <div className="flex min-h-0 flex-1 flex-col">
            <header className="flex shrink-0 items-start justify-between gap-4 px-5 pb-4 pt-6 sm:px-8">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#4f835e]">
                  Ready to review
                </p>
                <h1
                  id="quick-create-title"
                  className="mt-2 text-3xl font-semibold tracking-[-.05em]"
                >
                  Your post is ready
                </h1>
                <p
                  id="quick-create-description"
                  className="mt-1 text-sm text-[#756d75]"
                >
                  Review the creative and choose what happens next.
                </p>
              </div>
              <button
                type="button"
                onClick={onRequestClose}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-[#eee9e3]"
                aria-label="Close Quick Create"
              >
                <X size={18} />
              </button>
            </header>
            <div className="grid min-h-0 flex-1 overflow-y-auto px-5 pb-6 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(360px,.9fr)] lg:gap-8">
              <div className="mx-auto w-full max-w-[420px] lg:order-2">
                <InstagramPostMockup session={session} state="READY" />
                <p className="mt-3 text-center text-xs text-[#777078]">
                  Version {session.result.versionNumber} ·{" "}
                  {session.result.mediaType === "VIDEO"
                    ? "Instagram Reel"
                    : session.proposal?.format === "SLIDESHOW"
                      ? `${session.result.carouselSlideUrls?.length ?? 5}-slide TikTok slideshow`
                      : session.result.mediaType === "CAROUSEL"
                        ? `${session.result.carouselSlideUrls?.length ?? 5}-slide carousel`
                        : "Instagram portrait"}
                </p>
                {session.result.carouselSlides?.length ? (
                  <div className="mt-4 rounded-2xl bg-white p-4">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2 className="text-sm font-semibold">Slide sources</h2>
                        <p className="mt-0.5 text-xs text-[#777078]">
                          See what BrandForge used on every slide.
                        </p>
                      </div>
                      <a
                        href={`${createCreativeEditorLaunchHref({
                          source: "QUICK_CREATE",
                          projectId: session.result.projectId,
                          creativeVersionId: session.result.creativeVersionId,
                          returnPath: "/app",
                        })}#slide-sources`}
                        className="text-xs font-semibold text-[#75479a]"
                      >
                        Replace a source
                      </a>
                    </div>
                    <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
                      {session.result.carouselSlides.map((slide) => (
                        <span
                          key={slide.id}
                          className="shrink-0 rounded-full bg-[#f3edf5] px-3 py-1.5 text-[11px] font-semibold text-[#654674]"
                        >
                          {slide.slideNumber} · {sourceLabel(slide.sourceType)}
                        </span>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="mt-6 lg:order-1 lg:mt-0">
                <div className="rounded-[24px] bg-white p-5 sm:p-6">
                  <h2 className="text-xl font-semibold tracking-[-.03em]">
                    {session.result.headline}
                  </h2>
                  <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-[#5f585f]">
                    {session.result.caption}
                  </p>
                  {session.result.hashtags.length > 0 && (
                    <p className="mt-3 text-sm leading-6 text-[#75479a]">
                      {session.result.hashtags.join(" ")}
                    </p>
                  )}
                  <div className="mt-5 flex flex-wrap gap-2 border-t border-[#eee8ea] pt-5">
                    <a
                      href={createCreativeEditorLaunchHref({
                        source: "QUICK_CREATE",
                        projectId: session.result.projectId,
                        creativeVersionId: session.result.creativeVersionId,
                        returnPath: "/app",
                      })}
                      className="inline-flex h-10 items-center gap-2 rounded-full border border-[#d9d2d8] px-4 text-sm font-semibold"
                    >
                      Edit design <ExternalLink size={14} />
                    </a>
                    <a
                      href={`/app/projects/${session.result.projectId}/download`}
                      className="inline-flex h-10 items-center rounded-full border border-[#d9d2d8] px-4 text-sm font-semibold"
                    >
                      Download
                    </a>
                  </div>
                </div>
                {followUpEnabled && (
                  <div className="mt-4 rounded-[24px] bg-white p-5">
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-semibold">Quick changes</h3>
                        <p className="mt-1 text-xs leading-5 text-[#7b737b]">
                          BrandForge keeps the parts you already approved.
                        </p>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onRequestRevision({
                            kind: "REWRITE_COPY",
                            instructions:
                              "Rewrite the copy while preserving the message and brand voice.",
                          })
                        }
                        className="inline-flex h-10 items-center gap-2 rounded-full border border-[#d9d2d8] px-4 text-sm font-semibold transition hover:bg-[#f7f2f5]"
                      >
                        <Type size={14} /> Rewrite copy · 1 credit
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onRequestRevision({ kind: "ANOTHER_DESIGN" })
                        }
                        className="inline-flex h-10 items-center gap-2 rounded-full border border-[#d9d2d8] px-4 text-sm font-semibold transition hover:bg-[#f7f2f5]"
                      >
                        <RefreshCw size={14} /> Try another design
                      </button>
                      <button
                        type="button"
                        onClick={() => setImageChoicesOpen((open) => !open)}
                        className="inline-flex h-10 items-center gap-2 rounded-full border border-[#d9d2d8] px-4 text-sm font-semibold transition hover:bg-[#f7f2f5]"
                        aria-expanded={imageChoicesOpen}
                      >
                        <Images size={14} /> Change image
                      </button>
                    </div>
                    {imageChoicesOpen && (
                      <div className="mt-4">
                        {session.assets.length ? (
                          <div
                            className="flex gap-3 overflow-x-auto pb-2"
                            aria-label="Choose a replacement image"
                          >
                            {session.assets.map((asset) => {
                              const current =
                                asset.id === session.result?.sourceImageAssetId;
                              return (
                                <button
                                  key={asset.id}
                                  type="button"
                                  disabled={current}
                                  onClick={() => {
                                    setImageChoicesOpen(false);
                                    onRequestRevision({
                                      kind: "CHANGE_IMAGE",
                                      assetId: asset.id,
                                    });
                                  }}
                                  className="relative size-20 shrink-0 overflow-hidden rounded-2xl ring-2 ring-transparent focus-visible:ring-[#75479a] disabled:ring-[#75479a]"
                                  aria-label={
                                    current
                                      ? `${asset.label}, current image`
                                      : `Use ${asset.label}`
                                  }
                                >
                                  <Image
                                    src={asset.url}
                                    alt=""
                                    fill
                                    unoptimized
                                    sizes="80px"
                                    className="object-cover"
                                  />
                                  {current && (
                                    <span className="absolute inset-x-1 bottom-1 rounded-full bg-[#2d2730]/85 px-1 py-0.5 text-[9px] font-bold text-white">
                                      Current
                                    </span>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="rounded-xl bg-[#f6f1f4] p-3 text-xs text-[#716971]">
                            No alternative approved images are available.
                          </p>
                        )}
                      </div>
                    )}
                    <form
                      className="mt-4 flex gap-2 border-t border-[#eee8ea] pt-4"
                      onSubmit={(event) => {
                        event.preventDefault();
                        const command = followUpCommand.trim();
                        if (!command) return;
                        onRequestRevision({ kind: "FOLLOW_UP", command });
                        setFollowUpCommand("");
                      }}
                    >
                      <label
                        htmlFor="quick-create-follow-up"
                        className="sr-only"
                      >
                        Ask BrandForge to change something
                      </label>
                      <input
                        id="quick-create-follow-up"
                        value={followUpCommand}
                        onChange={(event) =>
                          setFollowUpCommand(event.target.value.slice(0, 300))
                        }
                        placeholder="Ask BrandForge to change something…"
                        className="h-11 min-w-0 flex-1 rounded-xl border border-[#d9d2d8] bg-white px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#75479a]"
                      />
                      <Button
                        type="submit"
                        className="size-11 px-0"
                        disabled={followUpCommand.trim().length < 3}
                        aria-label="Apply requested change"
                      >
                        <Send size={15} />
                      </Button>
                    </form>
                    <p className="mt-2 text-[11px] leading-4 text-[#817981]">
                      Try “Make the headline shorter”, “Use the second image”,
                      or “Change the CTA to Book now”.
                    </p>
                  </div>
                )}
                <div className="mt-4 rounded-[24px] bg-white p-5">
                  <label
                    htmlFor="quick-create-schedule"
                    className="text-sm font-semibold"
                  >
                    Schedule this post
                  </label>
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                    <input
                      id="quick-create-schedule"
                      type="datetime-local"
                      value={scheduleAt}
                      onChange={(event) => setScheduleAt(event.target.value)}
                      className="h-11 min-w-0 flex-1 rounded-xl border border-[#d9d2d8] bg-white px-3 text-sm"
                    />
                    <Button
                      type="button"
                      disabled={!scheduleAt}
                      onClick={() => onSchedule(scheduleAt)}
                    >
                      <CalendarClock size={15} /> Schedule
                    </Button>
                  </div>
                  {session.result.scheduledFor && (
                    <p className="mt-3 flex items-center gap-2 text-xs font-semibold text-[#3f7650]">
                      <CheckCircle2 size={14} />
                      Scheduled for{" "}
                      {new Date(session.result.scheduledFor).toLocaleString()}
                    </p>
                  )}
                  {session.resultActionError && (
                    <p className="mt-3 rounded-xl bg-[#fff0eb] p-3 text-xs text-[#963b25]">
                      {session.resultActionError}
                    </p>
                  )}
                </div>
              </div>
            </div>
            <footer className="shrink-0 border-t border-[#e6dfda] bg-[#fbf8f4]/95 px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:flex sm:items-center sm:justify-between sm:px-8 sm:py-4">
              <a
                href={`/app/projects/${session.result.projectId}`}
                className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-[#645d65] sm:mb-0"
              >
                Open full post <ExternalLink size={14} />
              </a>
              <Button type="button" size="lg" onClick={onSaveDraft}>
                Use this post · Save draft
              </Button>
            </footer>
          </div>
        ) : session.state === "ERROR" ? (
          <div className="flex min-h-[460px] flex-col items-center justify-center px-6 text-center">
            <span className="grid size-12 place-items-center rounded-2xl bg-[#fff0eb] text-[#a9432b]">
              <AlertTriangle size={21} />
            </span>
            <h1
              id="quick-create-title"
              className="mt-5 text-2xl font-semibold tracking-[-.04em]"
            >
              BrandForge couldn&apos;t {session.projectId ? "finish" : "plan"}{" "}
              this post
            </h1>
            <p
              id="quick-create-description"
              className="mt-2 max-w-md text-sm leading-6 text-[#746d74]"
            >
              {session.errorMessage ??
                "Your prompt and selected images are still here. Try again when you’re ready."}
            </p>
            <div className="mt-7 flex gap-2">
              <Button
                type="button"
                onClick={() => dispatch({ type: "BACK_TO_DESCRIBE" })}
              >
                Review post
              </Button>
              <Button type="button" variant="outline" onClick={onRequestClose}>
                Close
              </Button>
            </div>
          </div>
        ) : (
          <>
            <header className="shrink-0 border-b border-[rgba(24,24,27,0.09)] bg-[#FAF9F7] px-4 pb-3 pt-[max(0.875rem,env(safe-area-inset-top))] sm:px-6 sm:py-4">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-[#71717A]">
                    Quick create
                  </p>
                  <h1
                    id="quick-create-title"
                    className="mt-0.5 text-xl font-semibold tracking-[-0.025em] text-[#18181B] sm:text-2xl"
                  >
                    What should BrandForge create?
                  </h1>
                  <p
                    id="quick-create-description"
                    className="mt-0.5 hidden text-xs leading-5 text-[#71717A] sm:block sm:text-sm"
                  >
                    Describe what you want to promote. BrandForge shapes copy
                    and visuals around your brand.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onRequestClose}
                  className="grid size-9 shrink-0 place-items-center rounded-[10px] border border-[rgba(24,24,27,0.09)] bg-white text-[#52525B] transition hover:border-[rgba(24,24,27,0.18)] hover:text-[#18181B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA5837]"
                  aria-label="Close Quick Create"
                >
                  <X size={17} />
                </button>
              </div>
              <div
                className="mt-3 grid grid-cols-2 gap-1 rounded-[10px] bg-[#F3F1EC] p-1 lg:hidden"
                role="tablist"
                aria-label="Quick create view"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileTab === "COMPOSE"}
                  onClick={() => setMobileTab("COMPOSE")}
                  className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-[8px] text-xs font-semibold transition ${
                    mobileTab === "COMPOSE"
                      ? "bg-white text-[#18181B] shadow-xs"
                      : "text-[#71717A] hover:text-[#18181B]"
                  }`}
                >
                  <PenLine size={13} /> Compose
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mobileTab === "PREVIEW"}
                  onClick={() => setMobileTab("PREVIEW")}
                  className={`inline-flex h-8 items-center justify-center gap-1.5 rounded-[8px] text-xs font-semibold transition ${
                    mobileTab === "PREVIEW"
                      ? "bg-white text-[#18181B] shadow-xs"
                      : "text-[#71717A] hover:text-[#18181B]"
                  }`}
                >
                  <Eye size={13} /> Preview
                </button>
              </div>
            </header>

            <div className="min-h-0 flex-1 overflow-hidden lg:grid lg:grid-cols-[minmax(0,1.28fr)_minmax(340px,0.88fr)]">
              <div
                className={`h-full overflow-y-auto overscroll-contain px-4 py-4 sm:px-6 sm:py-5 ${
                  mobileTab === "COMPOSE" ? "block" : "hidden lg:block"
                }`}
              >
                <div className="space-y-6">
                  <section className="overflow-hidden rounded-[14px] border border-[rgba(24,24,27,0.12)] bg-white transition focus-within:border-[#EA5837] focus-within:ring-2 focus-within:ring-[#EA5837]/15">
                    <label htmlFor="quick-create-prompt" className="sr-only">
                      Describe the post you want BrandForge to create
                    </label>
                    <textarea
                      ref={promptRef}
                      id="quick-create-prompt"
                      maxLength={500}
                      value={session.prompt}
                      onChange={(event) =>
                        dispatch({
                          type: "SET_PROMPT",
                          prompt: event.target.value,
                        })
                      }
                      onKeyDown={(event) => {
                        if (
                          (event.metaKey || event.ctrlKey) &&
                          event.key === "Enter"
                        ) {
                          event.preventDefault();
                          if (
                            proposalEnabled &&
                            session.prompt.trim().length >= 3 &&
                            [
                              "AUTO",
                              "IMAGE",
                              "CAROUSEL",
                              "SLIDESHOW",
                              "REEL",
                            ].includes(session.format)
                          )
                            onCreatePost();
                        }
                      }}
                      placeholder="Promote our new summer menu and encourage weekend bookings."
                      className="min-h-[108px] w-full resize-none bg-transparent px-4 py-3.5 text-[15px] leading-6 text-[#18181B] outline-none placeholder:text-[#A1A1AA] sm:min-h-[120px] sm:px-5 sm:py-4"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[rgba(24,24,27,0.08)] bg-[#FAF9F7] px-3.5 py-2.5 sm:px-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            if (!session.mediaTrayOpen) onRetryMedia();
                            dispatch({ type: "TOGGLE_MEDIA_TRAY" });
                          }}
                          aria-expanded={session.mediaTrayOpen}
                          className={`inline-flex h-8 items-center gap-1.5 rounded-[8px] border px-2.5 text-xs font-medium transition ${
                            session.mediaTrayOpen
                              ? "border-[#EA5837]/30 bg-[#FFF3EF] text-[#EA5837]"
                              : "border-[rgba(24,24,27,0.1)] bg-white text-[#52525B] hover:border-[rgba(24,24,27,0.2)] hover:text-[#18181B]"
                          }`}
                        >
                          <Images size={14} /> Attach media
                          {selectedAssets.length > 0 &&
                            ` · ${selectedAssets.length}`}
                        </button>
                      </div>
                      <span className="text-[11px] tabular-nums text-[#71717A]">
                        {session.prompt.length}/500
                      </span>
                    </div>
                    {session.mediaTrayOpen && (
                      <QuickCreateMediaTray
                        workspaceId={session.workspaceId}
                        assets={session.assets}
                        recommendedAssetIds={session.recommendedAssetIds}
                        selectedAssetIds={session.selectedAssetIds}
                        status={session.mediaStatus}
                        error={session.mediaError}
                        onToggleAsset={(assetId) =>
                          dispatch({ type: "TOGGLE_ASSET", assetId })
                        }
                        onAssetUploaded={onAssetUploaded}
                        onUploadFailed={onUploadFailed}
                        onRetryMedia={onRetryMedia}
                      />
                    )}
                  </section>

                  {selectedAssets.length > 0 && (
                    <section
                      aria-label={`${selectedAssets.length} selected image${selectedAssets.length === 1 ? "" : "s"}`}
                    >
                      <div className="flex gap-2 overflow-x-auto pb-1">
                        {selectedAssets.map((asset) => (
                          <div
                            key={asset.id}
                            className="relative size-16 shrink-0 overflow-hidden rounded-xl border border-[rgba(24,24,27,0.1)] bg-[#F3F1EC]"
                          >
                            <Image
                              src={asset.url}
                              alt={asset.label}
                              fill
                              unoptimized
                              sizes="64px"
                              className="object-cover"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                dispatch({
                                  type: "TOGGLE_ASSET",
                                  assetId: asset.id,
                                })
                              }
                              className="absolute right-1 top-1 grid size-5 place-items-center rounded-full bg-[#18181B]/75 text-white"
                              aria-label={`Remove ${asset.label} from this post`}
                            >
                              <X size={11} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </section>
                  )}

                  <section aria-labelledby="preview-platform-heading">
                    <div className="flex items-center justify-between gap-3">
                      <h2
                        id="preview-platform-heading"
                        className="text-sm font-semibold text-[#18181B]"
                      >
                        Platform
                      </h2>
                      <span className="text-xs text-[#71717A]">
                        Shapes format & live preview
                      </span>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {previewPlatforms.map((platform) => {
                        const Icon = platform.icon;
                        const selected = previewPlatform === platform.id;
                        return (
                          <button
                            key={platform.id}
                            type="button"
                            aria-pressed={selected}
                            onClick={() => {
                              setPreviewPlatform(platform.id);
                              if (
                                platform.id === "TIKTOK" ||
                                platform.id === "INSTAGRAM"
                              ) {
                                dispatch({
                                  type: "SET_PLATFORM",
                                  platform: platform.id,
                                });
                              }
                            }}
                            className={`inline-flex h-10 items-center justify-center gap-2 rounded-[10px] border px-3 text-xs font-medium transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA5837] ${
                              selected
                                ? "border-[#18181B] bg-[#18181B] text-white"
                                : "border-[rgba(24,24,27,0.09)] bg-white text-[#52525B] hover:border-[rgba(24,24,27,0.2)] hover:text-[#18181B]"
                            }`}
                          >
                            <Icon
                              size={15}
                              className={
                                selected ? "text-[#EA5837]" : "text-[#71717A]"
                              }
                            />
                            {platform.label}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  <section aria-labelledby="quick-create-format-heading">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h2
                          id="quick-create-format-heading"
                          className="text-sm font-semibold text-[#18181B]"
                        >
                          Format
                        </h2>
                        <p className="mt-0.5 text-xs text-[#71717A]">
                          {previewPlatform === "TIKTOK"
                            ? "Slideshow is recommended for high-reach TikTok Photo Mode posts."
                            : "Auto chooses the strongest format for your prompt."}
                        </p>
                      </div>
                      <span className="shrink-0 rounded-lg border border-[rgba(24,24,27,0.09)] bg-[#F3F1EC] px-2.5 py-1 text-[11px] font-medium text-[#52525B]">
                        {previewFormatLabel(previewPlatform, session.format)}
                      </span>
                    </div>
                    <div className="mt-2.5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                      {formats
                        .filter((format) => format.id !== "UPLOAD_VIDEO")
                        .map((format) => {
                          const Icon = format.icon;
                          const selected = session.format === format.id;
                          return (
                            <button
                              key={format.id}
                              type="button"
                              aria-pressed={selected}
                              onClick={() => {
                                dispatch({
                                  type: "SET_FORMAT",
                                  format: format.id,
                                });
                                if (format.id === "SLIDESHOW") {
                                  setPreviewPlatform("TIKTOK");
                                }
                              }}
                              className={`group relative flex flex-col justify-between rounded-[12px] border p-3.5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA5837] ${
                                selected
                                  ? "border-[#18181B] bg-[#18181B] text-white"
                                  : "border-[rgba(24,24,27,0.09)] bg-white text-[#18181B] hover:border-[rgba(24,24,27,0.22)]"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`grid size-8 place-items-center rounded-[8px] ${
                                    selected
                                      ? "bg-white/12 text-[#FFF3EF]"
                                      : "bg-[#F3F1EC] text-[#52525B] group-hover:text-[#18181B]"
                                  }`}
                                >
                                  <Icon size={16} />
                                </span>
                                {selected && (
                                  <span className="size-2 rounded-full bg-[#EA5837]" />
                                )}
                              </div>
                              <div className="mt-3">
                                <span className="block text-[13px] font-semibold">
                                  {format.title}
                                </span>
                                <span
                                  className={`mt-0.5 block text-[11px] leading-4 ${
                                    selected
                                      ? "text-white/70"
                                      : "text-[#71717A]"
                                  }`}
                                >
                                  {format.detail}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                    </div>
                  </section>

                  {(session.format === "SLIDESHOW" ||
                    (previewPlatform === "TIKTOK" &&
                      session.format === "AUTO")) && (
                    <TikTokSlideshowTemplatePicker
                      selectedTemplateId={session.slideshowTemplateId}
                      selectedVisualMode={session.slideshowVisualMode}
                      onSelectTemplate={(templateId) =>
                        dispatch({
                          type: "SET_SLIDESHOW_TEMPLATE",
                          templateId,
                        })
                      }
                      onSelectVisualMode={(visualMode) =>
                        dispatch({
                          type: "SET_SLIDESHOW_VISUAL_MODE",
                          visualMode,
                        })
                      }
                    />
                  )}

                  {(session.format === "CAROUSEL" ||
                    session.format === "SLIDESHOW" ||
                    session.format === "AUTO" ||
                    isAdmin) && (
                    <section className="rounded-[12px] border border-[rgba(24,24,27,0.09)] bg-white">
                      <button
                        type="button"
                        aria-expanded={advancedOptionsOpen}
                        onClick={() =>
                          setAdvancedOptionsOpen((current) => !current)
                        }
                        className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition hover:bg-[#FAF9F7]"
                      >
                        <div className="flex items-center gap-2.5">
                          <SlidersHorizontal
                            size={15}
                            className="text-[#71717A]"
                          />
                          <div>
                            <p className="text-xs font-semibold text-[#18181B]">
                              Visual &amp; advanced options
                            </p>
                            <p className="text-[11px] text-[#71717A]">
                              Image source:{" "}
                              {
                                visualPreferenceOptions.find(
                                  (option) =>
                                    option.value ===
                                    session.visualPreferenceOverride,
                                )?.label
                              }
                            </p>
                          </div>
                        </div>
                        <ChevronDown
                          size={16}
                          className={`shrink-0 text-[#71717A] transition-transform ${
                            advancedOptionsOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>

                      {advancedOptionsOpen && (
                        <div className="space-y-4 border-t border-[rgba(24,24,27,0.08)] p-4">
                          {(session.format === "CAROUSEL" ||
                            session.format === "SLIDESHOW" ||
                            session.format === "AUTO") && (
                            <div aria-labelledby="image-source-heading">
                              <h2
                                id="image-source-heading"
                                className="text-xs font-semibold text-[#18181B]"
                              >
                                Image source
                              </h2>
                              <p className="mt-0.5 text-[11px] leading-4 text-[#71717A]">
                                Choose how BrandForge sources visuals. Genuine
                                evidence is always required for factual claims.
                              </p>
                              <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
                                {visualPreferenceOptions.map((option) => {
                                  const selected =
                                    session.visualPreferenceOverride ===
                                    option.value;
                                  return (
                                    <button
                                      key={option.value}
                                      type="button"
                                      aria-pressed={selected}
                                      onClick={() =>
                                        dispatch({
                                          type: "SET_VISUAL_PREFERENCE_OVERRIDE",
                                          preference: option.value,
                                        })
                                      }
                                      className={`rounded-[10px] border p-2.5 text-left transition ${
                                        selected
                                          ? "border-[#EA5837] bg-[#FFF3EF]"
                                          : "border-[rgba(24,24,27,0.09)] bg-[#FAF9F7] hover:border-[rgba(24,24,27,0.2)]"
                                      }`}
                                    >
                                      <span className="block text-xs font-semibold text-[#18181B]">
                                        {option.label}
                                        {option.value === "balanced"
                                          ? " · Recommended"
                                          : ""}
                                      </span>
                                      <span className="mt-0.5 block text-[11px] leading-4 text-[#71717A]">
                                        {option.detail}
                                      </span>
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {isAdmin && (
                            <div
                              aria-labelledby="admin-model-testing-heading"
                              className="rounded-[10px] border border-[rgba(24,24,27,0.09)] bg-[#FAF9F7] p-3.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <h2
                                  id="admin-model-testing-heading"
                                  className="text-xs font-semibold text-[#18181B]"
                                >
                                  Admin model override
                                </h2>
                                <span className="rounded-md bg-[#F3F1EC] px-2 py-0.5 text-[10px] font-medium text-[#52525B]">
                                  Admin only
                                </span>
                              </div>
                              <div className="mt-2.5 grid gap-3 sm:grid-cols-2">
                                <label className="grid gap-1 text-xs font-medium text-[#52525B]">
                                  Image model
                                  <select
                                    value={session.adminImageModel ?? "auto"}
                                    onChange={(event) =>
                                      dispatch({
                                        type: "SET_ADMIN_IMAGE_MODEL",
                                        model: event.target
                                          .value as AdminImageModelOption,
                                      })
                                    }
                                    className="h-9 rounded-[8px] border border-[rgba(24,24,27,0.12)] bg-white px-2.5 text-xs font-medium text-[#18181B] outline-none transition focus:border-[#EA5837]"
                                  >
                                    {ADMIN_IMAGE_MODEL_OPTIONS.map((option) => (
                                      <option
                                        key={option.value}
                                        value={option.value}
                                      >
                                        {option.label}
                                      </option>
                                    ))}
                                  </select>
                                </label>
                                {(session.format === "REEL" ||
                                  session.format === "AUTO") && (
                                  <label className="grid gap-1 text-xs font-medium text-[#52525B]">
                                    Video model (Reels)
                                    <select
                                      value={session.adminVideoModel ?? "auto"}
                                      onChange={(event) =>
                                        dispatch({
                                          type: "SET_ADMIN_VIDEO_MODEL",
                                          model: event.target
                                            .value as AdminVideoModelOption,
                                        })
                                      }
                                      className="h-9 rounded-[8px] border border-[rgba(24,24,27,0.12)] bg-white px-2.5 text-xs font-medium text-[#18181B] outline-none transition focus:border-[#EA5837]"
                                    >
                                      {ADMIN_VIDEO_MODEL_OPTIONS.map(
                                        (option) => (
                                          <option
                                            key={option.value}
                                            value={option.value}
                                          >
                                            {option.label}
                                          </option>
                                        ),
                                      )}
                                    </select>
                                  </label>
                                )}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </section>
                  )}
                </div>
              </div>

              <aside
                className={`h-full flex-col overflow-hidden bg-[#F3F1EC] px-4 py-4 lg:flex lg:border-l lg:border-[rgba(24,24,27,0.09)] lg:px-6 lg:py-5 ${
                  mobileTab === "PREVIEW" ? "flex" : "hidden"
                }`}
              >
                <div className="flex shrink-0 items-center justify-between gap-3 pb-3">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#71717A]">
                      Live preview
                    </p>
                    <p className="truncate text-sm font-semibold text-[#18181B]">
                      {
                        previewPlatforms.find(
                          (platform) => platform.id === previewPlatform,
                        )?.label
                      }{" "}
                      · {previewFormatLabel(previewPlatform, session.format)}
                    </p>
                  </div>
                  <span className="shrink-0 rounded-md border border-[rgba(24,24,27,0.09)] bg-white px-2.5 py-1 text-[11px] font-medium text-[#52525B]">
                    Draft
                  </span>
                </div>
                <div className="flex min-h-0 flex-1 items-center justify-center overflow-y-auto overscroll-contain py-1">
                  <SocialPreviewMockup
                    session={session}
                    state="DRAFT"
                    platform={previewPlatform}
                  />
                </div>
              </aside>
            </div>

            <footer className="shrink-0 border-t border-[rgba(24,24,27,0.09)] bg-[#FAF9F7] px-4 pb-[max(0.875rem,env(safe-area-inset-bottom))] pt-3 sm:flex sm:items-center sm:justify-between sm:px-6 sm:py-3.5">
              <div className="mb-2.5 flex items-center justify-between gap-3 sm:mb-0">
                <p className="text-xs text-[#71717A]">
                  {proposalEnabled
                    ? "Creates a draft for review before publishing."
                    : "Planning is not enabled for this workspace yet."}
                </p>
              </div>
              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:flex-nowrap">
                <a
                  href="/app/calendar?ownMedia=1"
                  className="inline-flex h-10 flex-1 items-center justify-center gap-1.5 rounded-[10px] border border-[rgba(24,24,27,0.12)] bg-white px-3.5 text-xs font-semibold text-[#52525B] transition hover:border-[rgba(24,24,27,0.22)] hover:text-[#18181B] sm:flex-initial"
                >
                  <Upload size={14} /> Post your own
                </a>
                <Button
                  type="button"
                  variant="outline"
                  disabled={
                    !proposalEnabled ||
                    session.prompt.trim().length < 3 ||
                    ![
                      "AUTO",
                      "IMAGE",
                      "CAROUSEL",
                      "SLIDESHOW",
                      "REEL",
                    ].includes(session.format)
                  }
                  onClick={() =>
                    onCreatePost({ compareThreeConcepts: true })
                  }
                  className="h-10 flex-1 rounded-[10px] border-[rgba(24,24,27,0.12)] bg-white px-3.5 text-xs font-semibold text-[#18181B] hover:bg-[#F3F1EC] sm:flex-initial"
                >
                  <LayoutGrid size={14} /> Compare 3 concepts
                </Button>
                <Button
                  type="button"
                  disabled={
                    !proposalEnabled ||
                    session.prompt.trim().length < 3 ||
                    ![
                      "AUTO",
                      "IMAGE",
                      "CAROUSEL",
                      "SLIDESHOW",
                      "REEL",
                    ].includes(session.format)
                  }
                  onClick={() => onCreatePost()}
                  aria-describedby="quick-create-planning-note"
                  className="h-10 w-full rounded-[10px] bg-[#EA5837] px-5 text-xs font-semibold text-white transition hover:bg-[#D44828] disabled:bg-[#EA5837]/40 sm:w-auto"
                >
                  Generate post
                </Button>
              </div>
              <span id="quick-create-planning-note" className="sr-only">
                Creates a reviewable draft using the selected format.
              </span>
            </footer>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

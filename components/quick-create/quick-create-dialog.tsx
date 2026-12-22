"use client";

import Image from "next/image";
import {
  AtSign,
  AlertTriangle,
  ArrowLeft,
  Bookmark,
  Camera,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  CheckCircle2,
  Coins,
  ExternalLink,
  Music2,
  Images,
  LayoutGrid,
  LoaderCircle,
  Heart,
  MessageCircle,
  MoreHorizontal,
  RectangleHorizontal,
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
    <div className="mx-auto flex w-full max-w-[330px] flex-col overflow-hidden rounded-[24px] border border-[#ddd7dc] bg-white shadow-[0_22px_65px_rgba(35,25,37,.15)]">
      <div className="flex items-center justify-between px-4 py-3">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-[#f6bd4b] via-[#e94d79] to-[#8157c8] p-[2px]">
            <ConnectedAccountAvatar
              accountName={session.brandIdentity?.instagramAccountName}
              metadata={
                session.brandIdentity?.profileImageUrl
                  ? { profileImageUrl: session.brandIdentity.profileImageUrl }
                  : undefined
              }
              fallback={brandInitial}
              className="grid size-full place-items-center rounded-full bg-white text-[10px] font-black text-[#6e426f]"
            />
          </span>
          <div>
            <p className="max-w-[210px] truncate text-xs font-bold text-[#242124]">
              {brandName}
            </p>
            <p className="text-[10px] text-[#777078]">Sponsored</p>
          </div>
        </div>
        <MoreHorizontal size={19} className="text-[#4b464b]" />
      </div>
      <div
        className={`relative overflow-hidden bg-gradient-to-br from-[#eadcf0] via-[#f6e8dd] to-[#d7c4df] ${isReel || isTikTokSlideshow ? "aspect-[9/16]" : "aspect-[4/5]"}`}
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
            sizes="410px"
            className={`object-cover ${state === "CREATING" ? "scale-[1.03] opacity-45 blur-[2px]" : ""}`}
          />
        ) : null}
        {!imageUrl && state !== "CREATING" && (
          <div className="absolute inset-0 flex flex-col justify-end p-7 text-[#352b38]">
            <Sparkles size={22} className="text-[#81529a]" />
            <p className="mt-4 text-3xl font-semibold leading-9 tracking-[-.05em]">
              {headline}
            </p>
          </div>
        )}
        {state === "CREATING" && (
          <div
            className="absolute inset-0 grid place-items-center bg-[#2a242b]/22 p-8 text-center text-white backdrop-blur-[2px]"
            role="status"
            aria-live="polite"
          >
            <div>
              <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-white/95 text-[#75479a] shadow-lg">
                <LoaderCircle
                  size={23}
                  className="animate-spin motion-reduce:animate-none"
                />
              </span>
              <p className="mt-4 text-base font-bold">Creating your post…</p>
              <p className="mt-1 text-xs text-white/80">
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
              className="absolute left-3 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white backdrop-blur"
              aria-label="Previous carousel slide"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              type="button"
              onClick={() =>
                setActiveSlide((activeSlide + 1) % carouselSlideUrls.length)
              }
              className="absolute right-3 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-white backdrop-blur"
              aria-label="Next carousel slide"
            >
              <ChevronRight size={18} />
            </button>
            <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-bold text-white">
              {activeSlide + 1}/{carouselSlideUrls.length}
            </span>
          </>
        )}
        {state === "DRAFT" && (isCarousel || isReel) && (
          <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-[10px] font-bold text-white">
            {isReel ? "Reel · 9:16" : "Carousel · 5 slides"}
          </span>
        )}
      </div>
      <div className="px-4 pb-3 pt-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Heart size={21} />
            <MessageCircle size={20} />
            <Send size={19} />
          </div>
          <Bookmark size={20} />
        </div>
        <div className="mt-3 max-h-24 overflow-y-auto overscroll-contain pr-1">
          <p className="whitespace-pre-wrap text-xs leading-5 text-[#4e484e]">
            <strong className="font-bold text-[#292529]">{brandName}</strong>{" "}
            {caption}
          </p>
          {state === "READY" && session.result?.hashtags.length ? (
            <p className="mt-1 text-xs leading-5 text-[#5a628d]">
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
}: {
  session: QuickCreateSession;
  state: "DRAFT" | "CREATING" | "READY";
  aspectClass: string;
  alt: string;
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
    "Your post will appear here";

  return (
    <div
      className={`relative overflow-hidden bg-gradient-to-br from-[#eadcf0] via-[#f6e8dd] to-[#d7c4df] ${aspectClass}`}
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
          sizes="410px"
          className={`object-cover ${state === "CREATING" ? "scale-[1.03] opacity-45 blur-[2px]" : ""}`}
        />
      ) : null}
      {!imageUrl && state !== "CREATING" && (
        <div className="absolute inset-0 flex flex-col justify-end bg-[#201a1d]/10 p-7 text-[#352b38]">
          <Sparkles size={22} className="text-[#81529a]" />
          <p className="mt-4 text-3xl font-semibold leading-9 tracking-[-.05em]">
            {headline}
          </p>
        </div>
      )}
      {state === "CREATING" && (
        <div className="absolute inset-0 grid place-items-center bg-[#2a242b]/22 p-8 text-center text-white backdrop-blur-[2px]">
          <div>
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-white/95 text-[#75479a] shadow-lg">
              <LoaderCircle
                size={20}
                className="animate-spin motion-reduce:animate-none"
              />
            </span>
            <p className="mt-3 text-sm font-bold">Creating your post…</p>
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
    <div className="mx-auto w-full max-w-[330px] overflow-hidden rounded-2xl border border-[#d8dde6] bg-white shadow-[0_22px_65px_rgba(35,25,37,.15)]">
      <div className="flex items-center gap-2.5 px-4 pb-2 pt-3">
        <ConnectedAccountAvatar
          accountName={session.brandIdentity?.instagramAccountName}
          metadata={
            session.brandIdentity?.profileImageUrl
              ? { profileImageUrl: session.brandIdentity.profileImageUrl }
              : undefined
          }
          fallback={brandInitial}
          className="grid size-9 place-items-center rounded-full bg-[#1877f2] text-[11px] font-black text-white"
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold text-[#242526]">
            {brandName}
          </p>
          <p className="text-[10px] text-[#65676b]">Sponsored · 🌐</p>
        </div>
        <MoreHorizontal size={19} className="text-[#65676b]" />
      </div>
      <div className="px-4 pb-3 text-xs leading-5 text-[#242526]">
        {caption || "Your promotion will appear here."}
      </div>
      <MockupArtwork
        session={session}
        state={state}
        aspectClass="aspect-[4/5]"
        alt={`${brandName} Facebook post`}
      />
      <div className="px-4 py-3 text-[#65676b]">
        <div className="flex items-center justify-between border-b border-[#e4e6eb] pb-2 text-[10px]">
          <span className="inline-flex items-center gap-1">
            <span className="grid size-4 place-items-center rounded-full bg-[#1877f2] text-[9px] text-white">
              ♥
            </span>{" "}
            You and others
          </span>
          <span>12 comments · 4 shares</span>
        </div>
        <div className="mt-2 grid grid-cols-3 text-center text-xs font-semibold">
          <span className="inline-flex items-center justify-center gap-1">
            <ThumbsUp size={15} /> Like
          </span>
          <span className="inline-flex items-center justify-center gap-1">
            <MessageCircle size={15} /> Comment
          </span>
          <span className="inline-flex items-center justify-center gap-1">
            <Share2 size={15} /> Share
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

  return (
    <div className="mx-auto w-full max-w-[300px] overflow-hidden rounded-[22px] border border-[#302b30] bg-[#121112] shadow-[0_22px_65px_rgba(35,25,37,.22)]">
      <div className="relative">
        <MockupArtwork
          session={session}
          state={state}
          aspectClass="aspect-[9/16]"
          alt={`${brandName} TikTok post`}
        />
        <div className="absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/45 to-transparent px-4 py-3 text-[10px] font-bold text-white">
          <span>Following</span>
          <span className="rounded-full border border-white/70 px-2 py-0.5">
            For You
          </span>
        </div>
        <div className="absolute bottom-4 left-4 right-14 text-white drop-shadow-[0_1px_3px_rgba(0,0,0,.7)]">
          <p className="text-xs font-bold">
            @{brandName.replaceAll(/\s+/g, "").toLocaleLowerCase()}
          </p>
          <p className="mt-1 line-clamp-3 text-[11px] leading-4">
            {caption || "Your video caption will appear here."}
          </p>
          <p className="mt-2 text-[10px]">♫ Original sound · {brandName}</p>
        </div>
        <div className="absolute bottom-4 right-3 flex flex-col items-center gap-4 text-white drop-shadow-[0_1px_3px_rgba(0,0,0,.7)]">
          <ConnectedAccountAvatar
            accountName={session.brandIdentity?.instagramAccountName}
            metadata={
              session.brandIdentity?.profileImageUrl
                ? { profileImageUrl: session.brandIdentity.profileImageUrl }
                : undefined
            }
            fallback={brandInitial}
            className="grid size-8 place-items-center rounded-full border-2 border-white bg-[#1d1a1f] text-[10px] font-black"
          />
          <span className="grid justify-items-center gap-0.5">
            <Heart size={21} fill="currentColor" />
            <small className="text-[9px]">1.2K</small>
          </span>
          <span className="grid justify-items-center gap-0.5">
            <MessageCircle size={21} fill="currentColor" />
            <small className="text-[9px]">48</small>
          </span>
          <span className="grid justify-items-center gap-0.5">
            <Bookmark size={20} fill="currentColor" />
            <small className="text-[9px]">Save</small>
          </span>
          <Send size={21} fill="currentColor" />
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
    <div className="mx-auto w-full max-w-[330px] overflow-hidden rounded-2xl border border-[#dfe3e6] bg-white p-4 shadow-[0_22px_65px_rgba(35,25,37,.15)]">
      <div className="flex gap-3">
        <ConnectedAccountAvatar
          accountName={session.brandIdentity?.instagramAccountName}
          metadata={
            session.brandIdentity?.profileImageUrl
              ? { profileImageUrl: session.brandIdentity.profileImageUrl }
              : undefined
          }
          fallback={brandInitial}
          className="grid size-10 shrink-0 place-items-center rounded-full bg-[#171717] text-xs font-black text-white"
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1 text-xs">
            <p className="truncate font-bold text-[#0f1419]">{brandName}</p>
            <span className="truncate text-[#536471]">
              @{brandName.replaceAll(/\s+/g, "").toLocaleLowerCase()} · now
            </span>
            <MoreHorizontal
              size={16}
              className="ml-auto shrink-0 text-[#536471]"
            />
          </div>
          <p className="mt-2 line-clamp-4 text-xs leading-5 text-[#0f1419]">
            {caption || "Your post copy will appear here."}
          </p>
          <div className="mt-3 overflow-hidden rounded-xl border border-[#cfd9de]">
            <MockupArtwork
              session={session}
              state={state}
              aspectClass="aspect-[16/9]"
              alt={`${brandName} X post`}
            />
          </div>
          <div className="mt-3 flex items-center justify-between pr-4 text-[#536471]">
            <MessageCircle size={17} />
            <Repeat2 size={17} />
            <Heart size={17} />
            <Share2 size={17} />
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
    <div className="fixed inset-0 z-[100] bg-[#1b171b]/55 sm:grid sm:place-items-center sm:p-5">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="quick-create-title"
        aria-describedby="quick-create-description"
        onKeyDown={handleKeyDown}
        tabIndex={-1}
        className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#fbf8f4] text-[#262126] shadow-[0_32px_100px_rgba(21,14,23,.30)] outline-none sm:h-auto sm:max-h-[calc(100dvh-2.5rem)] sm:max-w-[1240px] sm:rounded-[30px]"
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
            <header className="flex shrink-0 items-start justify-between gap-4 px-4 pb-3 pt-[max(1rem,env(safe-area-inset-top))] sm:px-7 sm:pb-4 sm:pt-6">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#9a623d]">
                  Quick Create
                </p>
                <h1
                  id="quick-create-title"
                  className="mt-1.5 text-2xl font-semibold tracking-[-.045em] sm:text-3xl"
                >
                  What should BrandForge create?
                </h1>
                <p
                  id="quick-create-description"
                  className="mt-1 max-w-2xl text-xs leading-5 text-[#777078] sm:text-sm"
                >
                  Describe what you want to promote. BrandForge will shape the
                  post around your business.
                </p>
              </div>
              <button
                type="button"
                onClick={onRequestClose}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-[#eee9e3] text-[#4f484f] transition hover:bg-[#e4ddd6] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff5c35]"
                aria-label="Close Quick Create"
              >
                <X size={18} />
              </button>
            </header>

            <div className="grid min-h-0 flex-1 overflow-y-auto overscroll-contain lg:grid-cols-2">
              <div className="px-4 sm:px-7 lg:pb-7">
                <section className="overflow-hidden rounded-[22px] bg-white shadow-[0_12px_35px_rgba(59,45,60,.07)] ring-1 ring-[#e9e2e5]">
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
                    className="min-h-36 w-full resize-none bg-transparent px-5 py-5 text-base leading-7 outline-none placeholder:text-[#aaa2aa] sm:min-h-40 sm:px-6 sm:text-lg"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#eee8ea] bg-[#fdfbfc] px-3 py-3 sm:px-4">
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (!session.mediaTrayOpen) onRetryMedia();
                          dispatch({ type: "TOGGLE_MEDIA_TRAY" });
                        }}
                        aria-expanded={session.mediaTrayOpen}
                        className={`inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition ${
                          session.mediaTrayOpen
                            ? "bg-[#eadff0] text-[#653b7e]"
                            : "bg-[#f2efeb] text-[#514b51] hover:bg-[#e9e4df]"
                        }`}
                      >
                        <Images size={15} /> Attach
                        {selectedAssets.length > 0 &&
                          ` · ${selectedAssets.length}`}
                      </button>
                    </div>
                    <span className="text-[11px] text-[#8a828a]">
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
                    className="mt-4"
                    aria-label={`${selectedAssets.length} selected image${selectedAssets.length === 1 ? "" : "s"}`}
                  >
                    <div className="flex gap-2 overflow-x-auto pb-2">
                      {selectedAssets.map((asset) => (
                        <div
                          key={asset.id}
                          className="relative size-20 shrink-0 overflow-hidden rounded-2xl bg-[#e9e2e7]"
                        >
                          <Image
                            src={asset.url}
                            alt={asset.label}
                            fill
                            unoptimized
                            sizes="80px"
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
                            className="absolute right-1 top-1 grid size-6 place-items-center rounded-full bg-black/65 text-white"
                            aria-label={`Remove ${asset.label} from this post`}
                          >
                            <X size={13} />
                          </button>
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <section
                  className="pb-6 pt-6"
                  aria-labelledby="preview-platform-heading"
                >
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <h2
                        id="preview-platform-heading"
                        className="text-sm font-semibold"
                      >
                        Preview on
                      </h2>
                      <p className="mt-0.5 text-xs text-[#817981]">
                        See how this creative will feel in each social feed.
                      </p>
                    </div>
                    <span className="text-[11px] font-semibold text-[#817981]">
                      Mockup only
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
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
                          className={`inline-flex h-11 items-center justify-center gap-2 rounded-xl px-3 text-xs font-semibold ring-1 transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff5c35] ${
                            selected
                              ? "bg-[#2a242b] text-white ring-[#2a242b]"
                              : "bg-white text-[#4e464e] ring-[#e6dfe3] hover:bg-[#faf7fa]"
                          }`}
                        >
                          <Icon
                            size={16}
                            className={
                              selected ? "text-[#f3c9ff]" : "text-[#81529a]"
                            }
                          />
                          {platform.label}
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section className="pb-6">
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold">Format</h2>
                      <p className="mt-0.5 text-xs text-[#817981]">
                        {previewPlatform === "TIKTOK"
                          ? "Slideshow is recommended for high-reach TikTok Photo Mode posts."
                          : "Auto is recommended for most posts."}
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#756d75]">
                      {
                        previewPlatforms.find(
                          (platform) => platform.id === previewPlatform,
                        )?.label
                      }{" "}
                      · {previewFormatLabel(previewPlatform, session.format)}
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
                    {formats.map((format) => {
                      const Icon = format.icon;
                      const selected = session.format === format.id;
                      const available = [
                        "AUTO",
                        "IMAGE",
                        "CAROUSEL",
                        "SLIDESHOW",
                        "REEL",
                      ].includes(format.id);
                      return (
                        <button
                          key={format.id}
                          type="button"
                          aria-pressed={selected}
                          disabled={!available}
                          onClick={() => {
                            dispatch({
                              type: "SET_FORMAT",
                              format: format.id,
                            });
                            if (format.id === "SLIDESHOW") {
                              setPreviewPlatform("TIKTOK");
                            }
                          }}
                          className={`relative min-h-28 rounded-2xl px-3 py-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff5c35] disabled:cursor-not-allowed disabled:opacity-50 ${
                            selected
                              ? "bg-[#2a242b] text-white shadow-[0_9px_24px_rgba(42,36,43,.16)]"
                              : "bg-white text-[#373137] ring-1 ring-[#e6dfe3] hover:bg-[#faf7fa]"
                          }`}
                        >
                          <Icon
                            size={17}
                            className={
                              selected ? "text-[#f3c9ff]" : "text-[#81529a]"
                            }
                          />
                          <span className="mt-3 block text-sm font-semibold">
                            {format.title}
                          </span>
                          {!available && (
                            <span className="absolute right-2 top-2 rounded-full bg-[#eee9ed] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#746c75]">
                              Later
                            </span>
                          )}
                          <span
                            className={`mt-1 block text-[11px] leading-4 ${
                              selected ? "text-white/65" : "text-[#837b83]"
                            }`}
                          >
                            {format.detail}
                          </span>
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
                  session.format === "AUTO") && (
                  <section
                    className="pb-6"
                    aria-labelledby="image-source-heading"
                  >
                    <div>
                      <h2
                        id="image-source-heading"
                        className="text-sm font-semibold"
                      >
                        Image source
                      </h2>
                      <p className="mt-0.5 text-xs leading-5 text-[#817981]">
                        Choose how BrandForge should source slideshow visuals.
                        Genuine evidence is always required for factual product
                        or result claims.
                      </p>
                    </div>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      {visualPreferenceOptions.map((option) => {
                        const selected =
                          session.visualPreferenceOverride === option.value;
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
                            className={`rounded-2xl p-3 text-left ring-1 transition ${
                              selected
                                ? "bg-[#f0e5f4] ring-[#8b5a9f]"
                                : "bg-white ring-[#e6dfe3] hover:bg-[#faf7fa]"
                            }`}
                          >
                            <span className="block text-xs font-semibold">
                              {option.label}
                              {option.value === "balanced"
                                ? " · Recommended"
                                : ""}
                            </span>
                            <span className="mt-1 block text-[11px] leading-4 text-[#777078]">
                              {option.detail}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}
                {isAdmin && (
                  <section
                    className="pb-6"
                    aria-labelledby="admin-model-testing-heading"
                  >
                    <div className="rounded-2xl border border-[#dfd8e6] bg-[#faf8fc] p-4">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <p className="text-[10px] font-bold uppercase tracking-[.14em] text-[#75479a]">
                            Admin model testing
                          </p>
                          <h2
                            id="admin-model-testing-heading"
                            className="mt-0.5 text-xs font-semibold text-[#262126]"
                          >
                            Override image or video generation model
                          </h2>
                        </div>
                        <span className="rounded-full bg-[#efe7f6] px-2.5 py-0.5 text-[10px] font-semibold text-[#6c3f90]">
                          Admin only
                        </span>
                      </div>
                      <div className="mt-3 grid gap-3 sm:grid-cols-2">
                        <label className="grid gap-1 text-xs font-semibold text-[#4e464e]">
                          Image model
                          <select
                            value={session.adminImageModel ?? "auto"}
                            onChange={(event) =>
                              dispatch({
                                type: "SET_ADMIN_IMAGE_MODEL",
                                model: event.target.value as AdminImageModelOption,
                              })
                            }
                            className="h-9 rounded-xl border border-[#dcd4e2] bg-white px-2.5 text-xs font-medium text-[#262126] outline-none transition focus:border-[#8b5a9f]"
                          >
                            {ADMIN_IMAGE_MODEL_OPTIONS.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </label>
                        {(session.format === "REEL" ||
                          session.format === "AUTO") && (
                          <label className="grid gap-1 text-xs font-semibold text-[#4e464e]">
                            Video model (Reels)
                            <select
                              value={session.adminVideoModel ?? "auto"}
                              onChange={(event) =>
                                dispatch({
                                  type: "SET_ADMIN_VIDEO_MODEL",
                                  model: event.target.value as AdminVideoModelOption,
                                })
                              }
                              className="h-9 rounded-xl border border-[#dcd4e2] bg-white px-2.5 text-xs font-medium text-[#262126] outline-none transition focus:border-[#8b5a9f]"
                            >
                              {ADMIN_VIDEO_MODEL_OPTIONS.map((option) => (
                                <option key={option.value} value={option.value}>
                                  {option.label}
                                </option>
                              ))}
                            </select>
                          </label>
                        )}
                      </div>
                    </div>
                  </section>
                )}
              </div>
              <aside className="border-t border-[#e6dfda] bg-[#f4efec] px-5 py-7 lg:border-l lg:border-t-0 lg:px-7">
                <div className="lg:sticky lg:top-7">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[#8b5a9f]">
                        Live preview
                      </p>
                      <p className="mt-1 text-sm font-semibold">
                        {
                          previewPlatforms.find(
                            (platform) => platform.id === previewPlatform,
                          )?.label
                        }{" "}
                        · {previewFormatLabel(previewPlatform, session.format)}
                      </p>
                    </div>
                    <span className="rounded-full bg-white px-3 py-1 text-[10px] font-bold text-[#766e76] shadow-sm">
                      Draft
                    </span>
                  </div>
                  <SocialPreviewMockup
                    session={session}
                    state="DRAFT"
                    platform={previewPlatform}
                  />
                </div>
              </aside>
            </div>

            <footer className="shrink-0 border-t border-[#e6dfda] bg-[#fbf8f4]/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:flex sm:items-center sm:justify-between sm:px-7 sm:py-4">
              <p className="mb-3 text-xs leading-5 text-[#777078] sm:mb-0">
                {proposalEnabled
                  ? "Your post will be created as a draft for review."
                  : "Planning is not enabled for this workspace yet."}
              </p>
              <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
                <a
                  href="/app/calendar?ownMedia=1"
                  className="inline-flex h-11 items-center justify-center rounded-full border border-[#d8d0d8] bg-white px-4 text-sm font-semibold text-[#4f4550] hover:bg-[#f8f3f8]"
                >
                  <Upload size={16} /> Post your own
                </a>
                <Button
                  type="button"
                  size="lg"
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
                  className="w-full sm:w-auto"
                >
                  <LayoutGrid size={17} /> Compare 3 concepts
                </Button>
                <Button
                  type="button"
                  size="lg"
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
                  className="w-full sm:w-auto"
                >
                  <Sparkles size={17} /> Generate post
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

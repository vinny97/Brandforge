"use client";

import Image from "next/image";
import {
  Images,
  LayoutGrid,
  RectangleHorizontal,
  Sparkles,
  Upload,
  Video,
  WandSparkles,
  X,
} from "lucide-react";
import { type Dispatch, type KeyboardEvent, useEffect, useRef } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { QuickCreateMediaTray } from "./quick-create-media-tray";
import type { QuickCreateAction } from "./quick-create-reducer";
import type {
  QuickCreateFormat,
  QuickCreateMediaAsset,
  QuickCreateSession,
} from "./quick-create-types";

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

const focusableSelector =
  'button:not([disabled]), [href], input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function QuickCreateDialog({
  session,
  dispatch,
  onRequestClose,
  onDiscard,
  onCancelClose,
  onRetryMedia,
  onAssetUploaded,
}: {
  session: QuickCreateSession;
  dispatch: Dispatch<QuickCreateAction>;
  onRequestClose: () => void;
  onDiscard: () => void;
  onCancelClose: () => void;
  onRetryMedia: () => void;
  onAssetUploaded: (asset: QuickCreateMediaAsset) => void;
}) {
  const dialogRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const cancelCloseRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const target =
      session.state === "CONFIRM_CLOSE"
        ? cancelCloseRef.current
        : promptRef.current;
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
        className="flex h-[100dvh] w-full flex-col overflow-hidden bg-[#fbf8f4] text-[#262126] shadow-[0_32px_100px_rgba(21,14,23,.30)] outline-none sm:h-auto sm:max-h-[calc(100dvh-2.5rem)] sm:max-w-[960px] sm:rounded-[30px]"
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

            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              <div className="px-4 sm:px-7">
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
                      )
                        event.preventDefault();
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

                <section className="pb-6 pt-6">
                  <div className="flex items-end justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-semibold">Format</h2>
                      <p className="mt-0.5 text-xs text-[#817981]">
                        Auto is recommended for most posts.
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#756d75]">
                      Instagram · Portrait 4:5
                    </span>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
                    {formats.map((format) => {
                      const Icon = format.icon;
                      const selected = session.format === format.id;
                      return (
                        <button
                          key={format.id}
                          type="button"
                          aria-pressed={selected}
                          onClick={() =>
                            dispatch({
                              type: "SET_FORMAT",
                              format: format.id,
                            })
                          }
                          className={`min-h-28 rounded-2xl px-3 py-3 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff5c35] ${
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
              </div>
            </div>

            <footer className="shrink-0 border-t border-[#e6dfda] bg-[#fbf8f4]/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur sm:flex sm:items-center sm:justify-between sm:px-7 sm:py-4">
              <p className="mb-3 text-xs leading-5 text-[#777078] sm:mb-0">
                Planning and generation are added in the next rollout phase.
              </p>
              <Button
                type="button"
                size="lg"
                disabled
                aria-describedby="quick-create-planning-note"
                className="w-full sm:w-auto"
              >
                <Sparkles size={17} /> Plan my post
              </Button>
              <span id="quick-create-planning-note" className="sr-only">
                Planning is not enabled in this release.
              </span>
            </footer>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}

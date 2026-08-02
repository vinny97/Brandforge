"use client";

import { ImagePlus, LoaderCircle, Upload, Video, X } from "lucide-react";
import { useRouter } from "next/navigation";
import {
  type FormEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { createPortal } from "react-dom";

import {
  completeOwnMediaPost,
  discardOwnMediaUpload,
  prepareOwnMediaUpload,
} from "@/app/actions/own-media";
import { Button } from "@/components/ui/button";
import { getUserErrorMessage } from "@/lib/errors/get-user-error-message";
import { toast, toastError } from "@/lib/notifications/toast";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";

type OwnMediaIntent = "DRAFT" | "SCHEDULE" | "PUBLISH_NOW";
const subscribeToClient = () => () => undefined;

function mediaMimeType(file: File) {
  if (file.type) return file.type;
  const extension = file.name.split(".").pop()?.toLowerCase();
  return (
    {
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
      mp4: "video/mp4",
      webm: "video/webm",
      mov: "video/quicktime",
    }[extension ?? ""] ?? ""
  );
}

export function OwnMediaDialog({
  brands,
  calendarPath,
  initialOpen = false,
}: {
  brands: Array<{ id: string; name: string }>;
  calendarPath: string;
  initialOpen?: boolean;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDivElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const mounted = useSyncExternalStore(
    subscribeToClient,
    () => true,
    () => false,
  );
  const [open, setOpen] = useState(initialOpen);
  const [file, setFile] = useState<File | null>(null);
  const previewUrl = useMemo(
    () => (file ? URL.createObjectURL(file) : null),
    [file],
  );
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.setTimeout(() => dialogRef.current?.focus(), 0);
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  function close() {
    if (busy) return;
    setOpen(false);
    setError(null);
    if (initialOpen) router.replace(calendarPath, { scroll: false });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !formRef.current) return;
    const submitter = (event.nativeEvent as SubmitEvent)
      .submitter as HTMLButtonElement | null;
    const intent = (submitter?.value || "DRAFT") as OwnMediaIntent;
    const form = new FormData(formRef.current);
    if (!file) {
      setError("Choose a photo or video to upload.");
      return;
    }
    if (intent === "SCHEDULE" && !String(form.get("scheduledFor") ?? "")) {
      setError("Choose a date and time to schedule this post.");
      return;
    }
    setBusy(true);
    setError(null);
    const mimeType = mediaMimeType(file);
    let preparedUpload: {
      assetId: string;
      bucket: string;
      path: string;
      token: string;
    } | null = null;
    let safeActionError: string | null = null;
    try {
      setProgress("Preparing secure upload…");
      const preparation = await prepareOwnMediaUpload({
        brandId: String(form.get("brandId") ?? ""),
        fileName: file.name,
        mimeType,
        size: file.size,
      });
      if (!preparation.ok) {
        safeActionError = preparation.error;
        throw new Error(preparation.error);
      }
      const prepared = preparation.upload;
      preparedUpload = prepared;
      setProgress("Uploading your media…");
      const uploaded = await createSupabaseBrowserClient()
        .storage.from(prepared.bucket)
        .uploadToSignedUrl(prepared.path, prepared.token, file, {
          contentType: mimeType,
          cacheControl: "31536000",
        });
      if (uploaded.error)
        throw new Error("The media upload failed. Try again.");
      setProgress(
        intent === "SCHEDULE"
          ? "Adding it to your calendar…"
          : intent === "PUBLISH_NOW"
            ? "Preparing to publish…"
            : "Saving your draft…",
      );
      const completed = await completeOwnMediaPost({
        assetId: prepared.assetId,
        brandId: String(form.get("brandId") ?? ""),
        platform: String(form.get("platform") ?? "INSTAGRAM") as
          | "INSTAGRAM"
          | "TIKTOK",
        title: String(form.get("title") ?? ""),
        caption: String(form.get("caption") ?? ""),
        hashtags: String(form.get("hashtags") ?? ""),
        scheduledFor: String(form.get("scheduledFor") ?? "") || undefined,
        intent,
      });
      if (!completed.ok) {
        safeActionError = completed.error;
        throw new Error(completed.error);
      }
      toast.success(
        intent === "SCHEDULE"
          ? "Post added to your calendar."
          : intent === "PUBLISH_NOW"
            ? "Your post is publishing."
            : "Draft saved.",
        { id: "own-media-created" },
      );
      setOpen(false);
      setFile(null);
      formRef.current?.reset();
      const separator = calendarPath.includes("?") ? "&" : "?";
      router.replace(`${calendarPath}${separator}ownPost=created`, {
        scroll: false,
      });
      router.refresh();
    } catch (submitError) {
      if (preparedUpload)
        await discardOwnMediaUpload({
          assetId: preparedUpload.assetId,
          brandId: String(form.get("brandId") ?? ""),
        }).catch(() => undefined);
      const message = safeActionError ?? getUserErrorMessage(submitError);
      setError(message);
      if (safeActionError)
        toast.error(safeActionError, { id: "error:own-media-upload" });
      else toastError(submitError, "own-media-upload");
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  const trigger = (
    <button
      type="button"
      onClick={() => {
        if (!brands.length) {
          toast.error("Set up a brand before uploading media.");
          return;
        }
        setOpen(true);
      }}
      className="rounded-full border border-[#dedbd4] px-4 py-2 text-sm font-semibold"
    >
      Post your own
    </button>
  );
  if (!mounted || !open) return trigger;

  return (
    <>
      {trigger}
      {createPortal(
        <div className="fixed inset-0 z-[110] bg-[#1b171b]/55 sm:grid sm:place-items-center sm:p-5">
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="own-media-title"
            aria-describedby="own-media-description"
            tabIndex={-1}
            onKeyDown={(event) => {
              if (event.key === "Escape") close();
            }}
            className="flex h-[100dvh] w-full max-w-4xl flex-col overflow-hidden bg-[#fbf8f4] text-[#262126] shadow-[0_32px_100px_rgba(21,14,23,.30)] outline-none sm:h-auto sm:max-h-[calc(100dvh-2.5rem)] sm:rounded-[30px]"
          >
            <header className="flex shrink-0 items-start justify-between gap-4 border-b border-[#e7e1dc] px-5 py-5 sm:px-8 sm:py-6">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[.18em] text-[#8b5a9f]">
                  Post your own
                </p>
                <h1
                  id="own-media-title"
                  className="mt-2 text-3xl font-semibold tracking-[-.05em]"
                >
                  Upload and schedule
                </h1>
                <p
                  id="own-media-description"
                  className="mt-1 max-w-xl text-sm leading-6 text-[#756d75]"
                >
                  Add finished media directly to your content calendar without
                  leaving this page.
                </p>
              </div>
              <button
                type="button"
                onClick={close}
                disabled={busy}
                aria-label="Close upload"
                className="grid size-11 shrink-0 place-items-center rounded-full bg-[#eee9e4] text-[#514b51] disabled:opacity-50"
              >
                <X size={20} />
              </button>
            </header>

            <form
              ref={formRef}
              onSubmit={submit}
              className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-8"
            >
              <div className="grid gap-6 lg:grid-cols-[.9fr_1.1fr]">
                <section className="grid content-start gap-5">
                  <label className="grid gap-2 text-sm font-semibold">
                    Brand
                    <select
                      name="brandId"
                      required
                      defaultValue={brands[0]?.id}
                      className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4 font-normal"
                    >
                      {brands.map((brand) => (
                        <option key={brand.id} value={brand.id}>
                          {brand.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-2 text-sm font-semibold">
                    Where are you posting?
                    <select
                      name="platform"
                      defaultValue="INSTAGRAM"
                      className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4 font-normal"
                    >
                      <option value="INSTAGRAM">Instagram</option>
                      <option value="TIKTOK">TikTok</option>
                    </select>
                  </label>
                  <label className="grid gap-2 text-sm font-semibold">
                    Photo or video
                    <span className="relative flex min-h-52 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-2xl border border-dashed border-[#cfc9d2] bg-white px-5 text-center text-sm font-normal text-[#77736b]">
                      {previewUrl && file ? (
                        mediaMimeType(file).startsWith("video/") ? (
                          <video
                            src={previewUrl}
                            muted
                            playsInline
                            className="absolute inset-0 size-full object-cover"
                          />
                        ) : (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={previewUrl}
                            alt="Selected upload preview"
                            className="absolute inset-0 size-full object-cover"
                          />
                        )
                      ) : (
                        <>
                          <span className="mb-3 flex gap-2 text-[#75479a]">
                            <ImagePlus size={23} /> <Video size={23} />
                          </span>
                          <strong className="text-[#383238]">
                            Choose your finished media
                          </strong>
                          <span className="mt-2 text-xs leading-5">
                            Images up to 12 MB · videos up to 100 MB
                          </span>
                        </>
                      )}
                      {file ? (
                        <span className="absolute inset-x-3 bottom-3 truncate rounded-full bg-black/70 px-3 py-2 text-xs font-semibold text-white">
                          {file.name}
                        </span>
                      ) : null}
                      <input
                        type="file"
                        required
                        disabled={busy}
                        accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,video/quicktime,.png,.jpg,.jpeg,.webp,.mp4,.webm,.mov"
                        onChange={(event) => {
                          setFile(event.target.files?.[0] ?? null);
                          setError(null);
                        }}
                        className="sr-only"
                      />
                    </span>
                  </label>
                </section>

                <section className="grid content-start gap-5">
                  <label className="grid gap-2 text-sm font-semibold">
                    Post title
                    <input
                      name="title"
                      maxLength={90}
                      placeholder="Summer launch Reel"
                      className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4 font-normal"
                    />
                  </label>
                  <label className="grid gap-2 text-sm font-semibold">
                    Caption
                    <textarea
                      name="caption"
                      required
                      maxLength={2200}
                      rows={6}
                      placeholder="Write the caption your audience will see…"
                      className="resize-none rounded-xl border border-[#d9d7d0] bg-white px-4 py-3 font-normal"
                    />
                  </label>
                  <label className="grid gap-2 text-sm font-semibold">
                    Hashtags
                    <span className="font-normal text-[#77736b]">Optional</span>
                    <input
                      name="hashtags"
                      maxLength={1000}
                      placeholder="#summer #newcollection"
                      className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4 font-normal"
                    />
                  </label>
                  <label className="grid gap-2 text-sm font-semibold">
                    Schedule for
                    <span className="font-normal text-[#77736b]">
                      Required only when scheduling
                    </span>
                    <input
                      type="datetime-local"
                      name="scheduledFor"
                      className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4 font-normal"
                    />
                  </label>
                </section>
              </div>

              {error ? (
                <p
                  role="alert"
                  className="mt-5 rounded-2xl bg-[#fff0eb] px-4 py-3 text-sm font-semibold text-[#a33f28]"
                >
                  {error}
                </p>
              ) : null}
              {progress ? (
                <p className="mt-5 flex items-center gap-2 text-sm font-semibold text-[#70438c]">
                  <LoaderCircle size={16} className="animate-spin" /> {progress}
                </p>
              ) : null}

              <footer className="mt-7 flex flex-col-reverse gap-2 border-t border-[#e7e1dc] pt-5 sm:flex-row sm:justify-end">
                <Button
                  type="submit"
                  name="intent"
                  value="DRAFT"
                  variant="outline"
                  disabled={busy}
                >
                  Save draft
                </Button>
                <Button
                  type="submit"
                  name="intent"
                  value="PUBLISH_NOW"
                  variant="outline"
                  disabled={busy}
                >
                  Publish now
                </Button>
                <Button
                  type="submit"
                  name="intent"
                  value="SCHEDULE"
                  disabled={busy}
                >
                  {busy ? (
                    <LoaderCircle size={16} className="animate-spin" />
                  ) : (
                    <Upload size={16} />
                  )}
                  Schedule post
                </Button>
              </footer>
            </form>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

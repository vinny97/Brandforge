"use client";

import {
  ArrowSquareOut,
  CheckCircle,
  Clock,
  ClockCounterClockwise,
} from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";
import type { ReadonlyCreativeEditorPayload } from "@/lib/creative-editor/fabric/types";

export function EditorVersionHistory({
  versions,
  busyVersionId,
  onUse,
  onRestore,
}: {
  versions: ReadonlyCreativeEditorPayload["versionHistory"];
  busyVersionId: string | null;
  onUse: (versionId: string) => void;
  onRestore: (versionId: string) => void;
}) {
  return (
    <section
      aria-labelledby="editor-version-history-heading"
      className="rounded-xl border border-[rgba(24,24,27,0.09)] bg-white p-3.5"
    >
      <div className="flex items-center gap-2 text-[#18181B]">
        <ClockCounterClockwise
          size={16}
          weight="regular"
          aria-hidden="true"
          className="text-[#52525B]"
        />
        <h2
          id="editor-version-history-heading"
          className="text-sm font-semibold tracking-[-0.01em]"
        >
          Version history
        </h2>
      </div>
      <div className="mt-3 space-y-2.5">
        {versions.map((version) => (
          <article
            key={version.id}
            className={`grid grid-cols-[56px_1fr] gap-3 rounded-xl border p-2.5 transition-colors ${
              version.current
                ? "border-[#EA5837]/25 bg-[#FFF3EF]/40"
                : "border-[rgba(24,24,27,0.09)] bg-[#FAF9F7]"
            }`}
          >
            {version.thumbnailUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={version.thumbnailUrl}
                alt=""
                className="size-14 rounded-lg border border-[rgba(24,24,27,0.09)] object-cover"
              />
            ) : (
              <div className="grid size-14 place-items-center rounded-lg border border-[rgba(24,24,27,0.09)] bg-[#F3F1EC] text-[#71717A]">
                <Clock size={18} weight="regular" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#18181B] tabular-nums">
                  Version {version.versionNumber}
                </p>
                {version.current ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#15803D]">
                    <CheckCircle size={13} weight="fill" /> Current
                  </span>
                ) : null}
              </div>
              <p className="mt-1 line-clamp-2 text-xs leading-4 text-[#52525B]">
                {version.summary}
              </p>
              <p className="mt-1 text-[11px] text-[#71717A] tabular-nums">
                {version.source} · {version.actorLabel} ·{" "}
                {new Date(version.createdAt).toLocaleString()} ·{" "}
                {version.qaStatus.replace("_", " ").toLowerCase()}
              </p>
              <div className="mt-2 flex flex-wrap gap-1">
                {version.thumbnailUrl ? (
                  <a
                    href={version.thumbnailUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-7 items-center gap-1 rounded-md px-2 text-[11px] font-medium text-[#52525B] transition-colors hover:bg-white hover:text-[#18181B]"
                  >
                    <ArrowSquareOut size={12} weight="regular" /> Open
                  </a>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 rounded-md px-2 text-[11px] font-medium text-[#18181B] hover:bg-white"
                  disabled={busyVersionId === version.id}
                  onClick={() => onRestore(version.id)}
                >
                  Make current draft
                </Button>
                {!version.current && version.qaStatus === "PASSED" ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 rounded-md px-2 text-[11px] font-medium text-[#D44828] hover:bg-[#FFF3EF]"
                    disabled={busyVersionId === version.id}
                    onClick={() => onUse(version.id)}
                  >
                    Use this version
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 rounded-md px-2 text-[11px] font-medium text-[#71717A]"
                  disabled
                >
                  Compare
                </Button>
              </div>
            </div>
          </article>
        ))}
        {!versions.length ? (
          <p className="text-xs text-[#71717A]">No saved versions yet.</p>
        ) : null}
      </div>
    </section>
  );
}

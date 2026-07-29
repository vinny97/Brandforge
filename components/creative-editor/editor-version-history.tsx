"use client";

import { CheckCircle2, Clock3, ExternalLink, History } from "lucide-react";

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
      className="rounded-2xl border border-[#e7e4dd] p-4"
    >
      <div className="flex items-center gap-2">
        <History size={16} aria-hidden="true" />
        <h2
          id="editor-version-history-heading"
          className="text-sm font-semibold"
        >
          Version history
        </h2>
      </div>
      <div className="mt-3 space-y-3">
        {versions.map((version) => (
          <article
            key={version.id}
            className="grid grid-cols-[64px_1fr] gap-3 rounded-xl bg-[#f7f5f0] p-2"
          >
            {version.thumbnailUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={version.thumbnailUrl}
                alt=""
                className="size-16 rounded-lg object-cover"
              />
            ) : (
              <div className="grid size-16 place-items-center rounded-lg bg-[#e8e5dd] text-[#77736b]">
                <Clock3 size={18} />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold">
                  Version {version.versionNumber}
                </p>
                {version.current ? (
                  <span className="flex items-center gap-1 text-[10px] font-bold text-[#347341]">
                    <CheckCircle2 size={12} /> Current
                  </span>
                ) : null}
              </div>
              <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-[#6f6b64]">
                {version.summary}
              </p>
              <p className="mt-1 text-[10px] text-[#8a867d]">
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
                    className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-[10px] font-bold"
                  >
                    <ExternalLink size={12} /> Open
                  </a>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="min-h-8 px-2 text-[10px]"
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
                    className="min-h-8 px-2 text-[10px]"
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
                  className="min-h-8 px-2 text-[10px]"
                  disabled
                >
                  Compare
                </Button>
              </div>
            </div>
          </article>
        ))}
        {!versions.length ? (
          <p className="text-xs text-[#77736b]">No saved versions yet.</p>
        ) : null}
      </div>
    </section>
  );
}

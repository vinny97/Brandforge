import Link from "next/link";
import { ArrowLeft, Layers3 } from "lucide-react";

import type { CreativeEditorEligibility } from "@/lib/creative-editor/eligibility";

const messages: Partial<Record<string, string>> = {
  EDITOR_DOCUMENT_MISSING:
    "This creative does not yet have a structured editing document.",
  EDITOR_SCHEMA_UNSUPPORTED:
    "This creative uses a document format that this editor cannot display.",
  EDITOR_TEMPLATE_NOT_QUALIFIED:
    "This design template has not yet been qualified for structured editing.",
  EDITOR_RENDERER_UNSUPPORTED: "This creative uses an older rendering format.",
  EDITOR_FONT_UNAVAILABLE:
    "A font required by this creative is not available in the editor.",
  EDITOR_ASSET_UNAVAILABLE:
    "A required image is not currently available for a safe preview.",
  EDITOR_LEGACY_CREATIVE:
    "The structured editor is not available for this creative.",
  EDITOR_NOT_AUTHORIZED: "This creative could not be opened.",
};

export function EditorFallback({
  eligibility,
  fallbackPath,
}: {
  eligibility: CreativeEditorEligibility;
  fallbackPath: string;
}) {
  return (
    <div className="grid min-h-[65dvh] place-items-center">
      <div className="max-w-lg rounded-3xl border border-[#dedbd3] bg-white p-8 text-center shadow-[0_18px_60px_rgba(24,24,22,.08)]">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-[#fff0eb] text-[#d84827]">
          <Layers3 size={22} />
        </span>
        <h1 className="mt-5 text-2xl font-semibold tracking-[-.04em]">
          Open in the project inspector
        </h1>
        <p className="mt-3 text-sm leading-6 text-[#6d6a63]">
          {messages[eligibility.reasonCode ?? ""] ??
            "This creative is not available in the structured editor."}
        </p>
        <Link
          href={fallbackPath}
          className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full bg-[#171716] px-5 text-sm font-semibold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5c35] focus-visible:ring-offset-2"
        >
          <ArrowLeft size={17} /> Return to project
        </Link>
      </div>
    </div>
  );
}

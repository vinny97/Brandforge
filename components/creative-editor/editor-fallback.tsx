import Link from "next/link";
import { ArrowLeft, Stack } from "@phosphor-icons/react/ssr";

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
    <div className="grid min-h-[65dvh] place-items-center bg-[#FAF9F7] p-4">
      <div className="max-w-md rounded-2xl border border-[rgba(24,24,27,0.09)] bg-white p-8 text-center shadow-sm">
        <span className="mx-auto grid size-12 place-items-center rounded-xl border border-[#EA5837]/20 bg-[#FFF3EF] text-[#EA5837]">
          <Stack size={22} weight="duotone" />
        </span>
        <h1 className="mt-5 text-xl font-semibold tracking-[-0.025em] text-[#18181B]">
          Open in the project inspector
        </h1>
        <p className="mt-2.5 text-sm leading-6 text-[#52525B]">
          {messages[eligibility.reasonCode ?? ""] ??
            "This creative is not available in the structured editor."}
        </p>
        <Link
          href={fallbackPath}
          className="mt-6 inline-flex min-h-10 items-center gap-2 rounded-lg bg-[#18181B] px-4 text-sm font-medium text-white transition-colors hover:bg-[#27272A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5837] focus-visible:ring-offset-2"
        >
          <ArrowLeft size={16} weight="regular" /> Return to project
        </Link>
      </div>
    </div>
  );
}

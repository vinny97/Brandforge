"use client";

import { useActionState, useEffect } from "react";
import { CheckCircle2, ExternalLink, Sparkles, XCircle } from "lucide-react";

import {
  reviewWebsiteFinding,
  type WebsiteFindingActionResult,
} from "@/app/actions/website-findings";
import { Card } from "@/components/ui/card";
import { toast } from "@/lib/notifications/toast";

export type WebsiteFinding = {
  id: string;
  field_type: string;
  value_json: unknown;
  source_url: string | null;
  supporting_text: string | null;
  confidence: string;
  confirmation_status: string;
  created_at: string;
};

function findingTitle(finding: WebsiteFinding) {
  const value =
    finding.value_json && typeof finding.value_json === "object"
      ? (finding.value_json as Record<string, unknown>)
      : {};
  if (typeof value.title === "string") return value.title;
  if (typeof value.name === "string") return value.name;
  if (typeof value.question === "string") return value.question;
  if (typeof value.quote === "string") return value.quote.slice(0, 100);
  if (typeof value.value === "string") return value.value.slice(0, 100);
  if (typeof value.description === "string")
    return value.description.slice(0, 100);
  return finding.field_type.replaceAll("_", " ");
}

function findingBody(finding: WebsiteFinding) {
  const value =
    finding.value_json && typeof finding.value_json === "object"
      ? (finding.value_json as Record<string, unknown>)
      : {};
  if (typeof value.answer === "string") return value.answer;
  if (typeof value.summary === "string") return value.summary;
  if (typeof value.description === "string") return value.description;
  if (typeof value.quote === "string") return value.quote;
  if (typeof value.value === "string") return value.value;
  return finding.supporting_text ?? "";
}

function labelForType(type: string) {
  return type.replaceAll("_", " ").toLowerCase();
}

function FindingCard({
  brandId,
  finding,
}: {
  brandId: string;
  finding: WebsiteFinding;
}) {
  const [state, action, pending] = useActionState(
    async (
      _prev: WebsiteFindingActionResult,
      formData: FormData,
    ): Promise<WebsiteFindingActionResult> => reviewWebsiteFinding(formData),
    {},
  );

  useEffect(() => {
    if (state.success) toast.success(state.success);
    if (state.error) toast.error(state.error);
  }, [state]);

  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="rounded-full bg-[#f0ecf5] px-2 py-0.5 text-[11px] font-bold uppercase tracking-[.08em] text-[#75479a]">
          {labelForType(finding.field_type)}
        </span>
        <span className="rounded-full bg-[#f7f4ef] px-2 py-0.5 text-[11px] font-bold text-[#6c6962]">
          {finding.confidence.toLowerCase()} confidence
        </span>
      </div>
      <h3 className="mt-3 text-base font-semibold tracking-[-.02em]">
        {findingTitle(finding)}
      </h3>
      {findingBody(finding) && (
        <p className="mt-2 text-sm leading-6 text-[#6c6962]">
          {findingBody(finding)}
        </p>
      )}
      {finding.source_url && (
        <a
          href={finding.source_url}
          target="_blank"
          rel="noreferrer"
          className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-[#75479a]"
        >
          Source page <ExternalLink size={12} />
        </a>
      )}
      <div className="mt-4 flex flex-wrap gap-2">
        <form action={action}>
          <input type="hidden" name="findingId" value={finding.id} />
          <input type="hidden" name="brandId" value={brandId} />
          <input type="hidden" name="decision" value="APPROVE" />
          <button
            disabled={pending}
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[#201f29] px-3 text-xs font-semibold text-white disabled:opacity-60"
          >
            <CheckCircle2 size={14} /> Confirm
          </button>
        </form>
        <form action={action}>
          <input type="hidden" name="findingId" value={finding.id} />
          <input type="hidden" name="brandId" value={brandId} />
          <input type="hidden" name="decision" value="REJECT" />
          <button
            disabled={pending}
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[#dedbe4] bg-white px-3 text-xs font-semibold text-[#625f58] disabled:opacity-60"
          >
            <XCircle size={14} /> Dismiss
          </button>
        </form>
      </div>
      <form action={action} className="mt-3 grid gap-2 sm:grid-cols-[1fr_auto]">
        <input type="hidden" name="findingId" value={finding.id} />
        <input type="hidden" name="brandId" value={brandId} />
        <input type="hidden" name="decision" value="EDIT" />
        <input
          name="editedValue"
          placeholder="Edit then confirm…"
          className="h-9 rounded-xl border border-[#dedbe4] px-3 text-sm"
        />
        <button
          disabled={pending}
          className="inline-flex h-9 items-center justify-center rounded-full border border-[#dedbe4] px-3 text-xs font-semibold text-[#3b3640] disabled:opacity-60"
        >
          Save edit
        </button>
      </form>
    </Card>
  );
}

export function WebsiteFindingsReview({
  brandId,
  findings,
}: {
  brandId: string;
  findings: WebsiteFinding[];
}) {
  if (!findings.length) return null;
  return (
    <section className="mt-8" aria-labelledby="website-findings-title">
      <div className="flex items-start gap-3">
        <div className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#eee7fa] text-[#75479a]">
          <Sparkles size={21} />
        </div>
        <div>
          <h2
            id="website-findings-title"
            className="text-2xl font-semibold tracking-[-.04em]"
          >
            New website findings to review
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-[#6c6962]">
            Deep scan results stay proposed until you confirm them. Confirmed
            business details are never replaced automatically.
          </p>
        </div>
        <span className="ml-auto rounded-full bg-[#fff5df] px-3 py-1 text-xs font-semibold text-[#8a641d]">
          {findings.length} pending
        </span>
      </div>
      <div className="mt-5 grid gap-4 lg:grid-cols-2">
        {findings.map((finding) => (
          <FindingCard key={finding.id} brandId={brandId} finding={finding} />
        ))}
      </div>
    </section>
  );
}

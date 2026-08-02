"use client";

import { useState, useTransition } from "react";
import { CheckCircle2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  confirmBusinessClassification,
  proposeBusinessClassification,
} from "@/app/actions/business-classification";
import {
  businessCharacteristics,
  businessModels,
  type BusinessClassification,
  type BusinessCharacteristic,
  type BusinessModel,
} from "@/lib/content-intelligence/types";
import type { BusinessStrategyPack } from "@/lib/content-intelligence/strategy-packs";

const label = (value: string) =>
  value
    .split("_")
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(" ");

export function BusinessClassificationCard({
  brandId,
  initialClassification,
  canEdit,
  strategyPack,
}: {
  brandId: string;
  initialClassification: BusinessClassification | null;
  canEdit: boolean;
  strategyPack: BusinessStrategyPack | null;
}) {
  const [classification, setClassification] = useState(initialClassification);
  const [businessModel, setBusinessModel] = useState<BusinessModel>(
    initialClassification?.businessModel ?? "other",
  );
  const [industry, setIndustry] = useState(
    initialClassification?.industry ?? "",
  );
  const [characteristics, setCharacteristics] = useState<
    BusinessCharacteristic[]
  >(initialClassification?.characteristics ?? []);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const propose = () =>
    startTransition(async () => {
      setError(null);
      try {
        const next = await proposeBusinessClassification(brandId);
        setClassification(next);
        setBusinessModel(next.businessModel);
        setIndustry(next.industry ?? "");
        setCharacteristics(next.characteristics);
      } catch {
        setError("We could not classify this business from its website yet.");
      }
    });

  const confirm = () =>
    startTransition(async () => {
      setError(null);
      try {
        const next = await confirmBusinessClassification({
          brandId,
          businessModel,
          industry: industry || null,
          characteristics,
        });
        setClassification(next);
      } catch {
        setError("We could not save this business classification.");
      }
    });

  const toggleCharacteristic = (value: BusinessCharacteristic) =>
    setCharacteristics((current) =>
      current.includes(value)
        ? current.filter((item) => item !== value)
        : [...current, value],
    );

  return (
    <section className="rounded-3xl border border-[#e2dfd7] bg-white p-6 shadow-[0_12px_45px_rgba(40,32,24,.05)]">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="eyebrow mb-2">Adaptive strategy</p>
          <h2 className="text-xl font-semibold tracking-[-.03em]">
            What kind of business are you?
          </h2>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-[#67625a]">
            BrandForge uses this to choose relevant content, evidence and
            visuals. You can change it at any time.
          </p>
        </div>
        {classification?.customerConfirmed && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#eaf6ee] px-3 py-1.5 text-xs font-semibold text-[#34704a]">
            <CheckCircle2 size={14} /> Confirmed
          </span>
        )}
      </div>

      {!classification ? (
        <div className="mt-5 rounded-2xl bg-[#f8f6f1] p-5">
          <p className="text-sm text-[#67625a]">
            Analyse your confirmed website pages to prepare a proposed content
            strategy.
          </p>
          <Button
            className="mt-4"
            disabled={!canEdit || isPending}
            onClick={propose}
          >
            <Sparkles size={16} />{" "}
            {isPending ? "Analysing…" : "Analyse business"}
          </Button>
        </div>
      ) : (
        <div className="mt-6 grid gap-5">
          <p className="rounded-2xl bg-[#f8f6f1] px-4 py-3 text-sm leading-6 text-[#5f5a52]">
            {classification.reasoningSummary}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="grid gap-2 text-sm font-semibold">
              Business model
              <select
                value={businessModel}
                disabled={!canEdit || isPending}
                onChange={(event) =>
                  setBusinessModel(event.target.value as BusinessModel)
                }
                className="h-11 rounded-xl border border-[#d9d7d0] bg-white px-3 text-sm font-normal"
              >
                {businessModels.map((model) => (
                  <option key={model} value={model}>
                    {label(model)}
                  </option>
                ))}
              </select>
            </label>
            <label className="grid gap-2 text-sm font-semibold">
              Industry
              <Input
                value={industry}
                disabled={!canEdit || isPending}
                placeholder="e.g. Software, plumbing, skincare"
                onChange={(event) => setIndustry(event.target.value)}
              />
            </label>
          </div>
          <div>
            <p className="text-sm font-semibold">Business characteristics</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {businessCharacteristics.map((item) => {
                const selected = characteristics.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    disabled={!canEdit || isPending}
                    onClick={() => toggleCharacteristic(item)}
                    className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${selected ? "border-[#8153b7] bg-[#f2eafa] text-[#5a2d92]" : "border-[#dedbd4] bg-white text-[#67625a]"}`}
                  >
                    {label(item)}
                  </button>
                );
              })}
            </div>
          </div>
          {classification.sourceEvidence.length > 0 && (
            <p className="text-xs leading-5 text-[#77736b]">
              Proposed from {classification.sourceEvidence.length} confirmed
              website page
              {classification.sourceEvidence.length === 1 ? "" : "s"}.
            </p>
          )}
          {strategyPack && (
            <div className="rounded-2xl border border-[#e6e0ed] bg-[#faf7fd] p-4">
              <p className="text-sm font-semibold">{strategyPack.label}</p>
              <p className="mt-1 text-sm leading-6 text-[#67625a]">
                {strategyPack.guidance}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {strategyPack.contentPillars.map((pillar) => (
                  <span
                    key={pillar}
                    className="rounded-full bg-white px-2.5 py-1 text-xs font-semibold text-[#6f4694]"
                  >
                    {pillar}
                  </span>
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-wrap gap-3">
            <Button disabled={!canEdit || isPending} onClick={confirm}>
              <CheckCircle2 size={16} />{" "}
              {classification.customerConfirmed
                ? "Save changes"
                : "Confirm strategy"}
            </Button>
            {!classification.customerConfirmed && (
              <Button
                variant="outline"
                disabled={!canEdit || isPending}
                onClick={propose}
              >
                Refresh proposal
              </Button>
            )}
          </div>
        </div>
      )}
      {error && <p className="mt-4 text-sm text-[#b54130]">{error}</p>}
    </section>
  );
}

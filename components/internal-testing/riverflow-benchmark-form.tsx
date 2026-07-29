"use client";

import { useMemo, useState } from "react";
import { useFormStatus } from "react-dom";
import { ImageIcon, LoaderCircle, Sparkles } from "lucide-react";

import type { AiImageReferenceRole } from "@/lib/ai-image/contracts";
import type { RiverflowModel } from "@/lib/ai-image/riverflow-models";
import { Button } from "@/components/ui/button";

export type RiverflowBenchmarkCapability = {
  model: RiverflowModel;
  label: string;
  resolutions: string[];
  aspectRatios: string[];
  maximumReferences: number;
  unavailableCode?: string;
};

export type RiverflowBenchmarkAsset = {
  id: string;
  label: string;
  detail: string;
  previewUrl: string | null;
};

const referenceRoles: Array<{
  value: AiImageReferenceRole;
  label: string;
}> = [
  { value: "AUTHENTIC_PRODUCT", label: "Authentic product" },
  { value: "LOGO", label: "Logo" },
  { value: "SCREENSHOT", label: "Screenshot" },
  { value: "LIFESTYLE_IMAGE", label: "Lifestyle image" },
  { value: "BRAND_REFERENCE", label: "Brand reference" },
  { value: "SUPPORTING_IMAGE", label: "Supporting image" },
];

function SubmitBenchmarkButton({ disabled }: { disabled: boolean }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={disabled || pending}>
      {pending ? (
        <>
          <LoaderCircle size={16} className="animate-spin" /> Queueing
          benchmark…
        </>
      ) : (
        <>
          <Sparkles size={16} /> Generate one candidate
        </>
      )}
    </Button>
  );
}

export function RiverflowBenchmarkForm({
  action,
  requestToken,
  capabilities,
  assets,
  initialRequest,
}: {
  action: (formData: FormData) => Promise<void>;
  requestToken: string;
  capabilities: RiverflowBenchmarkCapability[];
  assets: RiverflowBenchmarkAsset[];
  initialRequest?: string;
}) {
  const firstAvailable =
    capabilities.find((capability) => !capability.unavailableCode) ??
    capabilities[0];
  const [model, setModel] = useState<RiverflowModel>(firstAvailable.model);
  const [selectedAssets, setSelectedAssets] = useState<string[]>([]);
  const selectedCapability = useMemo(
    () => capabilities.find((capability) => capability.model === model)!,
    [capabilities, model],
  );
  const maximumReferences = selectedCapability.maximumReferences;
  const unavailable = Boolean(selectedCapability.unavailableCode);

  return (
    <form action={action} className="grid gap-6">
      <input type="hidden" name="requestToken" value={requestToken} />
      <section>
        <label
          htmlFor="riverflow-creative-request"
          className="text-sm font-semibold"
        >
          Creative request
        </label>
        <textarea
          id="riverflow-creative-request"
          name="creativeRequest"
          required
          minLength={3}
          maxLength={4000}
          rows={5}
          defaultValue={initialRequest}
          placeholder="Create a premium product image for the summer launch, keeping the packaging exactly as shown…"
          className="mt-2 w-full rounded-2xl border border-[#d9d4cc] bg-white p-4 text-sm leading-6"
        />
        <p className="mt-2 text-xs text-[#756f66]">
          Confirmed Brand Brain facts are added server-side. Full prompts are
          never written to logs.
        </p>
      </section>

      <div className="grid gap-4 sm:grid-cols-3">
        <label className="grid gap-2 text-sm font-semibold">
          Riverflow model
          <select
            name="model"
            value={model}
            onChange={(event) => setModel(event.target.value as RiverflowModel)}
            className="h-11 rounded-xl border border-[#d9d4cc] bg-white px-3 font-normal"
          >
            {capabilities.map((capability) => (
              <option key={capability.model} value={capability.model}>
                {capability.label}
                {capability.unavailableCode ? " · unavailable" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-2 text-sm font-semibold">
          Resolution
          <select
            key={`${model}-resolution`}
            name="resolution"
            required={selectedCapability.resolutions.length > 0}
            disabled={unavailable}
            className="h-11 rounded-xl border border-[#d9d4cc] bg-white px-3 font-normal disabled:bg-[#f2f0eb]"
          >
            {selectedCapability.resolutions.map((resolution) => (
              <option key={resolution} value={resolution}>
                {resolution}
              </option>
            ))}
          </select>
        </label>
        <label className="grid gap-2 text-sm font-semibold">
          Aspect ratio
          <select
            key={`${model}-aspect`}
            name="aspectRatio"
            disabled={unavailable}
            className="h-11 rounded-xl border border-[#d9d4cc] bg-white px-3 font-normal disabled:bg-[#f2f0eb]"
          >
            <option value="">Provider default</option>
            {selectedCapability.aspectRatios.map((aspectRatio) => (
              <option key={aspectRatio} value={aspectRatio}>
                {aspectRatio}
              </option>
            ))}
          </select>
        </label>
      </div>

      {unavailable && (
        <p className="rounded-xl bg-[#fff3ef] p-3 text-sm font-medium text-[#9b3f29]">
          Runtime capabilities are unavailable for this model. Generation stays
          blocked rather than guessing supported options.
        </p>
      )}

      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="font-semibold">Approved references</h3>
            <p className="mt-1 text-sm text-[#716b62]">
              Optional. Choose up to {maximumReferences} approved, ready-to-use
              assets and assign each one a role.
            </p>
          </div>
          <span className="rounded-full bg-[#f1eee8] px-3 py-1 text-xs font-semibold">
            {selectedAssets.length} / {maximumReferences} selected
          </span>
        </div>
        {assets.length ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {assets.map((asset) => {
              const selected = selectedAssets.includes(asset.id);
              const limitReached =
                !selected && selectedAssets.length >= maximumReferences;
              return (
                <div
                  key={asset.id}
                  className={`rounded-2xl border p-3 ${
                    selected
                      ? "border-[#c85b3d] bg-[#fff8f5]"
                      : "border-[#e1ddd5]"
                  }`}
                >
                  <label className="flex cursor-pointer items-start gap-3">
                    <input
                      type="checkbox"
                      name="referenceAssetId"
                      value={asset.id}
                      checked={selected}
                      disabled={unavailable || limitReached}
                      onChange={(event) =>
                        setSelectedAssets((current) =>
                          event.target.checked
                            ? [...current, asset.id]
                            : current.filter((id) => id !== asset.id),
                        )
                      }
                      className="mt-2 accent-[#c85b3d]"
                    />
                    {asset.previewUrl ? (
                      // Signed preview URLs are short-lived and never persisted.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={asset.previewUrl}
                        alt=""
                        className="size-16 rounded-xl bg-[#eeeae3] object-cover"
                      />
                    ) : (
                      <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-[#eeeae3] text-[#857f75]">
                        <ImageIcon size={20} />
                      </span>
                    )}
                    <span className="min-w-0 pt-1">
                      <strong className="block truncate text-sm">
                        {asset.label}
                      </strong>
                      <span className="mt-1 block text-xs text-[#756f66]">
                        {asset.detail}
                      </span>
                    </span>
                  </label>
                  <label className="mt-3 grid gap-1 text-xs font-semibold text-[#625d55]">
                    Reference role
                    <select
                      name={`referenceRole:${asset.id}`}
                      disabled={!selected}
                      defaultValue="BRAND_REFERENCE"
                      className="h-10 rounded-xl border border-[#d9d4cc] bg-white px-3 text-sm font-normal disabled:bg-[#f1eee8]"
                    >
                      {referenceRoles.map((role) => (
                        <option key={role.value} value={role.value}>
                          {role.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="mt-4 rounded-xl bg-[#f3f1ec] p-4 text-sm text-[#6d675e]">
            No approved READY_TO_USE assets are available. You can still run a
            text-to-image benchmark.
          </p>
        )}
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e4e0d8] pt-5">
        <p className="text-xs text-[#756f66]">
          One candidate · private output · no customer credits · publishing
          blocked
        </p>
        <SubmitBenchmarkButton disabled={unavailable} />
      </div>
    </form>
  );
}

"use client";

import { startTransition, useActionState, useRef, useState } from "react";
import {
  createSevenDayCampaignPreview,
  regenerateCampaignPreviewItem,
  recommendCampaignStrategy,
  removeCampaignPreviewItem,
  updateCampaignPreviewItem,
  type CampaignPreviewState,
  type CampaignRecommendationState,
} from "@/app/actions/campaign-creation";
import { activateCampaignPreview } from "@/app/actions/campaign-activation";
import type { CampaignPreviewItem } from "@/lib/campaigns/seven-day-preview";
import { formatInTimeZone } from "@/lib/content/scheduling";
import {
  CAMPAIGN_FORMATS,
  campaignFormatLabel,
  type CampaignFormat,
} from "@/lib/social/capability-types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

type Provider =
  | "INSTAGRAM"
  | "FACEBOOK"
  | "LINKEDIN"
  | "TWITTER"
  | "TIKTOK"
  | "YOUTUBE";

function displayCampaignFormat(value: string) {
  return CAMPAIGN_FORMATS.includes(value as CampaignFormat)
    ? campaignFormatLabel(value as CampaignFormat)
    : value.replaceAll("_", " ");
}

const channels: Array<{
  provider: Provider;
  name: string;
  description: string;
}> = [
  {
    provider: "INSTAGRAM",
    name: "Instagram",
    description: "Visual stories and product moments",
  },
  {
    provider: "FACEBOOK",
    name: "Facebook",
    description: "Community updates and reach",
  },
  {
    provider: "LINKEDIN",
    name: "LinkedIn",
    description: "Professional credibility",
  },
  {
    provider: "TWITTER",
    name: "X",
    description: "Fast ideas and conversation",
  },
  {
    provider: "TIKTOK",
    name: "TikTok",
    description: "Native short-form concepts",
  },
  {
    provider: "YOUTUBE",
    name: "YouTube",
    description: "Video-first storytelling",
  },
];

const initialState: CampaignRecommendationState = {};

export function CampaignCreationForm({
  activeProviders,
  initialBrief,
}: {
  activeProviders: Provider[];
  initialBrief?: {
    goal?: string;
    offer?: string;
    audience?: string;
    channels?: Provider[];
    opportunityId?: string;
  };
}) {
  const [state, action, pending] = useActionState(
    recommendCampaignStrategy,
    initialState,
  );
  const [selected, setSelected] = useState<Provider[]>(
    initialBrief?.channels?.length
      ? initialBrief.channels
      : activeProviders.length
        ? activeProviders
        : ["INSTAGRAM"],
  );
  const formRef = useRef<HTMLFormElement>(null);
  const [previewState, setPreviewState] = useState<CampaignPreviewState>({});
  const [previewPending, setPreviewPending] = useState(false);

  const toggle = (provider: Provider) => {
    setSelected((current) =>
      current.includes(provider)
        ? current.length === 1
          ? current
          : current.filter((item) => item !== provider)
        : [...current, provider],
    );
  };

  const buildPreview = () => {
    if (!formRef.current?.reportValidity()) return;
    setPreviewPending(true);
    startTransition(async () => {
      setPreviewState(
        await createSevenDayCampaignPreview(new FormData(formRef.current!)),
      );
      setPreviewPending(false);
    });
  };

  return (
    <form ref={formRef} action={action} className="grid gap-6">
      {initialBrief?.opportunityId && (
        <input
          type="hidden"
          name="opportunityId"
          value={initialBrief.opportunityId}
        />
      )}
      <Card className="p-5 sm:p-8">
        <div className="grid gap-6">
          <div>
            <p className="eyebrow mb-2">Campaign brief</p>
            <h2 className="text-2xl font-semibold tracking-[-.04em]">
              Start with the outcome you want.
            </h2>
          </div>
          <FormField label="What do you want to achieve?" htmlFor="goal">
            <Textarea
              id="goal"
              name="goal"
              required
              placeholder="Generate qualified trials for our new service"
              defaultValue={initialBrief?.goal}
              className="min-h-28"
            />
          </FormField>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="What are you promoting?" htmlFor="offer">
              <Textarea
                id="offer"
                name="offer"
                placeholder="A product, service, offer or event"
                defaultValue={initialBrief?.offer}
              />
            </FormField>
            <FormField label="Who is it for?" htmlFor="audience">
              <Textarea
                id="audience"
                name="audience"
                placeholder="Newly independent founders in London"
                defaultValue={initialBrief?.audience}
              />
            </FormField>
          </div>
        </div>
      </Card>

      <Card className="p-5 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-sm font-semibold">Recommended channels</p>
            <p className="mt-1 text-sm text-[#6c6962]">
              Connected channels are selected first. Choose the places this
              campaign should reach.
            </p>
          </div>
          <span className="rounded-full bg-[#f1efe9] px-3 py-1.5 text-xs font-semibold">
            {selected.length} selected
          </span>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {channels.map((channel) => {
            const checked = selected.includes(channel.provider);
            const connected = activeProviders.includes(channel.provider);
            return (
              <label
                key={channel.provider}
                className={`cursor-pointer rounded-xl border p-4 transition ${checked ? "border-[#171716] bg-[#f7f6f2]" : "border-[#e4e1d9] bg-white"}`}
              >
                <input
                  className="sr-only"
                  type="checkbox"
                  name="channel"
                  value={channel.provider}
                  checked={checked}
                  onChange={() => toggle(channel.provider)}
                />
                <span className="flex items-start justify-between gap-2">
                  <span>
                    <span className="block font-semibold">{channel.name}</span>
                    <span className="mt-1 block text-xs leading-5 text-[#6c6962]">
                      {channel.description}
                    </span>
                  </span>
                  {connected && (
                    <span className="rounded-full bg-[#e4f4e6] px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-[#286331]">
                      Connected
                    </span>
                  )}
                </span>
                {checked && (
                  <span className="mt-4 block">
                    <span className="mb-1 block text-xs font-semibold">
                      Publishing mode
                    </span>
                    <select
                      name={`mode_${channel.provider}`}
                      defaultValue={connected ? "AUTOPILOT" : "DRAFT"}
                      className="h-10 w-full rounded-lg border border-[#d9d7d0] bg-white px-3 text-sm"
                      onClick={(event) => event.stopPropagation()}
                    >
                      <option value="DRAFT">Draft only</option>
                      <option value="APPROVAL">Require approval</option>
                      <option value="AUTOPILOT">Autopilot</option>
                    </select>
                  </span>
                )}
              </label>
            );
          })}
        </div>
      </Card>

      <details className="rounded-2xl border border-[#e4e1d9] bg-white px-5 py-4 sm:px-8">
        <summary className="cursor-pointer text-sm font-semibold">
          Advanced options
        </summary>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <FormField label="Posts per channel each week" htmlFor="postsPerWeek">
            <select
              id="postsPerWeek"
              name="postsPerWeek"
              defaultValue="2"
              className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4"
            >
              <option value="1">1 post</option>
              <option value="2">2 posts</option>
              <option value="3">3 posts</option>
              <option value="5">5 posts</option>
              <option value="7">Daily</option>
            </select>
          </FormField>
          <FormField
            label="Monthly campaign credit cap"
            htmlFor="monthlyCreditCap"
            hint="Optional"
          >
            <Input
              id="monthlyCreditCap"
              name="monthlyCreditCap"
              type="number"
              min="0"
              placeholder="No cap"
            />
          </FormField>
        </div>
      </details>

      {state.error && (
        <p className="rounded-xl bg-[#fff0eb] px-4 py-3 text-sm font-medium text-[#a33b22]">
          {state.error}
        </p>
      )}
      <Button type="submit" size="lg" className="w-fit" disabled={pending}>
        {pending ? "Preparing strategy…" : "Prepare campaign strategy"}
      </Button>

      {state.result && <CampaignRecommendation result={state.result} />}
      {state.result && !previewState.preview && (
        <Button
          type="button"
          size="lg"
          className="w-fit"
          disabled={previewPending}
          onClick={buildPreview}
        >
          {previewPending ? "Building preview…" : "Build seven-day preview"}
        </Button>
      )}
      {previewState.error && (
        <p className="rounded-xl bg-[#fff0eb] px-4 py-3 text-sm font-medium text-[#a33b22]">
          {previewState.error}
        </p>
      )}
      {previewState.preview && (
        <CampaignPreview preview={previewState.preview} />
      )}
    </form>
  );
}

function CampaignRecommendation({
  result,
}: {
  result: Exclude<
    CampaignRecommendationState,
    { error?: string; result?: never }
  >["result"];
}) {
  return (
    <section className="grid gap-5" aria-live="polite">
      <Card className="p-5 sm:p-8">
        <p className="eyebrow mb-2">Recommended strategy</p>
        <h2 className="text-2xl font-semibold tracking-[-.04em]">
          {result.summary}
        </h2>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-[#6c6962]">
          {result.keyMessage}
        </p>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#6c6962]">
          {result.audienceStrategy}
        </p>
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        {result.channels.map((channel) => (
          <Card key={channel.provider} className="p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-semibold">
                {channel.provider === "TWITTER" ? "X" : channel.provider}
              </h3>
              <span className="rounded-full bg-[#f1efe9] px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide">
                {displayCampaignFormat(channel.format)}
              </span>
            </div>
            <Textarea
              aria-label={`${channel.provider} strategy`}
              defaultValue={channel.strategy}
              className="mt-4 min-h-24 text-sm"
            />
            <p className="mt-3 text-xs font-semibold text-[#6c6962]">
              Requested: {channel.requestedMode} · Effective:{" "}
              {channel.effectiveMode}
            </p>
            {channel.warning && (
              <p className="mt-3 rounded-lg bg-[#fff6dd] px-3 py-2 text-xs leading-5 text-[#735812]">
                {channel.warning}
              </p>
            )}
          </Card>
        ))}
      </div>
      <Card className="p-5 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow mb-2">Credit estimate</p>
            <h2 className="text-2xl font-semibold tracking-[-.04em]">
              {result.estimate.weeklyCredits} weekly ·{" "}
              {result.estimate.monthlyCredits} monthly credits
            </h2>
            <p className="mt-2 text-sm text-[#6c6962]">
              {result.estimate.currentBalance} credits available.{" "}
              {result.estimate.remainingAfterEstimate} would remain after one
              month at this pace.
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1.5 text-xs font-bold ${result.estimate.fitsBalance && result.estimate.fitsCampaignCap ? "bg-[#e4f4e6] text-[#286331]" : "bg-[#fff0eb] text-[#a33b22]"}`}
          >
            {result.estimate.fitsBalance && result.estimate.fitsCampaignCap
              ? "Within budget"
              : "Adjust campaign budget"}
          </span>
        </div>
        {result.estimate.unpricedChannels.length > 0 && (
          <p className="mt-4 text-xs leading-5 text-[#6c6962]">
            {result.estimate.unpricedChannels.join(", ")} uses a format that is
            planned but not yet priced for automated generation.
          </p>
        )}
      </Card>
      <p className="text-sm text-[#6c6962]">
        This prepares strategy only. The seven-day schedule and campaign
        activation follow in the next step; no media or publishing work has
        started.
      </p>
    </section>
  );
}

export function CampaignPreview({
  preview,
}: {
  preview: Exclude<
    CampaignPreviewState,
    { error?: string; preview?: never }
  >["preview"];
}) {
  const [items, setItems] = useState(preview.items);
  const [message, setMessage] = useState<string | null>(null);
  const [activationPending, setActivationPending] = useState(false);
  const [activated, setActivated] = useState(false);

  const replace = (next: CampaignPreviewItem) => {
    setItems((current) =>
      current.map((item) => (item.id === next.id ? next : item)),
    );
  };

  return (
    <section className="grid gap-5" aria-live="polite">
      <Card className="p-5 sm:p-8">
        <p className="eyebrow mb-2">Seven-day preview</p>
        <h2 className="text-2xl font-semibold tracking-[-.04em]">
          Review the plan before activation.
        </h2>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-[#6c6962]">
          Each item is planning metadata only. Editing, removing, or refreshing
          an item never generates final media or schedules a post.
        </p>
      </Card>
      {message && (
        <p className="rounded-xl bg-[#fff6dd] px-4 py-3 text-sm font-medium text-[#735812]">
          {message}
        </p>
      )}
      <div className="grid gap-4">
        {items.map((item) => (
          <PreviewItem
            key={`${item.id ?? item.sequenceNumber}:${item.topic}:${item.hook}:${item.copy}:${item.reason}`}
            item={item}
            timezone={preview.timezone}
            onSave={async (draft) => {
              const result = await updateCampaignPreviewItem({
                campaignId: preview.campaignId,
                itemId: draft.id!,
                topic: draft.topic,
                hook: draft.hook,
                copy: draft.copy,
                reason: draft.reason,
              });
              if (result.error) return setMessage(result.error);
              if (!result.item)
                return setMessage("We could not save that preview item.");
              replace(result.item);
              setMessage("Preview item saved.");
            }}
            onRegenerate={async () => {
              const result = await regenerateCampaignPreviewItem({
                campaignId: preview.campaignId,
                itemId: item.id!,
              });
              if (result.error) return setMessage(result.error);
              if (!result.item)
                return setMessage("We could not refresh that preview item.");
              replace(result.item);
              setMessage("Preview copy refreshed without generating media.");
            }}
            onRemove={async () => {
              const result = await removeCampaignPreviewItem({
                campaignId: preview.campaignId,
                itemId: item.id!,
              });
              if (result.error) return setMessage(result.error);
              setItems((current) =>
                current.filter((candidate) => candidate.id !== result.itemId),
              );
              setMessage("Preview item removed.");
            }}
          />
        ))}
      </div>
      <p className="text-sm text-[#6c6962]">
        Activation is the next step. It will validate this plan before creating
        any execution slots.
      </p>
      <div className="flex flex-wrap items-center gap-4">
        <Button
          type="button"
          size="lg"
          disabled={activationPending || activated || items.length === 0}
          onClick={() => {
            setActivationPending(true);
            startTransition(async () => {
              const result = await activateCampaignPreview({
                campaignId: preview.campaignId,
              });
              if (result.error) setMessage(result.error);
              else if (result.result) {
                setActivated(true);
                setMessage(
                  result.result.alreadyActive
                    ? `Campaign is already active with ${result.result.slotCount} slots.`
                    : `Campaign activated with ${result.result.slotCount} execution slots.`,
                );
              }
              setActivationPending(false);
            });
          }}
        >
          {activationPending
            ? "Activating campaign…"
            : activated
              ? "Campaign active"
              : "Activate campaign"}
        </Button>
        <span className="text-xs text-[#6c6962]">
          Activation creates planning slots only. Posts and media are still not
          created at this stage.
        </span>
      </div>
    </section>
  );
}

function PreviewItem({
  item,
  timezone,
  onSave,
  onRegenerate,
  onRemove,
}: {
  item: CampaignPreviewItem;
  timezone: string;
  onSave: (item: CampaignPreviewItem) => Promise<void>;
  onRegenerate: () => Promise<void>;
  onRemove: () => Promise<void>;
}) {
  const [draft, setDraft] = useState(item);
  const [pending, setPending] = useState(false);
  const label = item.provider === "TWITTER" ? "X" : item.provider;

  const act = (operation: () => Promise<void>) => {
    setPending(true);
    startTransition(async () => {
      await operation();
      setPending(false);
    });
  };

  return (
    <Card className="p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.12em] text-[#8a867e]">
            Day {item.sequenceNumber} ·{" "}
            {formatInTimeZone(item.scheduledFor, timezone, {
              weekday: "long",
              day: "numeric",
              month: "short",
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>
          <h3 className="mt-2 font-semibold">
            {label} · {displayCampaignFormat(item.format)}
          </h3>
        </div>
        <span className="rounded-full bg-[#f1efe9] px-3 py-1.5 text-[10px] font-bold uppercase tracking-wide">
          {item.approvalState.replaceAll("_", " ")} · {item.estimatedCredits}{" "}
          credits
        </span>
      </div>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        <FormField label="Topic" htmlFor={`topic-${item.id}`}>
          <Input
            id={`topic-${item.id}`}
            value={draft.topic}
            onChange={(event) =>
              setDraft({ ...draft, topic: event.target.value })
            }
          />
        </FormField>
        <FormField label="Hook" htmlFor={`hook-${item.id}`}>
          <Input
            id={`hook-${item.id}`}
            value={draft.hook}
            onChange={(event) =>
              setDraft({ ...draft, hook: event.target.value })
            }
          />
        </FormField>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <FormField label="Short copy preview" htmlFor={`copy-${item.id}`}>
          <Textarea
            id={`copy-${item.id}`}
            value={draft.copy}
            onChange={(event) =>
              setDraft({ ...draft, copy: event.target.value })
            }
            className="min-h-28 text-sm"
          />
        </FormField>
        <FormField label="Why this belongs here" htmlFor={`reason-${item.id}`}>
          <Textarea
            id={`reason-${item.id}`}
            value={draft.reason}
            onChange={(event) =>
              setDraft({ ...draft, reason: event.target.value })
            }
            className="min-h-28 text-sm"
          />
        </FormField>
      </div>
      <p className="mt-4 text-xs font-semibold text-[#6c6962]">
        Requested: {item.requestedMode} · Effective: {item.effectiveMode}
      </p>
      <div className="mt-5 flex flex-wrap gap-3">
        <Button
          type="button"
          size="sm"
          disabled={pending}
          onClick={() => act(() => onSave(draft))}
        >
          Save changes
        </Button>
        <button
          type="button"
          className="text-sm font-semibold text-[#574c67]"
          disabled={pending}
          onClick={() => act(onRegenerate)}
        >
          Refresh copy
        </button>
        <button
          type="button"
          className="text-sm font-semibold text-[#a33b22]"
          disabled={pending}
          onClick={() => act(onRemove)}
        >
          Remove
        </button>
      </div>
    </Card>
  );
}

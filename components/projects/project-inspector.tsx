"use client";

import { useState } from "react";
import {
  CalendarPlus,
  Check,
  ExternalLink,
  RefreshCw,
  Save,
  Send,
  SlidersHorizontal,
} from "lucide-react";

import {
  generateProjectSupportingVisual,
  regenerateCreative,
  rerenderCreativeColours,
  saveCreativeEdit,
} from "@/app/actions/creatives";
import {
  approvePost,
  publishPostNow,
  recordPostOutcome,
  rejectPost,
  savePostCopy,
  scheduleProjectPost,
} from "@/app/actions/posts";
import { PostStatus } from "@/components/brandforge/post-status";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  formatInTimeZone,
  toDateTimeLocal,
  type SocialPostStatus,
} from "@/lib/content/scheduling";

type InspectorTab = "copy" | "design" | "publish";

type CurrentVersion = {
  headline: string;
  supportingCopy: string;
  callToAction: string;
  caption: string;
  hashtags: string[];
  templateId: string | null;
};

type ProjectPost = {
  id: string;
  status: string;
  caption: string;
  hashtags: string[] | null;
  scheduledFor: string | null;
  approvedAt: string | null;
  campaignId: string | null;
  externalPermalink: string | null;
};

export function ProjectInspector({
  projectId,
  current,
  post,
  templateOptions,
  assetOptions,
  timezone,
  approvalRequired,
  scheduledNotice,
  supportingVisualNotice,
  showOutcomeFeedback = false,
  mediaType = "IMAGE",
}: {
  projectId: string;
  current: CurrentVersion;
  post: ProjectPost | null;
  templateOptions: Array<{ key: string; label: string }>;
  assetOptions: Array<{ id: string; label: string }>;
  timezone: string;
  approvalRequired: boolean;
  scheduledNotice: boolean;
  supportingVisualNotice: boolean;
  showOutcomeFeedback?: boolean;
  mediaType?: "IMAGE" | "VIDEO";
}) {
  const isVideo = mediaType === "VIDEO";
  const [tab, setTab] = useState<InspectorTab>(isVideo ? "publish" : "copy");
  const [regenerateOpen, setRegenerateOpen] = useState(false);
  const tabs: Array<{ id: InspectorTab; label: string }> = isVideo
    ? [{ id: "publish", label: "Publish" }]
    : [
        { id: "copy", label: "Copy" },
        { id: "design", label: "Design" },
        { id: "publish", label: "Publish" },
      ];

  return (
    <aside className="project-inspector rounded-[24px] border border-[#e4e1d9] bg-white shadow-[0_18px_50px_rgba(24,24,22,.07)]">
      <div className="border-b border-[#ece9e2] px-5 pb-4 pt-5 sm:px-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="eyebrow mb-1">Post editor</p>
            <h2 className="text-lg font-semibold tracking-[-.03em]">
              Refine this version
            </h2>
          </div>
          {!isVideo && (
            <button
              type="button"
              onClick={() => setRegenerateOpen((open) => !open)}
              aria-expanded={regenerateOpen}
              className="grid size-9 place-items-center rounded-full border border-[#dedbd3] text-[#5f5c55] transition hover:bg-[#f5f3ee]"
              title="Regenerate options"
            >
              <RefreshCw size={16} />
              <span className="sr-only">Regenerate options</span>
            </button>
          )}
        </div>
        {!isVideo && regenerateOpen && (
          <div className="mt-4 grid gap-2 rounded-2xl bg-[#f7f6f2] p-3">
            <form
              action={regenerateCreative.bind(
                null,
                projectId,
                "REGENERATE_COPY",
              )}
            >
              <Button
                type="submit"
                size="sm"
                variant="outline"
                className="w-full justify-start"
              >
                <RefreshCw size={15} /> Regenerate copy
              </Button>
            </form>
            <form
              action={regenerateCreative.bind(
                null,
                projectId,
                "REGENERATE_VISUAL",
              )}
            >
              <Button
                type="submit"
                size="sm"
                variant="outline"
                className="w-full justify-start"
              >
                <RefreshCw size={15} /> Regenerate visual
              </Button>
            </form>
            <form
              action={regenerateCreative.bind(
                null,
                projectId,
                "REGENERATE_ALL",
              )}
            >
              <Button
                type="submit"
                size="sm"
                variant="outline"
                className="w-full justify-start"
              >
                <RefreshCw size={15} /> Regenerate everything
              </Button>
            </form>
          </div>
        )}
      </div>

      <div
        className={`${isVideo ? "grid-cols-1" : "grid-cols-3"} grid gap-1 border-b border-[#ece9e2] px-4 py-3 sm:px-5`}
        role="tablist"
        aria-label="Post editor sections"
      >
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            onClick={() => setTab(item.id)}
            className={`rounded-xl px-2 py-2 text-sm font-semibold transition ${tab === item.id ? "bg-[#181816] text-white" : "text-[#77736b] hover:bg-[#f5f4ef] hover:text-[#25241f]"}`}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="project-inspector-scroll px-5 py-5 sm:px-6">
        {tab === "copy" && !isVideo && (
          <form
            action={saveCreativeEdit.bind(null, projectId)}
            className="grid gap-5"
          >
            <input type="hidden" name="editIntent" value="COPY" />
            <FormField label="Headline" htmlFor="headline">
              <Input
                id="headline"
                name="headline"
                maxLength={90}
                defaultValue={current.headline}
              />
            </FormField>
            <FormField label="Supporting copy" htmlFor="supportingCopy">
              <Textarea
                id="supportingCopy"
                name="supportingCopy"
                maxLength={180}
                defaultValue={current.supportingCopy}
              />
            </FormField>
            <FormField label="Call to action" htmlFor="callToAction">
              <Input
                id="callToAction"
                name="callToAction"
                maxLength={40}
                defaultValue={current.callToAction}
              />
            </FormField>
            <FormField label="Caption" htmlFor="caption">
              <Textarea
                id="caption"
                name="caption"
                maxLength={2200}
                defaultValue={current.caption}
              />
            </FormField>
            <FormField label="Hashtags" htmlFor="hashtags">
              <Input
                id="hashtags"
                name="hashtags"
                defaultValue={current.hashtags.join(" ")}
              />
            </FormField>
            <div className="project-inspector-save">
              <Button type="submit" className="w-full">
                <Save size={17} /> Save as new version
              </Button>
            </div>
          </form>
        )}

        {tab === "design" && !isVideo && (
          <>
            {supportingVisualNotice && (
              <p
                role="status"
                className="mb-4 rounded-xl bg-[#e8f5e9] px-4 py-3 text-sm text-[#2e7d32]"
              >
                Supporting visual created and sent for approval. It will be
                available here after approval.
              </p>
            )}
            <form
              action={saveCreativeEdit.bind(null, projectId)}
              className="grid gap-5"
            >
              <input type="hidden" name="editIntent" value="DESIGN" />
              <input type="hidden" name="headline" value={current.headline} />
              <input
                type="hidden"
                name="supportingCopy"
                value={current.supportingCopy}
              />
              <input
                type="hidden"
                name="callToAction"
                value={current.callToAction}
              />
              <input type="hidden" name="caption" value={current.caption} />
              <input
                type="hidden"
                name="hashtags"
                value={current.hashtags.join(" ")}
              />
              <div className="rounded-2xl bg-[#f7f6f2] p-4 text-sm leading-6 text-[#66635c]">
                <SlidersHorizontal size={16} className="mb-2" /> Template
                changes create a new version. Your existing scheduled post stays
                untouched.
              </div>
              <FormField label="Template" htmlFor="templateId">
                <select
                  id="templateId"
                  name="templateId"
                  className="h-12 w-full rounded-xl border border-[#d9d7d0] bg-white px-4"
                  defaultValue={current.templateId ?? undefined}
                >
                  {templateOptions.map((template) => (
                    <option key={template.key} value={template.key}>
                      {template.label}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Image" htmlFor="sourceAssetId">
                <select
                  id="sourceAssetId"
                  name="sourceAssetId"
                  className="h-12 w-full rounded-xl border border-[#d9d7d0] bg-white px-4"
                  defaultValue=""
                >
                  <option value="">Keep the current image</option>
                  {assetOptions.map((asset) => (
                    <option key={asset.id} value={asset.id}>
                      {asset.label}
                    </option>
                  ))}
                </select>
              </FormField>
              <div className="project-inspector-save">
                <Button type="submit" className="w-full">
                  <Save size={17} /> Save design version
                </Button>
              </div>
            </form>
            <form
              action={rerenderCreativeColours.bind(null, projectId)}
              className="mt-3"
            >
              <Button
                type="submit"
                size="sm"
                variant="outline"
                className="w-full"
              >
                <RefreshCw size={15} /> Refresh with current brand colours
              </Button>
            </form>
            <form
              action={generateProjectSupportingVisual.bind(null, projectId)}
              className="mt-5 grid gap-3 rounded-2xl border border-[#e4e1d9] bg-[#fbfaf7] p-4"
            >
              <div>
                <p className="text-sm font-semibold text-[#25241f]">
                  Need an illustrative supporting visual?
                </p>
                <p className="mt-1 text-xs leading-5 text-[#77736b]">
                  This is never presented as your real product, people,
                  premises, customer, or result. It will need approval before
                  use.
                </p>
              </div>
              <select
                name="category"
                aria-label="Supporting visual category"
                defaultValue="ABSTRACT_EDITORIAL"
                className="h-11 rounded-xl border border-[#d9d7d0] bg-white px-3 text-sm"
              >
                <option value="ABSTRACT_EDITORIAL">Abstract editorial</option>
                <option value="SEASONAL_ILLUSTRATION">
                  Seasonal illustration
                </option>
                <option value="SYMBOLIC_CONCEPT">Symbolic concept</option>
                <option value="TEXTURE">Texture</option>
              </select>
              <Textarea
                name="promptIntent"
                aria-label="Supporting visual concept"
                maxLength={400}
                placeholder="Describe a safe supporting concept, such as warm seasonal atmosphere."
              />
              <label className="flex items-start gap-2 text-xs leading-5 text-[#5f5c55]">
                <input name="userConfirmed" type="checkbox" className="mt-1" />I
                understand this is an illustrative supporting visual, not a
                depiction of this business or its customers.
              </label>
              <Button
                type="submit"
                size="sm"
                variant="outline"
                className="w-full"
              >
                Generate supporting visual
              </Button>
            </form>
          </>
        )}

        {tab === "publish" && (
          <div className="grid gap-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow mb-1">Instagram</p>
                <h3 className="text-lg font-semibold tracking-[-.03em]">
                  Publishing
                </h3>
              </div>
              {post && <PostStatus status={post.status as SocialPostStatus} />}
            </div>
            {scheduledNotice && (
              <p
                role="status"
                className="rounded-xl bg-[#e8f5e9] px-4 py-3 text-sm text-[#2e7d32]"
              >
                Post added to the calendar.
              </p>
            )}
            {post?.scheduledFor && (
              <p className="flex items-center gap-2 rounded-xl bg-[#f4f2ec] p-3 text-sm font-semibold">
                <CalendarPlus size={16} />{" "}
                {formatInTimeZone(post.scheduledFor, timezone, {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            )}
            {post && (
              <form
                action={savePostCopy.bind(null, post.id)}
                className="grid gap-4"
              >
                <FormField label="Instagram caption" htmlFor="postCaption">
                  <Textarea
                    id="postCaption"
                    name="caption"
                    maxLength={2200}
                    defaultValue={post.caption}
                  />
                </FormField>
                <FormField label="Hashtags" htmlFor="postHashtags">
                  <Input
                    id="postHashtags"
                    name="hashtags"
                    defaultValue={(post.hashtags ?? []).join(" ")}
                  />
                </FormField>
                <Button
                  type="submit"
                  size="sm"
                  variant="outline"
                  className="w-fit"
                >
                  <Save size={15} /> Save post copy
                </Button>
              </form>
            )}
            {!post?.externalPermalink &&
              !["PUBLISHING", "PUBLISHED"].includes(post?.status ?? "") && (
                <form
                  action={scheduleProjectPost.bind(null, projectId)}
                  className="grid gap-3 border-t border-[#e5e2da] pt-5"
                >
                  <FormField
                    label="Publish date and time"
                    htmlFor="scheduledFor"
                  >
                    <Input
                      id="scheduledFor"
                      name="scheduledFor"
                      type="datetime-local"
                      required
                      defaultValue={
                        post?.scheduledFor
                          ? toDateTimeLocal(post.scheduledFor, timezone)
                          : undefined
                      }
                    />
                  </FormField>
                  <p className="text-xs leading-5 text-[#77736b]">
                    Times use {timezone.replaceAll("_", " ")}.{" "}
                    {approvalRequired && !post?.approvedAt
                      ? "This will wait for approval before publishing."
                      : "This will enter the publishing queue."}
                  </p>
                  <Button type="submit">
                    <CalendarPlus size={16} />{" "}
                    {post?.scheduledFor ? "Update schedule" : "Add to calendar"}
                  </Button>
                </form>
              )}
            <div className="flex flex-wrap gap-2">
              {post?.status === "NEEDS_APPROVAL" && (
                <>
                  <form action={approvePost.bind(null, post.id)}>
                    <Button type="submit" size="sm">
                      <Check size={15} /> Approve
                    </Button>
                  </form>
                  {post.campaignId && (
                    <form action={rejectPost.bind(null, post.id)}>
                      <Button type="submit" size="sm" variant="outline">
                        Reject
                      </Button>
                    </form>
                  )}
                </>
              )}
              {post &&
                ["APPROVED", "SCHEDULED", "FAILED"].includes(post.status) && (
                  <form action={publishPostNow.bind(null, post.id)}>
                    <Button type="submit" size="sm" variant="outline">
                      <Send size={15} /> Publish now
                    </Button>
                  </form>
                )}
              {post?.externalPermalink && (
                <a
                  href={post.externalPermalink}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-9 items-center gap-2 rounded-full bg-[#171716] px-4 text-xs font-semibold text-white"
                >
                  View on Instagram <ExternalLink size={14} />
                </a>
              )}
            </div>
            {showOutcomeFeedback && post?.status === "PUBLISHED" && (
              <form
                action={recordPostOutcome.bind(null, post.id)}
                className="grid gap-3 border-t border-[#e5e2da] pt-5"
              >
                <div>
                  <p className="text-sm font-semibold">
                    How did this post perform?
                  </p>
                  <p className="mt-1 text-xs leading-5 text-[#77736b]">
                    Your feedback helps BrandForge test future content choices.
                    A single result will not change your plan.
                  </p>
                </div>
                <select
                  name="outcome"
                  required
                  defaultValue=""
                  className="h-11 rounded-xl border border-[#d9d7d0] bg-white px-3 text-sm"
                >
                  <option value="" disabled>
                    Choose an outcome
                  </option>
                  <option value="OUTPERFORMED">
                    Outperformed our usual posts
                  </option>
                  <option value="ON_TARGET">Performed about as expected</option>
                  <option value="UNDERPERFORMED">
                    Underperformed our usual posts
                  </option>
                </select>
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    name="reach"
                    type="number"
                    min="0"
                    inputMode="numeric"
                    placeholder="Reach (optional)"
                  />
                  <Input
                    name="impressions"
                    type="number"
                    min="0"
                    inputMode="numeric"
                    placeholder="Impressions (optional)"
                  />
                  <Input
                    name="engagements"
                    type="number"
                    min="0"
                    inputMode="numeric"
                    placeholder="Engagements (optional)"
                  />
                  <Input
                    name="clicks"
                    type="number"
                    min="0"
                    inputMode="numeric"
                    placeholder="Clicks (optional)"
                  />
                </div>
                <Textarea
                  name="notes"
                  maxLength={1000}
                  placeholder="Optional context, such as what you think worked."
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="outline"
                  className="w-fit"
                >
                  Save outcome
                </Button>
              </form>
            )}
            {!post && (
              <p className="text-sm leading-6 text-[#6c6962]">
                Save or schedule this creative to create its publishing record.
              </p>
            )}
          </div>
        )}
      </div>
    </aside>
  );
}

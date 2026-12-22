import Link from "next/link";
import { AlertCircle, ArrowLeft, CheckCircle2, Settings2 } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { savePlanPreferences } from "@/app/actions/autopilot";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { FormField } from "@/components/ui/form-field";
import { TIKTOK_SLIDESHOW_TEMPLATES } from "@/lib/creatives/tiktok-slideshow/templates";

const PRESET_TIMEZONES = [
  ["Europe/London", "London"],
  ["America/New_York", "New York"],
  ["America/Los_Angeles", "Los Angeles"],
  ["Europe/Paris", "Paris"],
  ["Australia/Sydney", "Sydney"],
] as const;

export default async function EditWeeklyPlanPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string; saved?: string; error?: string }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  if (!params.plan)
    return (
      <div className="py-12 text-center">
        <Link href="/app/autopilot" className="font-semibold text-[#75479a]">
          Open Autopilot
        </Link>
      </div>
    );
  const admin = createSupabaseAdminClient();
  const { data: plan, error } = await admin
    .from("autopilot_plans")
    .select("*,brands(name)")
    .eq("id", params.plan)
    .maybeSingle();
  if (error) throw error;
  if (!plan)
    return (
      <div className="mx-auto max-w-2xl py-12 text-center">
        <h1 className="text-3xl font-semibold">
          We couldn&apos;t find that Weekly Plan.
        </h1>
        <p className="mt-3 text-sm text-[#6c6962]">
          It may have been removed or belongs to another workspace.
        </p>
        <Link
          href="/app/autopilot"
          className="mt-5 inline-flex font-semibold text-[#75479a]"
        >
          Back to Autopilot
        </Link>
      </div>
    );
  await requireWorkspaceAccess(user.id, plan.workspace_id, [
    "OWNER",
    "ADMIN",
    "EDITOR",
  ]);
  const preferences = (plan.content_preferences ?? {}) as {
    notes?: string;
    reelsPerWeek?: number;
    tiktokSlideshowsPerWeek?: number;
    tiktokSlideshowTemplateId?: string;
  };
  const defaultReelsPerWeek =
    typeof preferences.reelsPerWeek === "number"
      ? preferences.reelsPerWeek
      : plan.posts_per_week >= 2
        ? 1
        : 0;
  const defaultSlideshowsPerWeek =
    typeof preferences.tiktokSlideshowsPerWeek === "number"
      ? preferences.tiktokSlideshowsPerWeek
      : plan.posts_per_week >= 2
        ? 1
        : 0;
  const defaultSlideshowTemplateId =
    typeof preferences.tiktokSlideshowTemplateId === "string" &&
    preferences.tiktokSlideshowTemplateId.length > 0
      ? preferences.tiktokSlideshowTemplateId
      : "auto";
  const timezoneOptions = PRESET_TIMEZONES.some(
    ([value]) => value === plan.timezone,
  )
    ? PRESET_TIMEZONES
    : ([[plan.timezone, plan.timezone], ...PRESET_TIMEZONES] as const);

  return (
    <div className="mx-auto max-w-3xl pb-14">
      <Link
        href={`/app/autopilot?plan=${plan.id}`}
        className="inline-flex items-center gap-1 text-sm font-semibold text-[#777382]"
      >
        <ArrowLeft size={16} /> Back to Autopilot
      </Link>
      <div className="mt-6 flex items-center gap-4">
        <span className="grid size-12 place-items-center rounded-2xl bg-[#f1e7f8] text-[#75479a]">
          <Settings2 />
        </span>
        <div>
          <h1 className="text-4xl font-semibold tracking-[-.055em]">
            Edit Weekly Plan
          </h1>
          <p className="mt-1 text-sm text-[#6c6962]">
            Changes affect new content. Existing scheduled posts stay in place.
          </p>
        </div>
      </div>
      {params.error && (
        <div
          role="alert"
          className="mt-6 flex items-start gap-3 rounded-xl border border-[#f2c6bb] bg-[#fff5f2] px-4 py-3 text-sm text-[#8a2f1b]"
        >
          <AlertCircle size={17} className="mt-0.5 shrink-0" />
          <p>{params.error}</p>
        </div>
      )}
      {params.saved && (
        <p
          role="status"
          className="mt-6 flex items-center gap-2 rounded-xl bg-[#eaf7ee] px-4 py-3 text-sm font-semibold text-[#2f7046]"
        >
          <CheckCircle2 size={17} /> Weekly Plan saved.
        </p>
      )}
      <Card className="mt-8 p-6 sm:p-8">
        <form
          action={savePlanPreferences.bind(null, plan.id)}
          className="grid gap-7"
        >
          <section>
            <h2 className="text-lg font-semibold">Business goals</h2>
            <p className="mt-1 text-sm text-[#6c6962]">
              Your current strategy focuses on:{" "}
              {(plan.goals ?? []).join(", ") || "your business goals"}.
            </p>
            <Link
              href={`/app/autopilot/setup?plan=${plan.id}&step=1`}
              className="mt-3 inline-flex text-sm font-semibold text-[#75479a]"
            >
              Edit goals
            </Link>
          </section>
          <section>
            <h2 className="text-lg font-semibold">Posting frequency</h2>
            <div className="mt-4 grid gap-5 sm:grid-cols-2">
              <FormField label="Posts per week" htmlFor="postsPerWeek">
                <select
                  id="postsPerWeek"
                  name="postsPerWeek"
                  defaultValue={String(plan.posts_per_week)}
                  className="h-12 w-full rounded-xl border border-[#d9d7d0] bg-white px-4"
                >
                  {[1, 2, 3, 4, 5, 6, 7].map((value) => (
                    <option key={value} value={value}>
                      {value} posts/week
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField
                label="Reels per week (9:16 video)"
                htmlFor="reelsPerWeek"
                hint="Built from your website photos"
              >
                <select
                  id="reelsPerWeek"
                  name="reelsPerWeek"
                  defaultValue={String(defaultReelsPerWeek)}
                  className="h-12 w-full rounded-xl border border-[#d9d7d0] bg-white px-4"
                >
                  {[0, 1, 2, 3].map((value) => (
                    <option key={value} value={value}>
                      {value === 0
                        ? "No reels (images only)"
                        : `${value} ${value === 1 ? "reel" : "reels"}/week`}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField
                label="TikTok slideshows per week"
                htmlFor="tiktokSlideshowsPerWeek"
                hint="Swipeable 9:16 Photo Mode decks for TikTok"
              >
                <select
                  id="tiktokSlideshowsPerWeek"
                  name="tiktokSlideshowsPerWeek"
                  defaultValue={String(defaultSlideshowsPerWeek)}
                  className="h-12 w-full rounded-xl border border-[#d9d7d0] bg-white px-4"
                >
                  {[0, 1, 2, 3].map((value) => (
                    <option key={value} value={value}>
                      {value === 0
                        ? "No TikTok slideshows"
                        : `${value} ${value === 1 ? "slideshow" : "slideshows"}/week`}
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField
                label="TikTok slideshow template"
                htmlFor="tiktokSlideshowTemplateId"
                hint="Rotate viral formats or lock in one template"
              >
                <select
                  id="tiktokSlideshowTemplateId"
                  name="tiktokSlideshowTemplateId"
                  defaultValue={defaultSlideshowTemplateId}
                  className="h-12 w-full rounded-xl border border-[#d9d7d0] bg-white px-4"
                >
                  <option value="auto">Auto (rotate viral templates)</option>
                  {TIKTOK_SLIDESHOW_TEMPLATES.map((template) => (
                    <option key={template.id} value={template.id}>
                      {template.name} ({template.categoryLabel})
                    </option>
                  ))}
                </select>
              </FormField>
              <FormField label="Preferred time" htmlFor="defaultPostTime">
                <Input
                  id="defaultPostTime"
                  name="defaultPostTime"
                  type="time"
                  defaultValue={String(plan.default_post_time).slice(0, 5)}
                />
              </FormField>
              <FormField label="Timezone" htmlFor="timezone">
                <select
                  id="timezone"
                  name="timezone"
                  defaultValue={plan.timezone}
                  className="h-12 w-full rounded-xl border border-[#d9d7d0] bg-white px-4"
                >
                  {timezoneOptions.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </FormField>
            </div>
          </section>
          <section className="border-t border-[#ece8ee] pt-7">
            <h2 className="text-lg font-semibold">Connected platforms</h2>
            <p className="mt-1 text-sm text-[#6c6962]">
              Update selected accounts without repeating setup.
            </p>
            <Link
              href={`/app/autopilot/setup?plan=${plan.id}&step=3`}
              className="mt-3 inline-flex text-sm font-semibold text-[#75479a]"
            >
              Edit platforms
            </Link>
          </section>
          <section className="border-t border-[#ece8ee] pt-7">
            <h2 className="text-lg font-semibold">Publishing mode</h2>
            <p className="mt-1 text-sm text-[#6c6962]">
              Currently{" "}
              {plan.approval_required
                ? "review every post"
                : "publish automatically where available"}
              .
            </p>
            <Link
              href={`/app/autopilot/setup?plan=${plan.id}&step=4`}
              className="mt-3 inline-flex text-sm font-semibold text-[#75479a]"
            >
              Edit publishing mode
            </Link>
          </section>
          <section className="border-t border-[#ece8ee] pt-7">
            <h2 className="text-lg font-semibold">Advanced preferences</h2>
            <div className="mt-4 grid gap-5">
              <FormField label="Brand voice override" htmlFor="brandVoice">
                <Input
                  id="brandVoice"
                  name="brandVoice"
                  defaultValue={plan.brand_voice_override ?? ""}
                  placeholder="Use the brand profile by default"
                />
              </FormField>
              <FormField
                label="Content preferences"
                htmlFor="contentPreferences"
                hint="Optional guidance for future Autopilot content"
              >
                <textarea
                  id="contentPreferences"
                  name="contentPreferences"
                  defaultValue={preferences.notes ?? ""}
                  maxLength={1000}
                  className="min-h-28 rounded-xl border border-[#d9d7d0] bg-white p-4"
                  placeholder="For example: emphasise seasonal offers and avoid customer testimonials."
                />
              </FormField>
            </div>
          </section>
          <button className="h-12 rounded-full bg-[#201f29] px-6 font-semibold text-white">
            Save Weekly Plan
          </button>
        </form>
      </Card>
    </div>
  );
}

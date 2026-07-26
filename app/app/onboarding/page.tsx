import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Camera, Check, Upload } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  analyseBrandWebsite,
  confirmBrand,
  createStarterPosts,
  createWorkspaceAndBrand,
  saveBrandProfile,
  uploadBrandLogo,
} from "@/app/actions/onboarding";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { WebsiteAnalysisProgress } from "@/components/onboarding/website-analysis-progress";
import { OnboardingSubmitButton } from "@/components/onboarding/onboarding-submit-button";

export const metadata: Metadata = { title: "Brand setup" };

const voices = [
  "Friendly",
  "Professional",
  "Playful",
  "Premium",
  "Bold",
  "Educational",
  "Minimal",
  "Custom",
];
const styles = [
  "Clean and minimal",
  "Bold and colourful",
  "Premium editorial",
  "Friendly and approachable",
  "Modern technology",
  "Local and community-led",
  "Custom",
];

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<{
    brandId?: string;
    step?: string;
    analysis?: string;
    reason?: string;
    profile?: string;
    upload?: string;
    logo?: string;
    confirm?: string;
    instagram?: string;
    autopilot?: string;
  }>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  const step = params.step || "workspace";
  let brand: Record<string, unknown> | null = null;
  let instagramConnection: {
    account_name?: string | null;
    status: string;
  } | null = null;
  if (params.brandId) {
    const result = await createSupabaseAdminClient()
      .from("brands")
      .select("*")
      .eq("id", params.brandId)
      .single();
    if (result.error) throw result.error;
    await requireWorkspaceAccess(user.id, result.data.workspace_id, [
      "OWNER",
      "ADMIN",
      "EDITOR",
    ]);
    brand = result.data;
    const connectionResult = await createSupabaseAdminClient()
      .from("social_connections")
      .select("account_name,status")
      .eq("workspace_id", result.data.workspace_id)
      .eq("provider", "INSTAGRAM")
      .eq("status", "ACTIVE")
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    instagramConnection = connectionResult.data;
  }
  const steps = [
    "Workspace",
    "Website",
    "Brand review",
    "Assets",
    "Confirm",
    "Instagram",
    "Complete",
  ];
  const activeIndex =
    step === "workspace"
      ? 0
      : step === "analyse"
        ? 1
        : step === "review"
          ? 2
          : step === "assets"
            ? 3
            : step === "confirm"
              ? 4
              : step === "instagram"
                ? 5
                : 6;

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-8">
        <p className="eyebrow mb-3">Teach BrandForge your business</p>
        <h1 className="text-4xl font-semibold tracking-[-.05em]">
          Build your brand memory.
        </h1>
        <p className="mt-3 max-w-2xl text-[#6c6962]">
          The better BrandForge understands the business, the less explaining
          every future creative needs.
        </p>
      </div>
      <ol className="mb-8 grid grid-cols-7 gap-2" aria-label="Setup progress">
        {steps.map((label, index) => (
          <li key={label} className="min-w-0">
            <div
              className={`h-1.5 rounded-full ${index <= activeIndex ? "bg-[#ff5c35]" : "bg-[#ddd9d0]"}`}
            />
            <span className="mt-2 hidden text-xs font-medium text-[#6c6962] sm:block">
              {label}
            </span>
          </li>
        ))}
      </ol>
      {step === "workspace" && (
        <Card className="p-6 sm:p-9">
          <h2 className="text-2xl font-semibold tracking-[-.035em]">
            Start with the basics
          </h2>
          <p className="mt-2 text-sm text-[#6c6962]">
            Your workspace securely owns every brand, project and creative.
          </p>
          <form action={createWorkspaceAndBrand} className="mt-8 grid gap-6">
            <FormField
              label="Workspace name"
              htmlFor="workspaceName"
              hint="Usually your company or studio"
            >
              <Input
                id="workspaceName"
                name="workspaceName"
                required
                placeholder="Canal Street Coffee team"
              />
            </FormField>
            <FormField label="Business name" htmlFor="businessName">
              <Input
                id="businessName"
                name="businessName"
                required
                placeholder="Canal Street Coffee"
              />
            </FormField>
            <FormField
              label="Website"
              htmlFor="websiteUrl"
              hint="Optional — example.com is enough"
            >
              <Input
                id="websiteUrl"
                name="websiteUrl"
                type="text"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                placeholder="example.com"
              />
            </FormField>
            <Button className="w-fit" size="lg" type="submit">
              Create workspace <ArrowRight size={18} />
            </Button>
          </form>
        </Card>
      )}
      {step === "analyse" && brand && (
        <WebsiteAnalysisProgress
          action={analyseBrandWebsite.bind(null, String(brand.id))}
          brandId={String(brand.id)}
          failed={params.analysis === "failed"}
          reason={params.reason}
        />
      )}
      {step === "review" && brand && (
        <Card className="p-6 sm:p-9">
          <div className="flex items-start justify-between gap-5">
            <div>
              <h2 className="text-2xl font-semibold tracking-[-.035em]">
                Review the brand profile
              </h2>
              <p className="mt-2 text-sm text-[#6c6962]">
                Edit anything that doesn’t sound or feel like the business.
              </p>
            </div>
            {params.analysis === "partial" && (
              <span className="rounded-full bg-[#fff8e7] px-3 py-1.5 text-xs font-semibold text-[#8a6417]">
                Website details imported — please review highlighted gaps
              </span>
            )}
          </div>
          <form action={saveBrandProfile} className="mt-8 grid gap-6">
            {params.profile === "invalid" && (
              <p
                role="alert"
                className="rounded-xl bg-[#fff1ed] px-4 py-3 text-sm font-medium text-[#9f3219]"
              >
                {params.reason || "Review the highlighted brand details."}
              </p>
            )}
            <input type="hidden" name="brandId" value={String(brand.id)} />
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField label="Business name" htmlFor="name">
                <Input
                  id="name"
                  name="name"
                  required
                  defaultValue={String(brand.name || "")}
                />
              </FormField>
              <FormField label="Website" htmlFor="websiteUrl">
                <Input
                  id="websiteUrl"
                  name="websiteUrl"
                  type="text"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  defaultValue={String(brand.website_url || "")}
                />
              </FormField>
              <FormField label="Industry" htmlFor="industry">
                <Input
                  id="industry"
                  name="industry"
                  maxLength={120}
                  defaultValue={String(brand.industry || "")}
                  placeholder="Independent coffee shop"
                />
              </FormField>
              <FormField
                label="Default call to action"
                htmlFor="defaultCallToAction"
              >
                <Input
                  id="defaultCallToAction"
                  name="defaultCallToAction"
                  maxLength={60}
                  defaultValue={String(brand.default_call_to_action || "")}
                  placeholder="Visit us today"
                />
              </FormField>
            </div>
            <FormField
              label="One-line business summary"
              htmlFor="shortDescription"
              hint="Shown while creating"
            >
              <Input
                id="shortDescription"
                name="shortDescription"
                required
                maxLength={240}
                defaultValue={String(brand.short_description || "")}
              />
            </FormField>
            <FormField
              label="Detailed business description"
              htmlFor="detailedDescription"
            >
              <Textarea
                id="detailedDescription"
                name="detailedDescription"
                defaultValue={String(brand.detailed_description || "")}
              />
            </FormField>
            <FormField label="Target audience" htmlFor="targetAudience">
              <Textarea
                id="targetAudience"
                name="targetAudience"
                required
                defaultValue={String(brand.target_audience || "")}
              />
            </FormField>
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField label="Brand voice" htmlFor="brandVoice">
                <select
                  id="brandVoice"
                  name="brandVoice"
                  required
                  defaultValue={String(brand.brand_voice || "Friendly")}
                  className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4"
                >
                  {voices.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </FormField>
              <FormField label="Visual style" htmlFor="visualStyle">
                <select
                  id="visualStyle"
                  name="visualStyle"
                  required
                  defaultValue={String(
                    brand.visual_style || "Clean and minimal",
                  )}
                  className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4"
                >
                  {styles.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </FormField>
            </div>
            <div className="grid gap-5 sm:grid-cols-3">
              {[
                ["Primary", "primaryColour", brand.primary_colour],
                ["Secondary", "secondaryColour", brand.secondary_colour],
                ["Accent", "accentColour", brand.accent_colour],
              ].map(([label, name, value]) => (
                <FormField
                  key={String(name)}
                  label={`${label} colour`}
                  htmlFor={String(name)}
                >
                  <div className="flex gap-2">
                    <input
                      aria-label={`${label} colour picker`}
                      className="h-12 w-14 rounded-xl border border-[#d9d7d0] bg-white p-1"
                      type="color"
                      defaultValue={String(value || "#6F4E37")}
                    />
                    <Input
                      id={String(name)}
                      name={String(name)}
                      required
                      pattern="^#[0-9A-Fa-f]{6}$"
                      defaultValue={String(value || "#6F4E37")}
                    />
                  </div>
                </FormField>
              ))}
            </div>
            <FormField label="Brand guidelines" htmlFor="brandGuidelines">
              <Textarea
                id="brandGuidelines"
                name="brandGuidelines"
                defaultValue={String(brand.brand_guidelines || "")}
                placeholder="What should every creative feel like?"
              />
            </FormField>
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField
                label="Required phrases"
                htmlFor="requiredPhrases"
                hint="One per line"
              >
                <Textarea
                  id="requiredPhrases"
                  name="requiredPhrases"
                  defaultValue={
                    Array.isArray(brand.required_phrases)
                      ? brand.required_phrases.join("\n")
                      : ""
                  }
                />
              </FormField>
              <FormField
                label="Prohibited words"
                htmlFor="prohibitedWords"
                hint="One per line"
              >
                <Textarea
                  id="prohibitedWords"
                  name="prohibitedWords"
                  defaultValue={
                    Array.isArray(brand.prohibited_words)
                      ? brand.prohibited_words.join("\n")
                      : ""
                  }
                />
              </FormField>
            </div>
            <OnboardingSubmitButton
              label="Save and continue"
              pendingLabel="Saving brand profile…"
            />
          </form>
        </Card>
      )}
      {step === "assets" && brand && (
        <Card className="p-6 sm:p-9">
          <h2 className="text-2xl font-semibold tracking-[-.035em]">
            Add your logo
          </h2>
          <p className="mt-2 text-sm text-[#6c6962]">
            PNG, JPEG or WebP. Files are kept private and served with
            short-lived links.
          </p>
          {params.upload === "failed" && (
            <p
              role="alert"
              className="mt-5 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm font-medium text-[#9f3219]"
            >
              {params.reason || "The logo could not be uploaded."}
            </p>
          )}
          <form
            action={uploadBrandLogo}
            className="mt-8 rounded-2xl border border-dashed border-[#c9c5bb] bg-[#faf9f6] p-6"
          >
            <input type="hidden" name="brandId" value={String(brand.id)} />
            <label
              htmlFor="logo"
              className="flex cursor-pointer flex-col items-center text-center"
            >
              <Upload className="text-[#ff5c35]" />
              <span className="mt-3 font-semibold">Choose a logo file</span>
              <span className="mt-1 text-xs text-[#77736b]">Up to 20 MB</span>
            </label>
            <Input
              id="logo"
              className="mt-5 bg-white"
              name="logo"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              required
            />
            <div className="mt-4">
              <OnboardingSubmitButton
                label="Upload logo"
                pendingLabel="Uploading logo…"
              />
            </div>
          </form>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <Link
              href={`/app/onboarding?brandId=${brand.id}&step=confirm`}
              className="inline-flex h-13 items-center rounded-full bg-[#171716] px-7 font-semibold text-white"
            >
              Continue to summary <ArrowRight className="ml-2" size={18} />
            </Link>
            <span className="text-sm text-[#77736b]">
              A logo can also be added later.
            </span>
          </div>
        </Card>
      )}
      {step === "confirm" && brand && (
        <Card className="overflow-hidden">
          <div
            className="h-3"
            style={{
              background: `linear-gradient(90deg, ${brand.primary_colour}, ${brand.accent_colour})`,
            }}
          />
          <div className="p-7 sm:p-10">
            <span className="inline-flex size-11 items-center justify-center rounded-full bg-[#e8f5e9] text-[#2e7d32]">
              <Check />
            </span>
            {params.logo === "uploaded" && (
              <p className="mt-5 rounded-xl bg-[#edf8ef] px-4 py-3 text-sm font-semibold text-[#276738]">
                Logo uploaded successfully.
              </p>
            )}
            {params.confirm === "failed" && (
              <p
                role="alert"
                className="mt-5 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm font-medium text-[#9f3219]"
              >
                {params.reason || "The brand could not be confirmed."}
              </p>
            )}
            <h2 className="mt-5 text-3xl font-semibold tracking-[-.045em]">
              {String(brand.name)} is ready.
            </h2>
            <p className="mt-3 max-w-2xl text-[#6c6962]">
              BrandForge will use this confirmed profile for new creatives.
              Historical versions always retain the brand choices used at
              creation.
            </p>
            <dl className="mt-8 grid gap-5 rounded-2xl bg-[#f5f4ef] p-6 sm:grid-cols-2">
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-[#77736b]">
                  Audience
                </dt>
                <dd className="mt-2 text-sm">
                  {String(brand.target_audience || "Not set")}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-[#77736b]">
                  Voice
                </dt>
                <dd className="mt-2 text-sm">
                  {String(brand.brand_voice || "Not set")}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-[#77736b]">
                  Visual style
                </dt>
                <dd className="mt-2 text-sm">
                  {String(brand.visual_style || "Not set")}
                </dd>
              </div>
              <div>
                <dt className="text-xs font-semibold uppercase tracking-wider text-[#77736b]">
                  Default action
                </dt>
                <dd className="mt-2 text-sm">
                  {String(brand.default_call_to_action || "Not set")}
                </dd>
              </div>
            </dl>
            <form
              action={confirmBrand.bind(null, String(brand.id))}
              className="mt-8 grid gap-6"
            >
              <fieldset>
                <legend className="text-lg font-semibold">
                  How should new posts work?
                </legend>
                <p className="mt-1 text-sm text-[#6c6962]">
                  You can change this any time in Integrations &amp; autopilot.
                </p>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <label className="cursor-pointer rounded-2xl border border-[#d9d7d0] bg-white p-5 has-[:checked]:border-[#ff5c35] has-[:checked]:ring-2 has-[:checked]:ring-[#ff5c35]/15">
                    <input
                      className="mr-2 accent-[#ff5c35]"
                      type="radio"
                      name="autopilotEnabled"
                      value="false"
                      defaultChecked
                    />
                    <span className="font-semibold">Review every post</span>
                    <span className="mt-2 block text-sm leading-6 text-[#6c6962]">
                      BrandForge creates drafts. Nothing is scheduled until your
                      team chooses a time.
                    </span>
                  </label>
                  <label className="cursor-pointer rounded-2xl border border-[#d9d7d0] bg-white p-5 has-[:checked]:border-[#ff5c35] has-[:checked]:ring-2 has-[:checked]:ring-[#ff5c35]/15">
                    <input
                      className="mr-2 accent-[#ff5c35]"
                      type="radio"
                      name="autopilotEnabled"
                      value="true"
                    />
                    <span className="font-semibold">Use autopilot</span>
                    <span className="mt-2 block text-sm leading-6 text-[#6c6962]">
                      New posts are placed into your calendar automatically
                      using the cadence below.
                    </span>
                  </label>
                </div>
              </fieldset>
              <div className="grid gap-5 sm:grid-cols-2">
                <FormField label="Posts per week" htmlFor="postsPerWeek">
                  <select
                    id="postsPerWeek"
                    name="postsPerWeek"
                    defaultValue="3"
                    className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4"
                  >
                    {[1, 2, 3, 4, 5, 6, 7].map((count) => (
                      <option key={count} value={count}>
                        {count}
                      </option>
                    ))}
                  </select>
                </FormField>
                <FormField
                  label="Preferred publishing time"
                  htmlFor="defaultPostTime"
                >
                  <Input
                    id="defaultPostTime"
                    name="defaultPostTime"
                    type="time"
                    defaultValue="09:00"
                  />
                </FormField>
              </div>
              <label className="flex items-start gap-3 rounded-2xl bg-[#fff7f3] p-4 text-sm">
                <input
                  className="mt-1 accent-[#ff5c35]"
                  type="checkbox"
                  name="approvalRequired"
                  defaultChecked
                />
                <span>
                  <strong className="block">
                    Require approval before publishing
                  </strong>
                  <span className="mt-1 block text-[#6c6962]">
                    Recommended while you learn what BrandForge produces.
                    Autopilot will schedule posts, then wait for approval.
                  </span>
                </span>
              </label>
              <OnboardingSubmitButton
                label="Finish setup"
                pendingLabel="Confirming brand…"
              />
            </form>
          </div>
        </Card>
      )}
      {step === "instagram" && brand && (
        <Card className="overflow-hidden">
          <div className="bg-gradient-to-br from-[#6f3cff] via-[#c13584] to-[#f77737] p-8 text-white sm:p-11">
            <span className="grid size-14 place-items-center rounded-2xl bg-white/18 backdrop-blur">
              <Camera size={30} />
            </span>
            <p className="mt-7 text-sm font-bold uppercase tracking-[.15em] text-white/75">
              Final setup step
            </p>
            <h2 className="mt-2 max-w-2xl text-4xl font-semibold tracking-[-.05em]">
              Connect Instagram so BrandForge can publish for you.
            </h2>
            <p className="mt-4 max-w-2xl leading-7 text-white/80">
              Connect the professional Instagram account you want BrandForge to
              schedule and publish approved posts to. Your Instagram password is
              never stored by BrandForge.
            </p>
          </div>
          <div className="p-7 sm:p-10">
            {params.instagram === "failed" && (
              <p
                role="alert"
                className="mb-6 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm font-medium text-[#9f3219]"
              >
                Instagram could not be connected. Please try again and ensure
                you choose a Business or Creator account.
              </p>
            )}
            {params.instagram === "configuration" && (
              <p
                role="alert"
                className="mb-6 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm font-medium text-[#9f3219]"
              >
                Instagram is not configured for the Brandforge Composio
                project. BrandForge needs its own project API key and Instagram
                auth config before you can continue.
              </p>
            )}
            {instagramConnection ? (
              <div className="flex flex-col gap-5 rounded-2xl border border-[#cfe8d4] bg-[#f2faf4] p-6 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-semibold text-[#276738]">
                    Instagram connected
                  </p>
                  <p className="mt-1 text-sm text-[#55735d]">
                    {instagramConnection.account_name
                      ? `@${instagramConnection.account_name.replace(/^@/, "")}`
                      : "Professional account verified"}
                  </p>
                </div>
                <Link
                  href={`/app/onboarding?brandId=${brand.id}&step=complete&instagram=active`}
                  className="inline-flex h-12 items-center justify-center rounded-full bg-[#171716] px-6 font-semibold text-white"
                >
                  Finish setup <ArrowRight className="ml-2" size={18} />
                </Link>
              </div>
            ) : (
              <form
                action={`/app/settings/connections/instagram/start?returnTo=onboarding&brandId=${brand.id}`}
                method="post"
              >
                <Button size="lg" type="submit">
                  <Camera size={18} /> Connect Instagram
                </Button>
              </form>
            )}
            <p className="mt-5 text-sm leading-6 text-[#77736b]">
              Instagram publishing requires a professional Business or Creator
              account connected to a Facebook Page.
            </p>
          </div>
        </Card>
      )}
      {step === "complete" && brand && instagramConnection && (
        <Card className="overflow-hidden text-center">
          <div className="bg-[#171716] px-7 py-14 text-white sm:px-12">
            <span className="mx-auto grid size-16 place-items-center rounded-full bg-[#cbffb8] text-[#225b18]">
              <Check size={32} strokeWidth={2.5} />
            </span>
            <p className="mt-7 text-sm font-bold uppercase tracking-[.16em] text-[#cbffb8]">
              Setup complete
            </p>
            <h2 className="mx-auto mt-3 max-w-2xl text-4xl font-semibold tracking-[-.055em] sm:text-5xl">
              You’re all set up and ready to go.
            </h2>
            <p className="mx-auto mt-4 max-w-xl leading-7 text-white/65">
              BrandForge knows the brand and is connected to Instagram. You can
              now create, approve, schedule and publish content from one place.
            </p>
          </div>
          <div className="grid gap-5 p-7 sm:grid-cols-2 sm:p-10">
            <div className="rounded-2xl bg-[#f5f4ef] p-6 text-left">
              <p className="text-xs font-bold uppercase tracking-[.14em] text-[#77736b]">
                Brand
              </p>
              <p className="mt-2 text-lg font-semibold">{String(brand.name)}</p>
              <p className="mt-1 text-sm text-[#6c6962]">Profile confirmed</p>
            </div>
            <div className="rounded-2xl bg-[#f5f4ef] p-6 text-left">
              <p className="text-xs font-bold uppercase tracking-[.14em] text-[#77736b]">
                Instagram
              </p>
              <p className="mt-2 text-lg font-semibold">
                {instagramConnection.account_name
                  ? `@${instagramConnection.account_name.replace(/^@/, "")}`
                  : "Connected"}
              </p>
              <p className="mt-1 text-sm text-[#6c6962]">
                Ready for approved publishing
              </p>
            </div>
          </div>
          <div className="flex flex-wrap justify-center gap-3 px-7 pb-10">
            <form action={createStarterPosts.bind(null, String(brand.id))}>
              <OnboardingSubmitButton
                label="Let’s create posts"
                pendingLabel="Creating your first 3 posts…"
              />
            </form>
            <Link
              href="/app?setup=complete"
              className="inline-flex h-13 items-center rounded-full border border-[#d9d7d0] bg-white px-7 font-semibold"
            >
              Go to dashboard
            </Link>
          </div>
        </Card>
      )}
    </div>
  );
}

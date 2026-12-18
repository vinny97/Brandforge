import Link from "next/link";
import { AlertCircle, CheckCircle2, ChevronLeft, Zap } from "lucide-react";
import { FaLinkedinIn } from "react-icons/fa6";
import {
  SiFacebook,
  SiInstagram,
  SiTiktok,
  SiX,
  SiYoutube,
} from "react-icons/si";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { providerLabels, type AutopilotProvider } from "@/lib/autopilot/plans";
import {
  isAdaptiveAutopilotPolicyEnabled,
  isAdaptiveOnboardingEnabled,
} from "@/lib/config/features";
import { BusinessClassificationService } from "@/lib/content-intelligence/classification-service";
import {
  adaptiveAutopilotApprovalPolicy,
  suggestedAutopilotBusinessType,
} from "@/lib/content-intelligence/autopilot-policy";
import {
  activateAutopilotPlan,
  savePlanBusiness,
  savePlanCadence,
  savePlanPlatforms,
  savePlanPublishing,
} from "@/app/actions/autopilot";
import { Card } from "@/components/ui/card";
import { OnboardingSubmitButton } from "@/components/onboarding/onboarding-submit-button";
import { ActivateAutopilotForm } from "@/components/autopilot/activate-autopilot-form";
import { CadenceSelector } from "@/components/autopilot/cadence-selector";
import { ConnectedAccountAvatar } from "@/components/social/connected-account-avatar";

const businessTypes = [
  "SaaS",
  "Agency",
  "Ecommerce",
  "Local Business",
  "Creator",
  "Consultant",
  "Restaurant",
  "Gym",
  "Real Estate",
  "Healthcare",
  "Other",
];
const goals = [
  "Get more customers",
  "Drive website traffic",
  "Build trust",
  "Educate customers",
  "Launch products",
  "Generate leads",
  "Increase bookings",
  "Grow social following",
];
const channels: Array<{
  provider: AutopilotProvider;
  slug: string;
  Icon: typeof SiInstagram;
}> = [
  { provider: "INSTAGRAM", slug: "instagram", Icon: SiInstagram },
  { provider: "TIKTOK", slug: "tiktok", Icon: SiTiktok },
  { provider: "LINKEDIN", slug: "linkedin", Icon: FaLinkedinIn },
  { provider: "TWITTER", slug: "twitter", Icon: SiX },
  { provider: "YOUTUBE", slug: "youtube", Icon: SiYoutube },
  { provider: "FACEBOOK", slug: "facebook", Icon: SiFacebook },
];

function stepNumber(value: string | undefined) {
  return Math.min(5, Math.max(1, Number(value ?? 1) || 1));
}

function businessModelLabel(model: string) {
  if (model === "saas") return "SaaS";
  return model.replaceAll("_", " ");
}

export default async function AutopilotSetupPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const user = await requireUser();
  const params = await searchParams;
  if (!params.plan)
    return (
      <div className="mx-auto max-w-2xl py-12 text-center">
        <h1 className="text-3xl font-semibold">
          Choose a brand to start Autopilot.
        </h1>
        <Link
          href="/app/autopilot"
          className="mt-5 inline-flex font-semibold text-[#75479a]"
        >
          Back to Autopilot
        </Link>
      </div>
    );
  const admin = createSupabaseAdminClient();
  const { data: plan, error } = await admin
    .from("autopilot_plans")
    .select("*,brands(id,name,onboarding_status)")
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
  const brandRecord = plan.brands as {
    id: string;
    name: string;
    onboarding_status?: string;
  } | null;
  if (
    brandRecord?.onboarding_status &&
    !["REVIEW_REQUIRED", "COMPLETE"].includes(brandRecord.onboarding_status)
  ) {
    return (
      <div className="mx-auto max-w-2xl py-12 text-center">
        <h1 className="text-3xl font-semibold">
          Complete your brand profile first.
        </h1>
        <p className="mt-3 text-sm text-[#6c6962]">
          BrandForge needs a completed brand profile for {brandRecord.name}{" "}
          before Autopilot can be configured.
        </p>
        <Link
          href={`/app/onboarding?brandId=${encodeURIComponent(brandRecord.id)}`}
          className="mt-6 inline-flex rounded-full bg-[#201f29] px-6 py-3 text-sm font-semibold text-white"
        >
          Complete brand profile
        </Link>
      </div>
    );
  }
  if (plan.state === "ACTIVE")
    return (
      <div className="mx-auto max-w-2xl py-12 text-center">
        <h1 className="text-3xl font-semibold">
          Autopilot is already running.
        </h1>
        <Link
          href={`/app/autopilot?plan=${plan.id}`}
          className="mt-5 inline-flex font-semibold text-[#75479a]"
        >
          Open Autopilot
        </Link>
      </div>
    );
  const step = stepNumber(params.step);
  const failedChannel = channels.find(
    ({ slug }) =>
      params[slug] === "failed" || params[slug] === "configuration",
  );
  const errorMessage =
    params.error ||
    (failedChannel
      ? params[failedChannel.slug] === "configuration"
        ? `${providerLabels[failedChannel.provider]} connection is not configured in this environment yet.`
        : `We couldn't connect ${providerLabels[failedChannel.provider]}. Please try again or check your account permissions.`
      : null);
  const adaptiveOnboardingEnabled = isAdaptiveOnboardingEnabled();
  const adaptiveAutopilotPolicyEnabled = isAdaptiveAutopilotPolicyEnabled();
  const [{ data: connections }, { data: selectedPlatforms }, classification] =
    await Promise.all([
      admin
        .from("social_connections")
        .select("id,provider,status,account_name,metadata")
        .eq("workspace_id", plan.workspace_id)
        .in(
          "provider",
          channels.map((channel) => channel.provider),
        )
        .order("updated_at", { ascending: false }),
      admin
        .from("autopilot_plan_platforms")
        .select("provider")
        .eq("plan_id", plan.id),
      adaptiveOnboardingEnabled || adaptiveAutopilotPolicyEnabled
        ? new BusinessClassificationService(admin).get(plan.brand_id)
        : Promise.resolve(null),
    ]);
  const suggestedBusinessType = adaptiveOnboardingEnabled
    ? suggestedAutopilotBusinessType(classification)
    : null;
  const approvalPolicy = adaptiveAutopilotPolicyEnabled
    ? adaptiveAutopilotApprovalPolicy(classification)
    : null;
  const selected = new Set(
    (selectedPlatforms ?? []).map((item) => item.provider),
  );
  const brand = plan.brands as { id: string; name: string } | null;
  const backHref =
    step === 1
      ? `/app/autopilot?brand=${brand?.id ?? ""}`
      : `/app/autopilot/setup?plan=${plan.id}&step=${step - 1}`;
  return (
    <div className="mx-auto max-w-3xl pb-12">
      <div className="mb-10 flex items-center justify-between gap-4">
        <Link
          href={backHref}
          className="inline-flex items-center gap-1 text-sm font-semibold text-[#777382]"
        >
          <ChevronLeft size={16} /> Back
        </Link>
        <p className="text-sm font-bold text-[#75479a]">Step {step} of 5</p>
      </div>
      <div
        className="mb-9 grid grid-cols-5 gap-2"
        aria-label="Autopilot setup progress"
      >
        {Array.from({ length: 5 }, (_, index) => (
          <span
            key={index}
            className={`h-1.5 rounded-full ${index < step ? "bg-[#ff5c35]" : "bg-[#dedbe4]"}`}
          />
        ))}
      </div>
      {errorMessage && (
        <div
          role="alert"
          className="mb-6 flex items-start gap-3 rounded-2xl border border-[#f2c6bb] bg-[#fff5f2] px-5 py-4 text-sm text-[#8a2f1b]"
        >
          <AlertCircle size={18} className="mt-0.5 shrink-0" />
          <div className="space-y-1">
            <p className="font-semibold">Autopilot couldn&apos;t continue</p>
            <p className="leading-5">{errorMessage}</p>
          </div>
        </div>
      )}
      {step === 1 && (
        <section className="text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#fff0eb] text-[#ff5c35]">
            <Zap />
          </span>
          <p className="mt-5 text-xs font-bold uppercase tracking-[.16em] text-[#9161b0]">
            Let&apos;s build your Weekly Plan
          </p>
          <h1 className="mt-2 text-4xl font-semibold tracking-[-.055em]">
            Tell us about {brand?.name ?? "your business"}.
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[#6c6962]">
            This helps BrandForge choose useful content without making you learn
            a marketing system.
          </p>
          <Card className="mt-8 p-6 text-left sm:p-8">
            <form
              action={savePlanBusiness.bind(null, plan.id)}
              className="grid gap-7"
            >
              <fieldset>
                <legend className="text-lg font-semibold">
                  What type of business are you?
                </legend>
                {classification && suggestedBusinessType && (
                  <div className="mt-4 rounded-xl border border-[#e4d7eb] bg-[#fcf8fd] p-4 text-sm text-[#514b59]">
                    <p className="font-semibold text-[#302c36]">
                      Suggested from your website:{" "}
                      {businessModelLabel(classification.businessModel)}
                    </p>
                    <p className="mt-1 leading-5">
                      We found this across{" "}
                      {classification.sourceEvidence.length} website{" "}
                      {classification.sourceEvidence.length === 1
                        ? "page"
                        : "pages"}
                      . It is preselected below, and you can change it at any
                      time.
                    </p>
                  </div>
                )}
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {businessTypes.map((option) => (
                    <label
                      key={option}
                      className="cursor-pointer rounded-xl border border-[#ded9e1] px-4 py-3 has-[:checked]:border-[#ff5c35] has-[:checked]:bg-[#fff7f4]"
                    >
                      <input
                        className="mr-3 accent-[#ff5c35]"
                        type="radio"
                        name="businessType"
                        value={option}
                        defaultChecked={
                          plan.business_type === option ||
                          (!plan.business_type &&
                            suggestedBusinessType === option)
                        }
                      />
                      {option}
                    </label>
                  ))}
                </div>
              </fieldset>
              <fieldset>
                <legend className="text-lg font-semibold">
                  What are your main goals?
                </legend>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {goals.map((goal) => (
                    <label
                      key={goal}
                      className="cursor-pointer rounded-xl border border-[#ded9e1] px-4 py-3 has-[:checked]:border-[#ff5c35] has-[:checked]:bg-[#fff7f4]"
                    >
                      <input
                        className="mr-3 accent-[#ff5c35]"
                        type="checkbox"
                        name="goals"
                        value={goal}
                        defaultChecked={(plan.goals ?? []).includes(goal)}
                      />
                      {goal}
                    </label>
                  ))}
                </div>
              </fieldset>
              <OnboardingSubmitButton
                label="Continue"
                pendingLabel="Saving your plan…"
              />
            </form>
          </Card>
        </section>
      )}
      {step === 2 && (
        <section className="text-center">
          <h1 className="text-4xl font-semibold tracking-[-.055em]">
            How active do you want to be?
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[#6c6962]">
            BrandForge will keep the plan full at the pace you choose.
          </p>
          <Card className="mt-8 p-6 text-left sm:p-8">
            <form
              action={savePlanCadence.bind(null, plan.id)}
              className="grid gap-3"
            >
              <CadenceSelector defaultPostsPerWeek={plan.posts_per_week} />
              <OnboardingSubmitButton
                label="Choose platforms"
                pendingLabel="Saving your plan…"
              />
            </form>
          </Card>
        </section>
      )}
      {step === 3 && (
        <section className="text-center">
          <h1 className="text-4xl font-semibold tracking-[-.055em]">
            Choose your platforms.
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[#6c6962]">
            Connect accounts here, then select where BrandForge should adapt
            every content opportunity.
          </p>
          <Card className="mt-8 p-6 text-left sm:p-8">
            <div className="grid gap-3">
              {channels.map(({ provider, slug, Icon }) => {
                const connection = (connections ?? []).find(
                  (item) =>
                    item.provider === provider && item.status === "ACTIVE",
                );
                return (
                  <div
                    key={provider}
                    className="flex flex-col gap-4 rounded-2xl border border-[#e4e0e7] p-5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <label className="flex cursor-pointer items-center gap-4">
                      <input
                        className="accent-[#ff5c35]"
                        form="autopilot-platforms-form"
                        type="checkbox"
                        name="providers"
                        value={provider}
                        defaultChecked={selected.has(provider)}
                        disabled={!connection}
                      />
                      <ConnectedAccountAvatar
                        accountName={connection?.account_name}
                        metadata={connection?.metadata}
                        fallback={<Icon size={20} />}
                        className="grid size-10 place-items-center rounded-xl bg-[#f5f2f7]"
                      />
                      <span>
                        <strong className="block">
                          {providerLabels[provider]}
                        </strong>
                        <span className="mt-1 block text-xs text-[#777382]">
                          {connection
                            ? connection.account_name
                              ? `@${connection.account_name.replace(/^@/, "")}`
                              : "Connected"
                            : "Connect to include this platform"}
                        </span>
                      </span>
                    </label>
                    {connection ? (
                      <span className="inline-flex items-center gap-1 self-start rounded-full bg-[#eaf7ee] px-3 py-1.5 text-xs font-bold text-[#2f7046]">
                        <CheckCircle2 size={14} /> Connected
                      </span>
                    ) : (
                      <form
                        action={`/app/settings/connections/${slug}/start?returnTo=autopilot&planId=${encodeURIComponent(plan.id)}&workspaceId=${encodeURIComponent(plan.workspace_id)}`}
                        method="post"
                      >
                        <button
                          type="submit"
                          className="h-10 rounded-full border border-[#d9d4df] px-4 text-sm font-semibold"
                        >
                          Connect
                        </button>
                      </form>
                    )}
                  </div>
                );
              })}
              <p className="mt-2 text-xs text-[#777382]">
                At least one selected account must be connected. You can add
                more later.
              </p>
              <form
                id="autopilot-platforms-form"
                action={savePlanPlatforms.bind(null, plan.id)}
              >
                <OnboardingSubmitButton
                  label="Continue"
                  pendingLabel="Saving your platforms…"
                />
              </form>
            </div>
          </Card>
        </section>
      )}
      {step === 4 && (
        <section className="text-center">
          <h1 className="text-4xl font-semibold tracking-[-.055em]">
            How would you like BrandForge to publish?
          </h1>
          <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[#6c6962]">
            You can change this later. Automatic publishing runs only where a
            publisher integration is available.
          </p>
          <Card className="mt-8 p-6 text-left sm:p-8">
            <form
              action={savePlanPublishing.bind(null, plan.id)}
              className="grid gap-4"
            >
              {approvalPolicy?.requiresApproval && (
                <div className="rounded-xl border border-[#f1d6c8] bg-[#fff7f1] p-4 text-sm text-[#70402e]">
                  <p className="font-semibold">
                    Review every post is required for now.
                  </p>
                  <p className="mt-1 leading-5">{approvalPolicy.reason}</p>
                </div>
              )}
              <label className="cursor-pointer rounded-2xl border border-[#ded9e1] p-5 has-[:checked]:border-[#ff5c35] has-[:checked]:bg-[#fff7f4]">
                <input
                  className="mr-3 accent-[#ff5c35]"
                  type="radio"
                  name="approvalRequired"
                  value="true"
                  defaultChecked={
                    approvalPolicy?.requiresApproval || plan.approval_required
                  }
                />
                <strong>Review every post</strong>
                <span className="mt-2 block text-sm text-[#6c6962]">
                  We&apos;ll create everything. You approve before publishing.
                </span>
              </label>
              <label
                className={`rounded-2xl border border-[#ded9e1] p-5 has-[:checked]:border-[#ff5c35] has-[:checked]:bg-[#fff7f4] ${approvalPolicy?.requiresApproval ? "cursor-not-allowed opacity-50" : "cursor-pointer"}`}
              >
                <input
                  className="mr-3 accent-[#ff5c35]"
                  type="radio"
                  name="approvalRequired"
                  value="false"
                  defaultChecked={
                    !approvalPolicy?.requiresApproval && !plan.approval_required
                  }
                  disabled={approvalPolicy?.requiresApproval}
                />
                <strong>Publish automatically</strong>
                <span className="mt-2 block text-sm text-[#6c6962]">
                  BrandForge creates and publishes content where direct
                  publishing is available.
                </span>
              </label>
              <OnboardingSubmitButton
                label="Review Weekly Plan"
                pendingLabel="Saving your choice…"
              />
            </form>
          </Card>
        </section>
      )}
      {step === 5 && (
        <section className="text-center">
          <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#f1e7f8] text-[#75479a]">
            <CheckCircle2 />
          </span>
          <h1 className="mt-5 text-4xl font-semibold tracking-[-.055em]">
            Review your Weekly Plan
          </h1>
          <Card className="mt-8 p-6 text-left sm:p-8">
            <dl className="grid gap-5 text-sm">
              <div>
                <dt className="text-[#777382]">Business</dt>
                <dd className="mt-1 text-lg font-semibold">
                  {plan.business_type}
                </dd>
              </div>
              <div>
                <dt className="text-[#777382]">Goals</dt>
                <dd className="mt-1 font-semibold">
                  {(plan.goals ?? []).join(", ")}
                </dd>
              </div>
              <div>
                <dt className="text-[#777382]">Posting</dt>
                <dd className="mt-1 font-semibold">
                  {plan.posts_per_week} posts/week
                </dd>
              </div>
              <div>
                <dt className="text-[#777382]">Platforms</dt>
                <dd className="mt-1 font-semibold">
                  {[...selected]
                    .map(
                      (provider) =>
                        providerLabels[provider as AutopilotProvider],
                    )
                    .join(", ") || "Choose platforms"}
                </dd>
              </div>
              <div>
                <dt className="text-[#777382]">Approval</dt>
                <dd className="mt-1 font-semibold">
                  {approvalPolicy?.requiresApproval
                    ? "Required while your business profile is being confirmed"
                    : plan.approval_required
                      ? "Required"
                      : "Automatic where available"}
                </dd>
              </div>
            </dl>
            <ActivateAutopilotForm
              action={activateAutopilotPlan.bind(null, plan.id)}
              platforms={[...selected].map(
                (provider) => providerLabels[provider as AutopilotProvider],
              )}
            />
          </Card>
        </section>
      )}
    </div>
  );
}

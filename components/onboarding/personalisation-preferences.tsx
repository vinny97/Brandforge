import { saveOnboardingPreferences } from "@/app/actions/onboarding-preferences";
import { Card } from "@/components/ui/card";
import { OnboardingSubmitButton } from "./onboarding-submit-button";

const frequencies = [
  {
    value: "TWICE_WEEKLY",
    label: "2 times per week",
    detail: "A lighter, consistent presence",
  },
  {
    value: "THREE_WEEKLY",
    label: "3 times per week",
    detail: "Recommended for most businesses",
    recommended: true,
  },
  {
    value: "FIVE_WEEKLY",
    label: "5 times per week",
    detail: "Active weekday publishing",
  },
  {
    value: "DAILY",
    label: "Every day",
    detail: "Maximum consistency and visibility",
  },
  {
    value: "UNDECIDED",
    label: "I’ll decide later",
    detail: "You can set this anytime in settings",
  },
] as const;

const priorities = [
  "Educational content",
  "Products or services",
  "Offers and promotions",
  "Customer proof",
  "Founder or behind-the-scenes",
  "Industry insights",
] as const;

const approvals = [
  {
    value: "REVIEW_EVERYTHING",
    label: "Review everything before publishing",
  },
  {
    value: "AUTO_APPROVED_TYPES",
    label: "Automatically schedule approved content types",
  },
  {
    value: "FULL_AUTOPILOT_LATER",
    label: "I want full Autopilot later",
  },
] as const;

const visuals = [
  {
    value: "REAL_PHOTOS",
    label: "Use my real photos and products",
  },
  {
    value: "WEBSITE_ASSETS",
    label: "Use my website assets",
  },
  {
    value: "MIXED_TEMPLATES",
    label: "Mix real assets with designed templates",
    recommended: true,
  },
  {
    value: "AI_WHEN_HELPFUL",
    label: "Use creative AI visuals when helpful",
  },
] as const;

export function PersonalisationPreferences({
  brandId,
  returnTo,
  defaults,
}: {
  brandId: string;
  returnTo?: string;
  defaults?: {
    postingFrequency?: string | null;
    contentPriorities?: string[] | null;
    approvalPreference?: string | null;
    visualPreference?: string | null;
  };
}) {
  return (
    <div className="mx-auto max-w-3xl">
      <div className="text-center">
        <p className="text-xs font-bold uppercase tracking-[.16em] text-[#9161b0]">
          Your content
        </p>
        <h1 className="mt-2 text-4xl font-semibold tracking-[-.05em]">
          A few choices that shape your first week
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-sm leading-6 text-[#6c6962]">
          While BrandForge explores your website and market, tell us how you
          want to show up. You can change these later.
        </p>
      </div>

      <form action={saveOnboardingPreferences} className="mt-8 grid gap-5">
        <input type="hidden" name="brandId" value={brandId} />
        {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}

        <Card className="p-6">
          <h2 className="text-lg font-semibold">
            How often would you like BrandForge to post?
          </h2>
          <div className="mt-4 grid gap-2">
            {frequencies.map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#ebe6ea] p-4 has-[:checked]:border-[#c9a4df] has-[:checked]:bg-[#faf6ff]"
              >
                <input
                  type="radio"
                  name="postingFrequency"
                  value={option.value}
                  defaultChecked={
                    defaults?.postingFrequency === option.value ||
                    (!defaults?.postingFrequency &&
                      option.value === "THREE_WEEKLY")
                  }
                  className="mt-1"
                />
                <span>
                  <span className="block text-sm font-semibold">
                    {option.label}
                    {"recommended" in option && option.recommended
                      ? " · Recommended"
                      : ""}
                  </span>
                  <span className="mt-0.5 block text-xs text-[#6c6962]">
                    {option.detail}
                  </span>
                </span>
              </label>
            ))}
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-semibold">
            What should we post more often?
          </h2>
          <p className="mt-1 text-xs text-[#6c6962]">Choose up to three.</p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {priorities.map((priority) => (
              <label
                key={priority}
                className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#ebe6ea] px-3 py-3 text-sm has-[:checked]:border-[#c9a4df] has-[:checked]:bg-[#faf6ff]"
              >
                <input
                  type="checkbox"
                  name="contentPriorities"
                  value={priority}
                  defaultChecked={defaults?.contentPriorities?.includes(
                    priority,
                  )}
                />
                {priority}
              </label>
            ))}
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-semibold">How much control would you like?</h2>
          <div className="mt-4 grid gap-2">
            {approvals.map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#ebe6ea] p-4 has-[:checked]:border-[#c9a4df] has-[:checked]:bg-[#faf6ff]"
              >
                <input
                  type="radio"
                  name="approvalPreference"
                  value={option.value}
                  defaultChecked={
                    defaults?.approvalPreference === option.value ||
                    (!defaults?.approvalPreference &&
                      option.value === "REVIEW_EVERYTHING")
                  }
                  className="mt-1"
                />
                <span className="text-sm font-semibold">{option.label}</span>
              </label>
            ))}
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="text-lg font-semibold">
            Which visual style should BrandForge prioritise?
          </h2>
          <div className="mt-4 grid gap-2">
            {visuals.map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#ebe6ea] p-4 has-[:checked]:border-[#c9a4df] has-[:checked]:bg-[#faf6ff]"
              >
                <input
                  type="radio"
                  name="visualPreference"
                  value={option.value}
                  defaultChecked={
                    defaults?.visualPreference === option.value ||
                    (!defaults?.visualPreference &&
                      option.value === "MIXED_TEMPLATES")
                  }
                  className="mt-1"
                />
                <span className="text-sm font-semibold">
                  {option.label}
                  {"recommended" in option && option.recommended
                    ? " · Recommended"
                    : ""}
                </span>
              </label>
            ))}
          </div>
        </Card>

        <OnboardingSubmitButton
          label="Continue — build my first posts"
          pendingLabel="Saving your preferences…"
        />
      </form>
    </div>
  );
}

import { saveOnboardingPreferences } from "@/app/actions/onboarding-preferences";
import { Card } from "@/components/ui/card";
import { OnboardingSubmitButton } from "./onboarding-submit-button";

const mainGoals = [
  {
    value: "GET_CUSTOMERS",
    label: "Get more customers or enquiries",
    recommended: true,
  },
  {
    value: "BUILD_AWARENESS",
    label: "Build brand awareness",
  },
  {
    value: "PROMOTE_OFFERS",
    label: "Promote products, services or offers",
  },
  {
    value: "EDUCATE",
    label: "Educate my audience",
  },
  {
    value: "STAY_CONSISTENT",
    label: "Stay consistent online",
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

const frequencies = [
  { value: "TWICE_WEEKLY", label: "Twice a week" },
  { value: "THREE_WEEKLY", label: "A few times a week", recommended: true },
  { value: "FIVE_WEEKLY", label: "Weekdays" },
  { value: "DAILY", label: "Every day" },
] as const;

export function PersonalisationPreferences({
  brandId,
  returnTo,
  defaults,
}: {
  brandId: string;
  returnTo?: string;
  defaults?: {
    mainGoal?: string | null;
    postingFrequency?: string | null;
    contentPriorities?: string[] | null;
    visualPreference?: string | null;
    notes?: string | null;
  };
}) {
  return (
    <div>
      <form action={saveOnboardingPreferences} className="grid gap-4">
        <input type="hidden" name="brandId" value={brandId} />
        {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}

        <Card className="p-5 shadow-[0_12px_40px_rgba(35,31,49,.05)] sm:p-6">
          <h2 className="text-base font-semibold tracking-[-0.02em]">
            Main goal
          </h2>
          <div className="mt-4 grid gap-2">
            {mainGoals.map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#ebe6ea] p-4 has-[:checked]:border-[#c9a4df] has-[:checked]:bg-[#faf6ff]"
              >
                <input
                  type="radio"
                  name="mainGoal"
                  value={option.value}
                  defaultChecked={
                    defaults?.mainGoal === option.value ||
                    (!defaults?.mainGoal && option.value === "GET_CUSTOMERS")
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

        <Card className="p-5 shadow-[0_12px_40px_rgba(35,31,49,.05)] sm:p-6">
          <h2 className="text-base font-semibold tracking-[-0.02em]">
            How often should BrandForge post for you?
          </h2>
          <p className="mt-1 text-sm leading-6 text-[#6c6962]">
            We&apos;ll map a realistic first week. You can change this whenever
            you like.
          </p>
          <div className="mt-4 grid gap-2 sm:grid-cols-2">
            {frequencies.map((option) => (
              <label
                key={option.value}
                className="flex cursor-pointer items-center gap-3 rounded-2xl border border-[#ebe6ea] p-4 has-[:checked]:border-[#c9a4df] has-[:checked]:bg-[#faf6ff]"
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

        <Card className="p-5 shadow-[0_12px_40px_rgba(35,31,49,.05)] sm:p-6">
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
          <h2 className="text-lg font-semibold">
            Which visual style should we prioritise?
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

        <Card className="p-6">
          <h2 className="text-lg font-semibold">
            Anything else we should know?
          </h2>
          <p className="mt-1 text-xs text-[#6c6962]">Optional.</p>
          <textarea
            name="notes"
            rows={3}
            defaultValue={defaults?.notes ?? ""}
            placeholder="e.g. We’re launching a summer menu next week…"
            className="mt-4 w-full rounded-2xl border border-[#ebe6ea] bg-white px-4 py-3 text-sm leading-6 text-[#302b34] outline-none focus:border-[#c9a4df]"
          />
        </Card>

        <OnboardingSubmitButton
          label="Create my preview"
          pendingLabel="Preparing your content…"
        />
      </form>
    </div>
  );
}

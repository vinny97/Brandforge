import { confirmCoreBusinessProfile } from "@/app/actions/onboarding";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { TagMultiSelect } from "@/components/ui/tag-multi-select";
import { OnboardingSubmitButton } from "./onboarding-submit-button";

export type ProfileUnderstanding = {
  description?: string | null;
  offerings?: string[];
  category?: string | null;
  location?: string | null;
  confidenceLevel?: "HIGH" | "MEDIUM" | "LOW" | null;
  uncertaintyNotes?: string[];
};

export function CoreBusinessReview({
  brand,
  offerings,
  suggestedDescription,
  understanding,
  errorMessage,
  returnTo,
  runId,
}: {
  brand: Record<string, unknown>;
  offerings: Array<{ name: string; type: string; description: string | null }>;
  suggestedDescription?: string | null;
  /** Structured "what we understood" from multi-page synthesis. */
  understanding?: ProfileUnderstanding | null;
  errorMessage?: string | null;
  returnTo?: string;
  runId?: string;
}) {
  const offeringNames = offerings.map((item) => item.name).filter(Boolean);
  const descriptionValue = String(
    brand.short_description ??
      suggestedDescription ??
      understanding?.description ??
      "",
  );
  const lowConfidence =
    understanding?.confidenceLevel === "LOW" ||
    (!descriptionValue.trim() && offeringNames.length === 0);
  const mediumConfidence = understanding?.confidenceLevel === "MEDIUM";

  return (
    <div>
      <form action={confirmCoreBusinessProfile} className="grid gap-5">
        {errorMessage && (
          <p
            role="alert"
            className="rounded-2xl border border-[#f4c5b8] bg-[#fff1ed] px-4 py-3 text-sm font-medium text-[#9f3219]"
          >
            {errorMessage}
          </p>
        )}
        <input type="hidden" name="brandId" value={String(brand.id)} />
        {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
        {runId && <input type="hidden" name="runId" value={runId} />}

        {(lowConfidence || mediumConfidence) && (
          <div
            role="status"
            className={`rounded-2xl border px-4 py-3 text-sm leading-6 ${
              lowConfidence
                ? "border-[#f0d9a8] bg-[#fff8eb] text-[#7a5a1a]"
                : "border-[#e4d9f0] bg-[#f8f4fc] text-[#5c4a72]"
            }`}
          >
            <p className="font-semibold">
              {lowConfidence
                ? "We need one quick check — is this right?"
                : "Please check this — some details may need a quick edit."}
            </p>
            {understanding?.uncertaintyNotes?.length ? (
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs">
                {understanding.uncertaintyNotes.slice(0, 3).map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-xs">
                Edit anything that looks off before continuing — we only use
                what you confirm.
              </p>
            )}
          </div>
        )}

        <Card className="p-4 shadow-[0_12px_40px_rgba(35,31,49,.05)] sm:p-6">
          <h2 className="text-base font-semibold tracking-[-0.02em] text-[#2a2430]">
            What we understood
          </h2>
          <p className="mt-1 text-sm text-[#6c6962]">
            From your public website pages. Correct anything that isn&apos;t
            right.
          </p>

          <div className="mt-4 grid gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField label="Business name" htmlFor="name">
                <Input
                  id="name"
                  name="name"
                  required
                  defaultValue={String(brand.name ?? "")}
                />
              </FormField>
              <FormField label="Category" htmlFor="industry">
                <Input
                  id="industry"
                  name="industry"
                  required
                  defaultValue={String(
                    understanding?.category ?? brand.industry ?? "",
                  )}
                  placeholder="Restaurant, SaaS, local service…"
                />
              </FormField>
            </div>

            <FormField label="Website" htmlFor="websiteUrl">
              <Input
                id="websiteUrl"
                name="websiteUrl"
                type="url"
                inputMode="url"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                defaultValue={String(brand.website_url ?? "")}
              />
            </FormField>

            <FormField
              label="What the business does"
              htmlFor="shortDescription"
            >
              <Textarea
                id="shortDescription"
                name="shortDescription"
                required
                minLength={10}
                maxLength={500}
                defaultValue={descriptionValue}
                placeholder="e.g. Neighbourhood coffee shop known for flat whites, pastries and weekend brunch."
              />
              {!descriptionValue.trim() ? (
                <p className="mt-2 text-xs leading-5 text-[#74606A]">
                  We left this blank because we could not draft a confident
                  summary from the site. A short sentence in your own words
                  works best.
                </p>
              ) : (
                <p className="mt-2 text-xs leading-5 text-[#74606A]">
                  One factual sentence. This is what we use to sound like your
                  business in content.
                </p>
              )}
            </FormField>
          </div>

          {understanding?.location ? (
            <p className="mt-3 text-xs text-[#6c6962]">
              <span className="font-semibold text-[#2a2430]">
                Market / location:
              </span>{" "}
              {understanding.location}
            </p>
          ) : null}
        </Card>

        <Card className="p-4 shadow-[0_12px_40px_rgba(35,31,49,.05)] sm:p-6">
          <h2 className="text-base font-semibold tracking-[-0.02em] text-[#2a2430]">
            What you offer
          </h2>
          <p className="mt-1.5 text-sm text-[#6c6962]">
            Concrete products or services customers can buy or book — not page
            titles or slogans.
          </p>
          <div className="mt-4">
            <TagMultiSelect
              id="offerings"
              name="offerings"
              label="Products and services"
              defaultTags={
                offeringNames.length
                  ? offeringNames
                  : (understanding?.offerings ?? [])
              }
              placeholder="Add a product or service and press Enter"
              maxTags={24}
              hint="We only keep items we can support from your site. Type to add more."
            />
          </div>
        </Card>

        {errorMessage && (
          <p
            role="alert"
            className="rounded-2xl border border-[#f4c5b8] bg-[#fff1ed] px-4 py-3 text-sm font-medium text-[#9f3219]"
          >
            {errorMessage}
          </p>
        )}

        <OnboardingSubmitButton
          label="Confirm my business"
          pendingLabel="Saving your business…"
        />
      </form>
    </div>
  );
}

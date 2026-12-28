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
                ? "border-amber-200 bg-amber-50/70 text-amber-950"
                : "border-[#18181B]/[0.1] bg-[#F3F1EC] text-[#18181B]"
            }`}
          >
            <p className="font-semibold">
              {lowConfidence
                ? "We need one quick check — is this right?"
                : "Please check this — some details may need a quick edit."}
            </p>
            {understanding?.uncertaintyNotes?.length ? (
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-xs text-[#52525B]">
                {understanding.uncertaintyNotes.slice(0, 3).map((note) => (
                  <li key={note}>{note}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-xs text-[#52525B]">
                Edit anything that looks off before continuing — we only use
                what you confirm.
              </p>
            )}
          </div>
        )}

        <div className="grid gap-4 lg:grid-cols-[1.15fr_0.85fr] lg:items-start">
          <Card className="rounded-2xl border-[#18181B]/[0.09] bg-white p-5 shadow-[0_1px_2px_rgba(24,24,27,0.03)] sm:p-6">
            <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#18181B]">
              What we understood
            </h2>
            <p className="mt-1 text-sm text-[#71717A]">
              From your public website pages. Correct anything that isn&apos;t
              right.
            </p>

            <div className="mt-4 grid gap-3.5">
              <div className="grid gap-3.5 sm:grid-cols-2">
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
                  rows={3}
                  minLength={10}
                  maxLength={500}
                  defaultValue={descriptionValue}
                  placeholder="e.g. Neighbourhood coffee shop known for flat whites, pastries and weekend brunch."
                />
                {!descriptionValue.trim() ? (
                  <p className="mt-1.5 text-xs leading-5 text-[#71717A]">
                    We left this blank because we could not draft a confident
                    summary from the site. A short sentence in your own words
                    works best.
                  </p>
                ) : (
                  <p className="mt-1.5 text-xs leading-5 text-[#71717A]">
                    One factual sentence used to sound like your business.
                  </p>
                )}
              </FormField>
            </div>

            {understanding?.location ? (
              <p className="mt-3 text-xs text-[#71717A]">
                <span className="font-semibold text-[#18181B]">
                  Market / location:
                </span>{" "}
                {understanding.location}
              </p>
            ) : null}
          </Card>

          <div className="flex flex-col gap-4">
            <Card className="rounded-2xl border-[#18181B]/[0.09] bg-white p-5 shadow-[0_1px_2px_rgba(24,24,27,0.03)] sm:p-6">
              <h2 className="text-[15px] font-semibold tracking-[-0.015em] text-[#18181B]">
                What you offer
              </h2>
              <p className="mt-1 text-sm text-[#71717A]">
                Concrete products or services customers can buy or book.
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

            <OnboardingSubmitButton
              label="Confirm my business"
              pendingLabel="Saving your business…"
              className="w-full"
            />
          </div>
        </div>
      </form>
    </div>
  );
}

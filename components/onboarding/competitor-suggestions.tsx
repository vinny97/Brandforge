import {
  confirmOnboardingCompetitors,
  skipOnboardingCompetitors,
} from "@/app/actions/creative-intelligence";
import { OnboardingSubmitButton } from "@/components/onboarding/onboarding-submit-button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import type { CompetitorSuggestion } from "@/lib/creative-intelligence/competitor-suggestions";

export function CompetitorSuggestionsStep({
  brandId,
  suggestions,
  returnTo,
  countryCode = "GB",
}: {
  brandId: string;
  suggestions: CompetitorSuggestion[];
  returnTo?: string;
  countryCode?: string;
}) {
  return (
    <div className="mx-auto max-w-3xl">
      <div className="text-center">
        <p className="eyebrow mb-3">Creative intelligence</p>
        <h1 className="text-4xl font-semibold tracking-[-.055em]">
          Who should BrandForge learn from?
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-[#6c6962]">
          We found businesses competing for a similar audience. BrandForge learns
          creative strategies from public Meta ads when available — never cloning
          ads. Tracking uses an exact Ads Library page when possible, not a broad
          keyword search.
        </p>
      </div>

      <form action={confirmOnboardingCompetitors} className="mt-8 grid gap-5">
        <input type="hidden" name="brandId" value={brandId} />
        <input type="hidden" name="countryCode" value={countryCode} />
        {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}

        <div className="grid gap-3">
          {suggestions.map((suggestion) => {
            const payload = JSON.stringify({
              name: suggestion.name,
              domain: suggestion.domain,
              instagramHandle: suggestion.instagramHandle,
              metaPageId: suggestion.metaPageId,
              metaLibraryUrl: suggestion.metaLibraryUrl,
            });
            return (
              <Card key={suggestion.name} className="p-5">
                <label className="flex cursor-pointer gap-4">
                  <input
                    type="checkbox"
                    name="selectedCompetitor"
                    value={payload}
                    defaultChecked
                    className="mt-1 size-4 accent-[#ff5c35]"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{suggestion.name}</span>
                      {suggestion.domain && (
                        <span className="rounded-full bg-[#f0ecf5] px-2 py-0.5 text-[11px] font-bold text-[#75479a]">
                          {suggestion.domain}
                        </span>
                      )}
                      {suggestion.metaPageId ? (
                        <span className="rounded-full bg-[#edf7f0] px-2 py-0.5 text-[11px] font-bold text-[#2f7046]">
                          Page ready to track
                        </span>
                      ) : (
                        <span className="rounded-full bg-[#fff6e8] px-2 py-0.5 text-[11px] font-bold text-[#8a5a12]">
                          Needs Meta page URL
                        </span>
                      )}
                    </span>
                    <span className="mt-2 block text-sm leading-6 text-[#6c6962]">
                      {suggestion.similarityReason}
                    </span>
                    {suggestion.availabilityLabel && (
                      <span className="mt-2 block text-xs font-semibold text-[#777382]">
                        {suggestion.availabilityLabel}
                      </span>
                    )}
                  </span>
                </label>
              </Card>
            );
          })}
        </div>

        <Card className="p-5">
          <h2 className="text-lg font-semibold">Add another competitor</h2>
          <p className="mt-1 text-sm text-[#6c6962]">
            Optional. Best: paste their Meta Ad Library page URL (opens with
            “See all ads from this Page”). Website or Instagram handle alone
            saves them for later until we resolve an exact page.
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <FormField label="Competitor name" htmlFor="customCompetitorName">
              <Input
                id="customCompetitorName"
                name="customCompetitorName"
                placeholder="e.g. Northside Plumbing"
              />
            </FormField>
            <FormField label="Website domain" htmlFor="customCompetitorDomain">
              <Input
                id="customCompetitorDomain"
                name="customCompetitorDomain"
                placeholder="example.com"
              />
            </FormField>
            <FormField
              label="Instagram handle"
              htmlFor="customCompetitorHandle"
            >
              <Input
                id="customCompetitorHandle"
                name="customCompetitorHandle"
                placeholder="@handle"
              />
            </FormField>
            <FormField
              label="Meta Ad Library URL"
              htmlFor="customMetaLibraryUrl"
            >
              <Input
                id="customMetaLibraryUrl"
                name="customMetaLibraryUrl"
                type="url"
                placeholder="https://www.facebook.com/ads/library/..."
              />
            </FormField>
          </div>
        </Card>

        <OnboardingSubmitButton
          label="Save competitors and continue"
          pendingLabel="Saving competitors…"
        />
      </form>

      <form action={skipOnboardingCompetitors} className="mt-4 text-center">
        <input type="hidden" name="brandId" value={brandId} />
        {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
        <button
          type="submit"
          className="text-sm font-semibold text-[#6c6962] underline-offset-4 hover:underline"
        >
          Skip for now
        </button>
      </form>
    </div>
  );
}

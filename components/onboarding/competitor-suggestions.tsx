import {
  confirmOnboardingCompetitors,
  skipOnboardingCompetitors,
} from "@/app/actions/creative-intelligence";
import { OnboardingSubmitButton } from "@/components/onboarding/onboarding-submit-button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import type { CompetitorSuggestion } from "@/lib/creative-intelligence/competitor-suggestions";

function CompetitorCard({
  suggestion,
  defaultChecked,
}: {
  suggestion: CompetitorSuggestion;
  defaultChecked: boolean;
}) {
  const ci = Boolean(suggestion.creativeIntelligenceEligible);
  const payload = JSON.stringify({
    name: suggestion.name,
    domain: suggestion.domain,
    instagramHandle: suggestion.instagramHandle,
    metaPageId: suggestion.metaPageId,
    metaLibraryUrl: suggestion.metaLibraryUrl,
  });
  return (
    <Card className="p-5">
      <label className="flex cursor-pointer gap-4">
        <input
          type="checkbox"
          name="selectedCompetitor"
          value={payload}
          defaultChecked={defaultChecked}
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
            {ci ? (
              <span className="rounded-full bg-[#edf7f0] px-2 py-0.5 text-[11px] font-bold text-[#2f7046]">
                {suggestion.metaAdsAvailable
                  ? "Creative Intelligence ready"
                  : "Meta page ready"}
              </span>
            ) : (
              <span className="rounded-full bg-[#fff6e8] px-2 py-0.5 text-[11px] font-bold text-[#8a5a12]">
                Direct competitor
              </span>
            )}
            {suggestion.discoverySource === "AI_FALLBACK" && (
              <span className="rounded-full bg-[#f3f0ea] px-2 py-0.5 text-[11px] font-bold text-[#6c6962]">
                Unverified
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
}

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
  const direct = suggestions.filter(
    (item) => item.group !== "creative_intelligence",
  );
  const creative = suggestions.filter(
    (item) => item.group === "creative_intelligence",
  );
  // If grouping missing, treat all as direct but still show once.
  const directList = direct.length || creative.length ? direct : suggestions;
  const creativeList = creative;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="text-center">
        <p className="eyebrow mb-3">Market &amp; creative intelligence</p>
        <h1 className="text-4xl font-semibold tracking-[-.055em]">
          Who should BrandForge learn from?
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-[#6c6962]">
          We find real competitors from live search, then check Meta Ads Library
          where possible. Direct competitors are useful even without ads.
          Creative Intelligence peers have a Meta page we can monitor.
        </p>
      </div>

      <form action={confirmOnboardingCompetitors} className="mt-8 grid gap-5">
        <input type="hidden" name="brandId" value={brandId} />
        <input type="hidden" name="countryCode" value={countryCode} />
        {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}

        {directList.length > 0 && (
          <section className="grid gap-3">
            <h2 className="text-left text-sm font-bold uppercase tracking-[0.12em] text-[#74606A]">
              Nearby or direct competitors
            </h2>
            {directList.map((suggestion) => (
              <CompetitorCard
                key={`direct-${suggestion.name}-${suggestion.domain ?? ""}`}
                suggestion={suggestion}
                defaultChecked
              />
            ))}
          </section>
        )}

        {creativeList.length > 0 && (
          <section className="grid gap-3">
            <h2 className="text-left text-sm font-bold uppercase tracking-[0.12em] text-[#74606A]">
              Creative Intelligence competitors
            </h2>
            <p className="text-left text-sm text-[#6c6962]">
              These have a Meta page BrandForge can use for public-ad creative
              learning. Nothing is cloned.
            </p>
            {creativeList.map((suggestion) => (
              <CompetitorCard
                key={`ci-${suggestion.name}-${suggestion.domain ?? ""}`}
                suggestion={suggestion}
                defaultChecked
              />
            ))}
          </section>
        )}

        <Card className="p-5">
          <h2 className="text-lg font-semibold">Add another competitor</h2>
          <p className="mt-1 text-sm text-[#6c6962]">
            Optional. Best: paste their Meta Ad Library page URL. Website alone
            still saves them as a direct competitor.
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
        <OnboardingSubmitButton
          label="Skip for now"
          pendingLabel="Continuing…"
          variant="ghost"
          className="h-auto w-auto bg-transparent px-2 py-1 text-sm font-semibold text-[#6c6962] underline-offset-4 hover:bg-transparent hover:underline sm:w-auto"
        />
      </form>
    </div>
  );
}

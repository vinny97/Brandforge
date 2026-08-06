import { confirmCoreBusinessProfile } from "@/app/actions/onboarding";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { OnboardingSubmitButton } from "./onboarding-submit-button";

export function CoreBusinessReview({
  brand,
  offerings,
  suggestedDescription,
  errorMessage,
  returnTo,
}: {
  brand: Record<string, unknown>;
  offerings: Array<{ name: string; type: string; description: string | null }>;
  suggestedDescription?: string | null;
  errorMessage?: string | null;
  returnTo?: string;
}) {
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
        <Card className="p-6 shadow-[0_12px_40px_rgba(35,31,49,.05)]">
          <h2 className="text-base font-semibold tracking-[-0.02em] text-[#2a2430]">
            About your business
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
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
                defaultValue={String(brand.industry ?? "")}
                placeholder="Restaurant, SaaS, local service…"
              />
            </FormField>
          </div>
          <FormField label="Website" htmlFor="websiteUrl">
            <Input
              id="websiteUrl"
              name="websiteUrl"
              defaultValue={String(brand.website_url ?? "")}
            />
          </FormField>
          <FormField label="What the business does" htmlFor="shortDescription">
            <Textarea
              id="shortDescription"
              name="shortDescription"
              required
              maxLength={500}
              defaultValue={String(
                brand.short_description ?? suggestedDescription ?? "",
              )}
              placeholder="e.g. Neighbourhood dessert spot known for waffles, crepes and milkshakes."
            />
            {!String(
              brand.short_description ?? suggestedDescription ?? "",
            ).trim() ? (
              <p className="mt-2 text-xs leading-5 text-[#74606A]">
                We left this blank because we could not draft a clear summary
                from the site yet. A short sentence in your own words works
                best.
              </p>
            ) : (
              <p className="mt-2 text-xs leading-5 text-[#74606A]">
                Edit freely. This is what we will use to sound like your
                business in content.
              </p>
            )}
          </FormField>
        </Card>
        <Card className="p-6 shadow-[0_12px_40px_rgba(35,31,49,.05)]">
          <h2 className="text-base font-semibold tracking-[-0.02em] text-[#2a2430]">
            What you offer
          </h2>
          <p className="mt-1.5 text-sm text-[#6c6962]">
            Keep the relevant discoveries, or add your own. Separate items with
            commas or new lines.
          </p>
          <FormField label="Confirmed offerings" htmlFor="offerings">
            <Textarea
              id="offerings"
              name="offerings"
              defaultValue={offerings.map((item) => item.name).join("\n")}
              placeholder={"Waffles\nCrepes\nMilkshakes"}
            />
          </FormField>
        </Card>
        <OnboardingSubmitButton
          label="Confirm and continue"
          pendingLabel="Saving your business…"
        />
      </form>
    </div>
  );
}

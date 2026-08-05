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
    <div className="mx-auto max-w-4xl">
      <div className="text-center">
        <p className="eyebrow mb-3">Review your profile</p>
        <h1 className="text-4xl font-semibold tracking-[-.055em]">
          Does this look like your business?
        </h1>
        <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-[#6c6962]">
          Confirm the essentials now. Next we&apos;ll ask how often you want to
          post, then build your first content plan. BrandForge will never
          silently replace the details you confirm.
        </p>
      </div>
      <form action={confirmCoreBusinessProfile} className="mt-8 grid gap-6">
        {errorMessage && (
          <p
            role="alert"
            className="rounded-xl border border-[#f4c5b8] bg-[#fff1ed] px-4 py-3 text-sm font-medium text-[#9f3219]"
          >
            {errorMessage}
          </p>
        )}
        <input type="hidden" name="brandId" value={String(brand.id)} />
        {returnTo && <input type="hidden" name="returnTo" value={returnTo} />}
        <Card className="p-6">
          <h2 className="text-xl font-semibold">Your business</h2>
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
        <Card className="p-6">
          <h2 className="text-xl font-semibold">Products and services</h2>
          <p className="mt-2 text-sm text-[#6c6962]">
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
          label="Continue to content preferences"
          pendingLabel="Saving your business…"
        />
      </form>
    </div>
  );
}

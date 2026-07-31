import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { saveBrandProfile } from "@/app/actions/onboarding";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";
import { BrandImageLibrary } from "@/components/brand/brand-image-library";
import { BrandSocialProfiles } from "@/components/brand/brand-social-profiles";
import { BrandTypography } from "@/components/brand/brand-typography";
import { getBrandLibraryData } from "@/lib/brand-library/data";

export default async function BrandDetailPage({
  params,
}: {
  params: Promise<{ brandId: string }>;
}) {
  const user = await requireUser();
  const { brandId } = await params;
  const { data: brand, error } = await createSupabaseAdminClient()
    .from("brands")
    .select("*")
    .eq("id", brandId)
    .single();
  if (error || !brand) notFound();
  await requireWorkspaceAccess(user.id, brand.workspace_id);
  const library = await getBrandLibraryData({
    workspaceId: brand.workspace_id,
    brandId: brand.id,
  });
  return (
    <div className="mx-auto max-w-6xl pb-12">
      <p className="eyebrow mb-3">Brand profile</p>
      <h1 className="text-4xl font-semibold tracking-[-.05em]">{brand.name}</h1>
      <p className="mt-2 text-[#6c6962]">
        Updates shape new work only. Existing creative versions stay unchanged.
      </p>

      <div className="mt-8">
        <BrandImageLibrary brandId={brand.id} assets={library.assets} />
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-2">
        <BrandSocialProfiles
          brandId={brand.id}
          connectedProfiles={library.connectedProfiles}
          scannedProfiles={library.scannedProfiles}
          manualProfiles={library.manualProfiles}
        />
        <BrandTypography
          brandId={brand.id}
          headingFont={brand.heading_font}
          bodyFont={brand.body_font}
          websiteUrl={brand.website_url}
        />
      </div>

      <Card className="mx-auto mt-8 max-w-4xl p-6 sm:p-9">
        <div className="mb-7">
          <p className="eyebrow mb-2">Brand details</p>
          <h2 className="text-2xl font-semibold tracking-[-.04em]">
            Business and creative direction
          </h2>
        </div>
        <form action={saveBrandProfile} className="grid gap-6">
          <input type="hidden" name="brandId" value={brand.id} />
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Business name" htmlFor="name">
              <Input id="name" name="name" defaultValue={brand.name} />
            </FormField>
            <FormField label="Website" htmlFor="websiteUrl">
              <Input
                id="websiteUrl"
                name="websiteUrl"
                defaultValue={brand.website_url || ""}
              />
            </FormField>
            <FormField label="Industry" htmlFor="industry">
              <Input
                id="industry"
                name="industry"
                defaultValue={brand.industry || ""}
              />
            </FormField>
            <FormField label="Default CTA" htmlFor="defaultCallToAction">
              <Input
                id="defaultCallToAction"
                name="defaultCallToAction"
                defaultValue={brand.default_call_to_action || ""}
              />
            </FormField>
          </div>
          <FormField label="Short description" htmlFor="shortDescription">
            <Input
              id="shortDescription"
              name="shortDescription"
              defaultValue={brand.short_description || ""}
            />
          </FormField>
          <FormField label="Detailed description" htmlFor="detailedDescription">
            <Textarea
              id="detailedDescription"
              name="detailedDescription"
              defaultValue={brand.detailed_description || ""}
            />
          </FormField>
          <FormField label="Audience" htmlFor="targetAudience">
            <Textarea
              id="targetAudience"
              name="targetAudience"
              defaultValue={brand.target_audience || ""}
            />
          </FormField>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Voice" htmlFor="brandVoice">
              <Input
                id="brandVoice"
                name="brandVoice"
                defaultValue={brand.brand_voice || ""}
              />
            </FormField>
            <FormField label="Visual style" htmlFor="visualStyle">
              <Input
                id="visualStyle"
                name="visualStyle"
                defaultValue={brand.visual_style || ""}
              />
            </FormField>
          </div>
          <div className="grid gap-5 sm:grid-cols-3">
            {[
              ["Primary", "primaryColour", brand.primary_colour],
              ["Secondary", "secondaryColour", brand.secondary_colour],
              ["Accent", "accentColour", brand.accent_colour],
            ].map(([label, name, value]) => (
              <FormField key={name} label={`${label} colour`} htmlFor={name}>
                <Input id={name} name={name} defaultValue={value} />
              </FormField>
            ))}
          </div>
          <FormField label="Guidelines" htmlFor="brandGuidelines">
            <Textarea
              id="brandGuidelines"
              name="brandGuidelines"
              defaultValue={brand.brand_guidelines || ""}
            />
          </FormField>
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField label="Required phrases" htmlFor="requiredPhrases">
              <Textarea
                id="requiredPhrases"
                name="requiredPhrases"
                defaultValue={(brand.required_phrases || []).join("\n")}
              />
            </FormField>
            <FormField label="Prohibited words" htmlFor="prohibitedWords">
              <Textarea
                id="prohibitedWords"
                name="prohibitedWords"
                defaultValue={(brand.prohibited_words || []).join("\n")}
              />
            </FormField>
          </div>
          <Button className="w-fit" type="submit">
            Save brand
          </Button>
        </form>
      </Card>
    </div>
  );
}

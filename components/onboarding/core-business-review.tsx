import { confirmCoreBusinessProfile } from "@/app/actions/onboarding";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { OnboardingSubmitButton } from "./onboarding-submit-button";

export function CoreBusinessReview({
  brand,
  sources,
  assets,
  offerings,
  returnTo,
}: {
  brand: Record<string, unknown>;
  sources: Array<{ id: string; source_url: string; platform: string | null; status: string }>;
  assets: Array<{ id: string; candidate_url: string; candidate_type: string; approval_status: string }>;
  offerings: Array<{ name: string; type: string; description: string | null }>;
  returnTo?: string;
}) {
  return <div className="mx-auto max-w-4xl"><div className="text-center"><p className="eyebrow mb-3">Review your profile</p><h1 className="text-4xl font-semibold tracking-[-.055em]">Does this look like your business?</h1><p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-[#6c6962]">Confirm the essentials now. BrandForge will never silently replace the details you confirm.</p></div><form action={confirmCoreBusinessProfile} className="mt-8 grid gap-6"><input type="hidden" name="brandId" value={String(brand.id)} />{returnTo && <input type="hidden" name="returnTo" value={returnTo} />}<Card className="p-6"><h2 className="text-xl font-semibold">Your business</h2><div className="mt-5 grid gap-4 sm:grid-cols-2"><FormField label="Business name" htmlFor="name"><Input id="name" name="name" required defaultValue={String(brand.name ?? "")} /></FormField><FormField label="Category" htmlFor="industry"><Input id="industry" name="industry" required defaultValue={String(brand.industry ?? "")} placeholder="Restaurant, SaaS, local service…" /></FormField></div><FormField label="Website" htmlFor="websiteUrl"><Input id="websiteUrl" name="websiteUrl" defaultValue={String(brand.website_url ?? "")} /></FormField><FormField label="What the business does" htmlFor="shortDescription"><Textarea id="shortDescription" name="shortDescription" required maxLength={500} defaultValue={String(brand.short_description ?? "")} placeholder="Describe what you offer in one or two clear sentences." /></FormField></Card><Card className="p-6"><h2 className="text-xl font-semibold">Products and services</h2><p className="mt-2 text-sm text-[#6c6962]">Keep the relevant discoveries, or add your own. Separate items with commas or new lines.</p><FormField label="Confirmed offerings" htmlFor="offerings"><Textarea id="offerings" name="offerings" defaultValue={offerings.map((item) => item.name).join("\n")} placeholder="Waffles\nCrepes\nMilkshakes" /></FormField></Card><Card className="p-6"><h2 className="text-xl font-semibold">Sources and visual candidates</h2><div className="mt-4 grid gap-3 sm:grid-cols-2">{sources.length ? sources.map((source) => <label key={source.id} className="flex gap-3 rounded-xl border border-[#e5e1d9] p-3 text-sm"><input type="checkbox" name="confirmedSourceIds" value={source.id} defaultChecked={source.status !== "REJECTED"} /><span className="min-w-0"><strong className="block">{source.platform ?? "Website"}</strong><span className="block truncate text-[#6c6962]">{source.source_url}</span></span></label>) : <p className="text-sm text-[#6c6962]">You can add sources later.</p>}</div>{assets.length > 0 && <div className="mt-5 grid gap-2 sm:grid-cols-2">{assets.map((asset) => <label key={asset.id} className="flex items-center gap-3 rounded-xl border border-[#e5e1d9] p-3 text-sm"><input type="checkbox" name="confirmedAssetIds" value={asset.id} /><span><strong>{asset.candidate_type}</strong><span className="ml-2 text-[#6c6962]">Approve this candidate</span></span></label>)}</div>}</Card><OnboardingSubmitButton label="Continue to BrandForge" pendingLabel="Preparing your workspace…" /></form></div>;
}

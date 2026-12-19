import Link from "next/link";
import type { ReactNode } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  ExternalLink,
  Image as ImageIcon,
  Palette,
  Pencil,
  Share2,
  Type,
} from "lucide-react";
import { notFound } from "next/navigation";
import { saveBrandProfile } from "@/app/actions/onboarding";
import { BrandImageLibrary } from "@/components/brand/brand-image-library";
import { BrandSocialProfiles } from "@/components/brand/brand-social-profiles";
import { BrandTypography } from "@/components/brand/brand-typography";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormField } from "@/components/ui/form-field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { getBrandLibraryData } from "@/lib/brand-library/data";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

function formatUpdatedAt(value: string) {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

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
  const readyAssets = library.assets.filter(
    (asset) =>
      asset.approval_status === "APPROVED" &&
      asset.eligibility_status === "READY_TO_USE" &&
      !asset.do_not_use,
  ).length;
  const profileCount =
    library.connectedProfiles.length +
    new Set([...library.scannedProfiles, ...library.manualProfiles]).size;
  const foundationFields = [
    brand.website_url,
    brand.industry,
    brand.short_description,
    brand.target_audience,
    brand.brand_voice,
    brand.visual_style,
    brand.default_call_to_action,
    brand.brand_guidelines,
  ];
  const foundationComplete = foundationFields.filter(Boolean).length;
  const isReady = foundationComplete >= 6 && readyAssets >= 3;

  return (
    <div className="mx-auto max-w-6xl pb-14">
      <nav
        aria-label="Breadcrumb"
        className="mb-7 flex items-center gap-2 text-sm text-[#71717A]"
      >
        <Link
          href="/app/brands"
          className="inline-flex items-center gap-1.5 transition-colors hover:text-[#18181B]"
        >
          <ArrowLeft size={15} /> Brands
        </Link>
        <span aria-hidden="true" className="text-[#B5B2AC]">/</span>
        <span className="truncate text-[#52525B]">{brand.name}</span>
      </nav>

      <header className="border-b border-[#18181B]/[0.09] pb-7">
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="flex min-w-0 items-start gap-4">
            <div
              aria-hidden="true"
              className="grid size-14 shrink-0 place-items-center rounded-2xl text-xl font-semibold text-white shadow-[0_6px_18px_rgba(24,24,27,0.12)]"
              style={{ backgroundColor: brand.primary_colour || "#18181B" }}
            >
              {brand.name.slice(0, 1).toUpperCase()}
            </div>
            <div className="min-w-0 pt-0.5">
              <p className="text-xs font-medium text-[#71717A]">Brand workspace</p>
              <h1 className="mt-1 truncate text-3xl font-semibold tracking-[-0.045em] text-[#18181B] sm:text-4xl">
                {brand.name}
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-[#52525B]">
                {brand.industry && <span>{brand.industry}</span>}
                {brand.industry && brand.website_url && <span aria-hidden="true" className="text-[#B5B2AC]">·</span>}
                {brand.website_url ? (
                  <a
                    href={brand.website_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex max-w-full items-center gap-1.5 truncate transition-colors hover:text-[#D44828]"
                  >
                    <span className="truncate">Visit website</span>
                    <ExternalLink size={14} className="shrink-0" />
                  </a>
                ) : (
                  <span>Website not connected</span>
                )}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-3">
            <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${isReady ? "text-[#2E7B49]" : "text-[#8A641D]"}`}>
              {isReady ? <CheckCircle2 size={17} /> : <Circle size={17} fill="currentColor" />}
              {isReady ? "Ready to create" : "Still taking shape"}
            </span>
            <Link
              href="/app/create"
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-[#EA5837] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#D44828] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA5837]"
            >
              Create post
            </Link>
          </div>
        </div>
      </header>

      <section aria-label="Brand summary" className="grid border-b border-[#18181B]/[0.09] sm:grid-cols-2 lg:grid-cols-4">
        <SummaryMetric icon={<Pencil size={17} />} label="Brand foundation" value={`${foundationComplete} of ${foundationFields.length} saved`} detail="Direction and voice" />
        <SummaryMetric icon={<ImageIcon size={17} />} label="Visual library" value={`${readyAssets} ready to use`} detail={`${library.assets.length} images in total`} />
        <SummaryMetric icon={<Share2 size={17} />} label="Social presence" value={`${profileCount} profile${profileCount === 1 ? "" : "s"}`} detail={library.connectedProfiles.length ? `${library.connectedProfiles.length} publishing connection${library.connectedProfiles.length === 1 ? "" : "s"}` : "No publishing connection"} />
        <SummaryMetric icon={<Palette size={17} />} label="Last updated" value={formatUpdatedAt(brand.updated_at)} detail="Changes affect new work only" last />
      </section>

      <div className="mt-9 grid gap-9 lg:grid-cols-[11rem_minmax(0,1fr)]">
        <aside className="lg:pt-1">
          <p className="mb-2 px-2 text-xs font-medium text-[#71717A]">In this brand</p>
          <nav aria-label="Brand sections" className="flex gap-1 overflow-x-auto lg:grid">
            <SectionLink href="#foundation" icon={<Pencil size={16} />}>Foundation</SectionLink>
            <SectionLink href="#visuals" icon={<ImageIcon size={16} />}>Visual library</SectionLink>
            <SectionLink href="#channels" icon={<Share2 size={16} />}>Channels</SectionLink>
            <SectionLink href="#typography" icon={<Type size={16} />}>Typography</SectionLink>
          </nav>
          <p className="mt-5 hidden px-2 text-xs leading-5 text-[#71717A] lg:block">
            Changes guide new content. Published work always keeps its original version.
          </p>
        </aside>

        <main className="min-w-0 space-y-12">
          <section id="foundation" aria-label="Brand foundation" className="scroll-mt-6">
            <SectionHeading eyebrow="Foundation" title="The direction behind every post" description="Set the business context and creative guardrails BrandForge should use before it starts making new work." />
            <Card className="mt-5 overflow-hidden shadow-none">
              <form action={saveBrandProfile} className="p-5 sm:p-7">
                <input type="hidden" name="brandId" value={brand.id} />
                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField label="Business name" htmlFor="name"><Input id="name" name="name" defaultValue={brand.name} /></FormField>
                  <FormField label="Website" htmlFor="websiteUrl"><Input id="websiteUrl" name="websiteUrl" defaultValue={brand.website_url || ""} /></FormField>
                  <FormField label="Industry" htmlFor="industry"><Input id="industry" name="industry" defaultValue={brand.industry || ""} /></FormField>
                  <FormField label="Default CTA" htmlFor="defaultCallToAction"><Input id="defaultCallToAction" name="defaultCallToAction" defaultValue={brand.default_call_to_action || ""} /></FormField>
                </div>
                <div className="mt-5 grid gap-5">
                  <FormField label="Short description" htmlFor="shortDescription"><Input id="shortDescription" name="shortDescription" defaultValue={brand.short_description || ""} /></FormField>
                  <FormField label="Detailed description" htmlFor="detailedDescription"><Textarea id="detailedDescription" name="detailedDescription" defaultValue={brand.detailed_description || ""} /></FormField>
                  <FormField label="Audience" htmlFor="targetAudience"><Textarea id="targetAudience" name="targetAudience" defaultValue={brand.target_audience || ""} /></FormField>
                </div>
                <div className="mt-5 grid gap-5 sm:grid-cols-2">
                  <FormField label="Voice" htmlFor="brandVoice"><Input id="brandVoice" name="brandVoice" defaultValue={brand.brand_voice || ""} /></FormField>
                  <FormField label="Visual style" htmlFor="visualStyle"><Input id="visualStyle" name="visualStyle" defaultValue={brand.visual_style || ""} /></FormField>
                </div>
                <div className="mt-5 grid gap-5 sm:grid-cols-3">
                  {[["Primary", "primaryColour", brand.primary_colour], ["Secondary", "secondaryColour", brand.secondary_colour], ["Accent", "accentColour", brand.accent_colour]].map(([label, name, value]) => (
                    <FormField key={name} label={`${label} colour`} htmlFor={name}><Input id={name} name={name} defaultValue={value} /></FormField>
                  ))}
                </div>
                <div className="mt-5 grid gap-5">
                  <FormField label="Guidelines" htmlFor="brandGuidelines"><Textarea id="brandGuidelines" name="brandGuidelines" defaultValue={brand.brand_guidelines || ""} /></FormField>
                  <div className="grid gap-5 sm:grid-cols-2">
                    <FormField label="Required phrases" htmlFor="requiredPhrases"><Textarea id="requiredPhrases" name="requiredPhrases" defaultValue={(brand.required_phrases || []).join("\n")} /></FormField>
                    <FormField label="Prohibited words" htmlFor="prohibitedWords"><Textarea id="prohibitedWords" name="prohibitedWords" defaultValue={(brand.prohibited_words || []).join("\n")} /></FormField>
                  </div>
                </div>
                <div className="mt-7 flex items-center justify-between gap-4 border-t border-[#18181B]/[0.09] pt-5">
                  <p className="text-xs leading-5 text-[#71717A]">Saved details affect new work only.</p>
                  <Button className="shrink-0" type="submit">Save changes</Button>
                </div>
              </form>
            </Card>
          </section>

          <section id="visuals" aria-labelledby="brand-image-library-title" className="scroll-mt-6">
            <BrandImageLibrary brandId={brand.id} assets={library.assets} />
          </section>

          <section id="channels" aria-label="Brand channels" className="scroll-mt-6">
            <SectionHeading eyebrow="Channels" title="Where this brand shows up" description="Keep public profiles and publishing accounts close to the brand they represent." />
            <div className="mt-5"><BrandSocialProfiles brandId={brand.id} connectedProfiles={library.connectedProfiles} scannedProfiles={library.scannedProfiles} manualProfiles={library.manualProfiles} /></div>
          </section>

          <section id="typography" aria-label="Brand typography" className="scroll-mt-6">
            <SectionHeading eyebrow="Typography" title="A recognisable reading experience" description="Use your website’s type direction as a consistent starting point for new designs." />
            <div className="mt-5"><BrandTypography brandId={brand.id} headingFont={brand.heading_font} bodyFont={brand.body_font} websiteUrl={brand.website_url} /></div>
          </section>
        </main>
      </div>
    </div>
  );
}

function SummaryMetric({ icon, label, value, detail, last = false }: { icon: ReactNode; label: string; value: string; detail: string; last?: boolean }) {
  return <div className={`min-w-0 px-4 py-5 sm:px-5 ${last ? "" : "lg:border-r lg:border-[#18181B]/[0.09]"}`}><div className="flex items-center gap-2 text-[#71717A]">{icon}<p className="text-xs font-medium">{label}</p></div><p className="mt-3 truncate text-base font-semibold tracking-[-0.02em] text-[#18181B]">{value}</p><p className="mt-1 truncate text-xs text-[#71717A]">{detail}</p></div>;
}

function SectionHeading({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div><p className="text-xs font-medium text-[#71717A]">{eyebrow}</p><h2 className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-[#18181B]">{title}</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-[#52525B]">{description}</p></div>;
}

function SectionLink({ href, icon, children }: { href: string; icon: ReactNode; children: ReactNode }) {
  return <a href={href} className="inline-flex h-9 shrink-0 items-center gap-2 rounded-lg px-2 text-[13px] font-medium text-[#52525B] transition-colors hover:bg-white hover:text-[#18181B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA5837]"><span className="text-[#71717A]">{icon}</span>{children}</a>;
}

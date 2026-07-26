import { notFound } from "next/navigation";
import { WebsiteIntelligencePanel } from "@/components/website-intelligence/website-intelligence-panel";
import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import { isWebsiteIntelligenceV1Enabled } from "@/lib/config/features";
import { WebsiteIntelligenceService } from "@/lib/website-intelligence/website-service";

export default async function WebsiteIntelligencePage() {
  if (!isWebsiteIntelligenceV1Enabled()) notFound();
  const context = await getBrandForgePageContext();
  if (!["OWNER", "ADMIN", "EDITOR"].includes(context.role)) notFound();
  const discoveries = await new WebsiteIntelligenceService(
    context.database,
  ).getDiscoveries(context.brand.id);
  return (
    <div className="mx-auto max-w-5xl">
      <p className="eyebrow mb-3">Brand settings</p>
      <h1 className="text-4xl font-semibold tracking-[-.05em]">
        Website Intelligence
      </h1>
      <p className="mt-3 max-w-2xl text-[#6c6962]">
        Discover products, services, imagery and brand signals from your public
        website, then decide what becomes trusted Brand Knowledge.
      </p>
      <div className="mt-8">
        <WebsiteIntelligencePanel
          initialDiscoveries={discoveries}
          initialUrl={context.brand.website_url ?? ""}
          canManage={context.role === "OWNER" || context.role === "ADMIN"}
        />
      </div>
    </div>
  );
}

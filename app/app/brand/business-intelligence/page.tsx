import { notFound } from "next/navigation";
import { KnowledgeEditor } from "@/components/brand-knowledge/knowledge-editor";
import { BrandService } from "@/lib/brand-knowledge/brand-service";
import { getBrandForgePageContext } from "@/lib/brandforge/page-context";
import {
  isBrandKnowledgeV2Enabled,
  isContextHubEnabled,
} from "@/lib/config/features";

export default async function BusinessIntelligencePage() {
  if (!isBrandKnowledgeV2Enabled()) notFound();
  const context = await getBrandForgePageContext();
  const knowledge = await new BrandService(context.database).getBrandKnowledge(
    context.brand.id,
  );
  return (
    <div className="mx-auto max-w-5xl">
      <p className="eyebrow mb-3">Brand settings</p>
      <h1 className="text-4xl font-semibold tracking-[-.05em]">
        Business Intelligence
      </h1>
      <p className="mt-3 max-w-2xl text-[#6c6962]">
        Structured, user-approved business knowledge used across BrandForge.
        Live events, trends and weather do not belong here.
      </p>
      <div className="mt-8">
        <KnowledgeEditor
          initialKnowledge={knowledge}
          canEdit={context.role === "OWNER" || context.role === "ADMIN"}
          contextHubEnabled={isContextHubEnabled()}
        />
      </div>
    </div>
  );
}

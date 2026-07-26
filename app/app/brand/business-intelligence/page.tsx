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
      <div>
        <KnowledgeEditor
          initialKnowledge={knowledge}
          canEdit={context.role === "OWNER" || context.role === "ADMIN"}
          contextHubEnabled={isContextHubEnabled()}
        />
      </div>
    </div>
  );
}

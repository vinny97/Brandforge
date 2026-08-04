import { notFound } from "next/navigation";
import { BrainCircuit, Globe2, SlidersHorizontal } from "lucide-react";
import { Card } from "@/components/ui/card";
import { KnowledgeEditor } from "@/components/brand-knowledge/knowledge-editor";
import { WebsiteFindingsReview } from "@/components/brand/website-findings-review";
import { RecommendationList } from "@/components/opportunities/recommendation-list";
import { WebsiteIntelligencePanel } from "@/components/website-intelligence/website-intelligence-panel";
import { requireOpportunityContext } from "@/lib/opportunities/api-context";
import { OpportunityStore } from "@/lib/opportunities/store";
import {
  getActiveSocialConnections,
  getMissionSettings,
} from "@/lib/dashboard/mission-control";
import { BrandService } from "@/lib/brand-knowledge/brand-service";
import { WebsiteIntelligenceService } from "@/lib/website-intelligence/website-service";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { getOpportunityReport } from "@/lib/opportunities/reporting";
import { isBusinessModelClassificationEnabled } from "@/lib/config/features";
import { BusinessClassificationService } from "@/lib/content-intelligence/classification-service";
import { BusinessClassificationCard } from "@/components/business-intelligence/business-classification-card";
import { resolveBusinessStrategyPack } from "@/lib/content-intelligence/strategy-packs";

export default async function BusinessIntelligencePage() {
  const context = await requireOpportunityContext();
  if (!context) notFound();
  const classificationEnabled = isBusinessModelClassificationEnabled();
  const [
    knowledge,
    discoveries,
    opportunities,
    connections,
    settings,
    report,
    classification,
    proposedFindingsResult,
  ] = await Promise.all([
    new BrandService(context.database).getBrandKnowledge(context.brand.id),
    new WebsiteIntelligenceService(context.database).getDiscoveries(
      context.brand.id,
    ),
    new OpportunityStore(context.database).listActive({
      brandId: context.brand.id,
      limit: 20,
      prioritizeNext24Hours: true,
    }),
    getActiveSocialConnections(context.workspaceId),
    getMissionSettings(context.workspaceId),
    getOpportunityReport(context.workspaceId),
    classificationEnabled
      ? new BusinessClassificationService(context.database).get(
          context.brand.id,
        )
      : Promise.resolve(null),
    context.database
      .from("business_fact_evidence")
      .select(
        "id,field_type,value_json,source_url,supporting_text,confidence,confirmation_status,created_at",
      )
      .eq("workspace_id", context.workspaceId)
      .eq("brand_id", context.brand.id)
      .eq("confirmation_status", "PROPOSED")
      .in("field_type", [
        "PRODUCT",
        "SERVICE",
        "FAQ",
        "TESTIMONIAL",
        "OFFER",
        "CONTENT_OPPORTUNITY",
        "FEATURE",
        "BENEFIT",
      ])
      .order("created_at", { ascending: false })
      .limit(40),
  ]);
  await requireWorkspaceAccess(context.user.id, context.workspaceId);
  if (proposedFindingsResult.error) throw proposedFindingsResult.error;
  const { data: membership } = await context.database
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", context.workspaceId)
    .eq("user_id", context.user.id)
    .maybeSingle();
  const canManage = ["OWNER", "ADMIN"].includes(membership?.role ?? "");
  const strategyPack = classification
    ? resolveBusinessStrategyPack(classification.businessModel)
    : null;
  return (
    <div className="mx-auto max-w-6xl pb-12">
      <p className="eyebrow mb-3">Business Intelligence</p>
      <h1 className="max-w-3xl text-4xl font-semibold tracking-[-.055em] sm:text-5xl">
        Your next post, backed by your business.
      </h1>
      <p className="mt-4 max-w-3xl text-base leading-7 text-[#67625a]">
        BrandForge watches the signals you choose and recommends a post only
        when it can connect that signal to your real products, goals or
        campaigns.
      </p>
      <div className="mt-8 grid gap-4 md:grid-cols-3">
        <Card className="p-5">
          <BrainCircuit className="text-[#9c55c9]" size={20} />
          <p className="mt-3 text-2xl font-semibold">{opportunities.length}</p>
          <p className="mt-1 text-sm text-[#67625a]">Relevant opportunities</p>
        </Card>
        <Card className="p-5">
          <Globe2 className="text-[#9c55c9]" size={20} />
          <p className="mt-3 text-2xl font-semibold">
            {discoveries.connections.length}
          </p>
          <p className="mt-1 text-sm text-[#67625a]">
            Website sources reviewed
          </p>
        </Card>
        <Card className="p-5">
          <SlidersHorizontal className="text-[#9c55c9]" size={20} />
          <p className="mt-3 text-2xl font-semibold">{connections.length}</p>
          <p className="mt-1 text-sm text-[#67625a]">
            Connected publishing channels
          </p>
        </Card>
      </div>
      <WebsiteFindingsReview
        brandId={context.brand.id}
        findings={proposedFindingsResult.data ?? []}
      />
      <section className="mt-10">
        <p className="eyebrow mb-2">Recommended next posts</p>
        <RecommendationList
          opportunities={opportunities}
          activeProviders={connections.map((connection) => connection.provider)}
          defaultPostTime={settings.default_post_time}
          timezone={settings.timezone}
        />
      </section>
      <section className="mt-12">
        <p className="eyebrow mb-2">
          Intelligence impact · last {report.periodDays} days
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5">
            <p className="text-2xl font-semibold">{report.discovered}</p>
            <p className="mt-1 text-sm text-[#67625a]">
              Opportunities discovered
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-2xl font-semibold">{report.created}</p>
            <p className="mt-1 text-sm text-[#67625a]">Posts created</p>
          </Card>
          <Card className="p-5">
            <p className="text-2xl font-semibold">{report.dismissed}</p>
            <p className="mt-1 text-sm text-[#67625a]">
              Dismissed as irrelevant
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-2xl font-semibold">
              {report.scheduledOrPublished}
            </p>
            <p className="mt-1 text-sm text-[#67625a]">
              Scheduled or published
            </p>
          </Card>
        </div>
      </section>
      <section className="mt-12">
        <p className="eyebrow mb-2">What BrandForge knows</p>
        <WebsiteIntelligencePanel
          initialDiscoveries={discoveries}
          initialUrl={knowledge.businessProfile.websiteUrl ?? ""}
          canManage={canManage}
        />
      </section>
      {classificationEnabled && (
        <section className="mt-12">
          <BusinessClassificationCard
            brandId={context.brand.id}
            initialClassification={classification}
            canEdit={canManage}
            strategyPack={strategyPack}
          />
        </section>
      )}
      <section className="mt-12">
        <p className="eyebrow mb-2">Signals and preferences</p>
        <KnowledgeEditor
          initialKnowledge={knowledge}
          canEdit={canManage}
          contextHubEnabled
        />
      </section>
    </div>
  );
}

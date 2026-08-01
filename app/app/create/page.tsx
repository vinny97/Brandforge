import Link from "next/link";

import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";
import { QuickCreateRouteLauncher } from "@/components/quick-create/quick-create-route-launcher";
import { isOpportunityEngineV1Enabled } from "@/lib/config/features";
import { isBusinessIntelligenceAvailableForWorkspace } from "@/lib/opportunities/rollout";

export default async function CreatePage({
  searchParams,
}: {
  searchParams: Promise<{
    ideaId?: string;
    opportunityId?: string;
    prompt?: string;
  }>;
}) {
  const user = await requireUser();
  const query = await searchParams;
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) return <BrandSetupPrompt />;

  const database = createSupabaseAdminClient();
  const intelligenceAvailable =
    await isBusinessIntelligenceAvailableForWorkspace(
      database,
      membership.workspace_id,
    );
  const { data: brands } = await database
    .from("brands")
    .select("*")
    .eq("workspace_id", membership.workspace_id)
    .in("onboarding_status", ["REVIEW_REQUIRED", "COMPLETE"])
    .order("updated_at", { ascending: false });
  if (!brands?.length) return <BrandSetupPrompt incomplete />;

  const primary = brands[0];
  const { data: selectedIdea } = query.ideaId
    ? await database
        .from("content_ideas")
        .select("*")
        .eq("id", query.ideaId)
        .eq("workspace_id", membership.workspace_id)
        .maybeSingle()
    : { data: null };
  const { data: selectedOpportunity } =
    query.opportunityId &&
    isOpportunityEngineV1Enabled() &&
    intelligenceAvailable
      ? await database
          .from("opportunities")
          .select("*")
          .eq("id", query.opportunityId)
          .eq("brand_id", primary.id)
          .in("status", ["NEW", "VIEWED"])
          .gt("expires_at", new Date().toISOString())
          .maybeSingle()
      : { data: null };

  const opportunityMetadata = selectedOpportunity?.metadata as
    | { reasons?: Array<{ label: string }> }
    | undefined;

  const initialPrompt = selectedIdea
    ? `${selectedIdea.title}\n${selectedIdea.hook || selectedIdea.description || ""}`
    : selectedOpportunity
      ? `${selectedOpportunity.title}\n${selectedOpportunity.summary}`
      : String(query.prompt ?? "").slice(0, 500);
  const opportunityReasons = (opportunityMetadata?.reasons ?? [])
    .slice(0, 3)
    .map((reason) => reason.label)
    .join("; ");
  const promptWithContext = opportunityReasons
    ? `${initialPrompt}\nUse this opportunity because: ${opportunityReasons}`.slice(
        0,
        500,
      )
    : initialPrompt;

  const launchSource = selectedIdea
    ? "IDEAS"
    : selectedOpportunity
      ? "OPPORTUNITY"
      : "HEADER";

  return (
    <QuickCreateRouteLauncher
      context={{
        workspaceId: membership.workspace_id,
        source: launchSource,
        initialPrompt: promptWithContext,
        ideaId: selectedIdea?.id,
        opportunityId: selectedOpportunity?.id,
      }}
      replacePath="/app"
    />
  );
}

function BrandSetupPrompt({ incomplete = false }: { incomplete?: boolean }) {
  return (
    <Card className="mx-auto max-w-xl p-10 text-center">
      <h1 className="text-3xl font-semibold tracking-[-.04em]">
        {incomplete ? "Finish adding your brand" : "Set up a brand first"}
      </h1>
      <p className="mt-3 text-[#6c6962]">
        {incomplete
          ? "Add a business name, website and a short description so BrandForge has the essentials it needs."
          : "A confirmed brand gives BrandForge the context it needs."}
      </p>
      <Link
        href={incomplete ? "/app/brands" : "/app/onboarding"}
        className="mt-6 inline-flex rounded-full bg-[#171716] px-6 py-3 font-semibold text-white"
      >
        {incomplete ? "Open brands" : "Start brand setup"}
      </Link>
    </Card>
  );
}

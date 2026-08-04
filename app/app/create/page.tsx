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
    pattern?: string;
    variations?: string;
  }>;
}) {
  const user = await requireUser();
  const query = await searchParams;
  const variationCount =
    query.variations === "3" ? 3 : query.variations === "1" ? 1 : 1;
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
  const { data: selectedPattern } = query.pattern
    ? await database
        .from("creative_patterns")
        .select(
          "id,name,description,hook_formula,narrative_structure,originality_guidelines,format",
        )
        .eq("id", query.pattern)
        .eq("status", "APPROVED")
        .maybeSingle()
    : { data: null };
  const { data: selectedPatternMatch } = selectedPattern
    ? await database
        .from("pattern_matches")
        .select("creative_pattern_id")
        .eq("workspace_id", membership.workspace_id)
        .eq("brand_id", primary.id)
        .eq("creative_pattern_id", selectedPattern.id)
        .maybeSingle()
    : { data: null };

  const opportunityMetadata = selectedOpportunity?.metadata as
    | { reasons?: Array<{ label: string }> }
    | undefined;

  const patternPrompt =
    selectedPattern && selectedPatternMatch
      ? [
          `Create an original Instagram ${selectedPattern.format === "CAROUSEL" ? "carousel" : "post"} using the approved ${selectedPattern.name} pattern.`,
          `Structure only: ${selectedPattern.description}`,
          `Hook approach: ${selectedPattern.hook_formula}`,
          `Flow: ${(selectedPattern.narrative_structure ?? []).join(" → ")}`,
          variationCount === 3
            ? "Plan three distinct original angles (education, problem/solution, and proof or offer), then produce the strongest variation first with a clearly different hook and CTA."
            : "Produce one strong, original variation.",
          "Use only this brand’s facts, approved assets and visual identity. Do not reuse, mention or infer any competitor, source ad, distinctive source wording, claim, asset, colour system or composition.",
        ]
          .join("\n")
          .slice(0, 500)
      : "";
  const initialPrompt = selectedIdea
    ? `${selectedIdea.title}\n${selectedIdea.hook || selectedIdea.description || ""}`
    : patternPrompt ||
      (selectedOpportunity
        ? `${selectedOpportunity.title}\n${selectedOpportunity.summary}`
        : String(query.prompt ?? "").slice(0, 500));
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
    : selectedPatternMatch
      ? "CREATIVE_PATTERN"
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
        creativePatternId: selectedPatternMatch?.creative_pattern_id,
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

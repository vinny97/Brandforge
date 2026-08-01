import { randomUUID } from "node:crypto";
import Link from "next/link";

import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createCreative } from "@/app/actions/creatives";
import { Card } from "@/components/ui/card";
import { CreatePostComposer } from "@/components/creatives/create-post-composer";
import { QuickCreateRouteLauncher } from "@/components/quick-create/quick-create-route-launcher";
import { isOpportunityEngineV1Enabled } from "@/lib/config/features";
import { isBusinessIntelligenceAvailableForWorkspace } from "@/lib/opportunities/rollout";

const objectives = [
  "Promote an offer",
  "Generate leads",
  "Increase bookings",
  "Sell a product",
  "Promote a service",
  "Build awareness",
  "Educate customers",
  "Announce something",
  "Create social engagement",
];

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
  const intelligenceAvailable = await isBusinessIntelligenceAvailableForWorkspace(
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
    | { audience?: string; reasons?: Array<{ label: string }> }
    | undefined;
  const { data: products } = await database
    .from("products_services")
    .select("id,name,description,type")
    .eq("brand_id", primary.id)
    .eq("is_active", true)
    .order("updated_at", { ascending: false })
    .limit(8);
  const { data: approvedAssets } = await database
    .from("assets")
    .select("id,storage_bucket,storage_path,source,subject_tags,metadata")
    .eq("workspace_id", membership.workspace_id)
    .eq("brand_id", primary.id)
    .eq("approval_status", "APPROVED")
    .eq("eligibility_status", "READY_TO_USE")
    .eq("do_not_use", false)
    .order("is_preferred", { ascending: false })
    .order("created_at", { ascending: false })
    .limit(4);
  const assets = await Promise.all(
    (approvedAssets ?? []).map(async (asset) => {
      const { data } = await database.storage
        .from(asset.storage_bucket)
        .createSignedUrl(asset.storage_path, 900);
      return {
        id: asset.id,
        label:
          asset.subject_tags?.[0] ??
          (asset.source === "UPLOAD" ? "Brand image" : "Website image"),
        url: data?.signedUrl ?? null,
      };
    }),
  );

  const initialPrompt = selectedIdea
    ? `${selectedIdea.title}\n${selectedIdea.hook || selectedIdea.description || ""}`
    : selectedOpportunity
      ? `${selectedOpportunity.title}\n${selectedOpportunity.summary}`
      : String(query.prompt ?? "").slice(0, 500);
  const defaultObjective =
    selectedIdea?.objective ||
    (selectedOpportunity
      ? objectiveForCategory(selectedOpportunity.category)
      : objectives[0]);
  const defaultDirection = selectedOpportunity
    ? `Use this opportunity because: ${(opportunityMetadata?.reasons ?? [])
        .slice(0, 3)
        .map((reason) => reason.label)
        .join("; ")}`
    : "";

  const launchSource = selectedIdea
    ? "IDEAS"
    : selectedOpportunity
      ? "OPPORTUNITY"
      : "HEADER";

  return (
    <>
      <QuickCreateRouteLauncher
        context={{
          workspaceId: membership.workspace_id,
          source: launchSource,
          initialPrompt,
          ideaId: selectedIdea?.id,
          opportunityId: selectedOpportunity?.id,
        }}
      />
      <CreatePostComposer
        action={createCreative}
        idempotencyKey={randomUUID()}
        brands={brands.map((brand) => ({ id: brand.id, name: brand.name }))}
        primaryBrandId={primary.id}
        objectives={objectives}
        defaultObjective={defaultObjective}
        initialPrompt={initialPrompt}
        defaultAudience={opportunityMetadata?.audience ?? ""}
        defaultDirection={defaultDirection}
        opportunityId={selectedOpportunity?.id}
        assets={assets}
        products={products ?? []}
      />
    </>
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

function objectiveForCategory(category: string) {
  if (category === "PRODUCT" || category === "PROMOTION")
    return "Sell a product";
  if (category === "SERVICE") return "Promote a service";
  if (category === "ANNOUNCEMENT") return "Announce something";
  if (["SPORTS", "EVENT", "LOCAL"].includes(category))
    return "Create social engagement";
  return "Build awareness";
}

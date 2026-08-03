import Link from "next/link";
import { ExternalLink, ScanSearch } from "lucide-react";

import { analyseBrandWebsite } from "@/app/actions/onboarding";
import { rebuildInternalPreview } from "@/app/actions/onboarding-preview";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestWorkspaceAccess } from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export default async function TestBusinessPage({
  params,
}: {
  params: Promise<{ testWorkspaceId: string }>;
}) {
  const { testWorkspaceId } = await params;
  const user = await requireUser();
  const testWorkspace = await requireInternalTestWorkspaceAccess(
    user.id,
    testWorkspaceId,
    { write: true },
  );
  const database = createSupabaseAdminClient();
  const { data: brand, error } = await database
    .from("brands")
    .select(
      "id,name,website_url,onboarding_status,analysis_status,short_description,target_audience,brand_voice,primary_colour,secondary_colour,accent_colour",
    )
    .eq("id", testWorkspace.brand_id)
    .single();
  if (error) throw error;
  const [previewResult, fingerprintResult, scoredAssetsResult] =
    await Promise.all([
      database
        .from("onboarding_preview_batches")
        .select("id,status,created_at,onboarding_preview_items(count)")
        .eq("brand_id", brand.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      database
        .from("brand_fingerprints")
        .select("fingerprint_type,status,confidence,updated_at")
        .eq("brand_id", brand.id)
        .order("updated_at", { ascending: false }),
      database
        .from("asset_discovery_scores")
        .select("classification", { count: "exact" })
        .eq("brand_id", brand.id),
    ]);
  if (previewResult.error) throw previewResult.error;
  if (fingerprintResult.error) throw fingerprintResult.error;
  if (scoredAssetsResult.error) throw scoredAssetsResult.error;
  const preview = previewResult.data;
  return (
    <div className="mx-auto max-w-4xl pb-10">
      <Link
        href={`/app/testing/${testWorkspaceId}`}
        className="text-sm font-semibold text-[#6a655c]"
      >
        ← {brand.name}
      </Link>
      <p className="mt-6 text-xs font-bold uppercase tracking-[.16em] text-[#c35435]">
        Customer-equivalent onboarding
      </p>
      <h1 className="mt-2 text-4xl font-semibold tracking-[-.05em]">
        Business & website intelligence
      </h1>
      <p className="mt-3 max-w-2xl text-[#67625a]">
        The scan below calls the existing website-analysis action. Review and
        confirmation continue in the normal BrandForge onboarding screen,
        preserving the same knowledge contract as a customer.
      </p>
      <Card className="mt-7 p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="font-semibold">
              {brand.website_url ?? "No website supplied"}
            </p>
            <p className="mt-1 text-sm text-[#706b63]">
              Onboarding: {brand.onboarding_status} · Analysis:{" "}
              {brand.analysis_status}
            </p>
          </div>
          {brand.website_url && testWorkspace.status === "ACTIVE" && (
            <div className="flex flex-wrap gap-2">
              <form action={analyseBrandWebsite.bind(null, brand.id)}>
                <Button type="submit">
                  <ScanSearch size={16} /> Run real website scan
                </Button>
              </form>
              <form action={rebuildInternalPreview.bind(null, testWorkspaceId)}>
                <Button variant="outline" type="submit">
                  Rebuild content preview
                </Button>
              </form>
            </div>
          )}
        </div>
      </Card>
      <Card className="mt-4 p-6">
        <h2 className="text-xl font-semibold">Current extracted profile</h2>
        <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-[#777167]">Summary</dt>
            <dd className="mt-1 font-medium">
              {brand.short_description ?? "Awaiting review"}
            </dd>
          </div>
          <div>
            <dt className="text-[#777167]">Target audience</dt>
            <dd className="mt-1 font-medium">
              {brand.target_audience ?? "Awaiting review"}
            </dd>
          </div>
          <div>
            <dt className="text-[#777167]">Tone</dt>
            <dd className="mt-1 font-medium">
              {brand.brand_voice ?? "Awaiting review"}
            </dd>
          </div>
          <div>
            <dt className="text-[#777167]">Brand colours</dt>
            <dd className="mt-2 flex gap-2">
              {[
                brand.primary_colour,
                brand.secondary_colour,
                brand.accent_colour,
              ]
                .filter((colour): colour is string => Boolean(colour))
                .map((colour) => (
                  <span
                    key={colour}
                    className="size-6 rounded-full border border-black/10"
                    style={{ backgroundColor: colour }}
                    title={colour}
                  />
                ))}
            </dd>
          </div>
        </dl>
        {brand.website_url && (
          <Link
            href={`/app/onboarding?brandId=${brand.id}&step=review`}
            className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[#9a503b]"
          >
            Open the existing review screen <ExternalLink size={15} />
          </Link>
        )}
      </Card>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-xs font-bold uppercase tracking-[.12em] text-[#777167]">
            Preview pipeline
          </p>
          <p className="mt-3 text-lg font-semibold">
            {preview?.status ?? "Not started"}
          </p>
          <p className="mt-1 text-sm text-[#706b63]">
            {preview?.onboarding_preview_items?.[0]?.count ?? 0} planned posts
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-bold uppercase tracking-[.12em] text-[#777167]">
            Fingerprints
          </p>
          <p className="mt-3 text-lg font-semibold">
            {fingerprintResult.data?.length ?? 0} recorded
          </p>
          <p className="mt-1 text-sm text-[#706b63]">
            {fingerprintResult.data
              ?.map((item) => item.fingerprint_type)
              .join(", ") || "Awaiting scan"}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-bold uppercase tracking-[.12em] text-[#777167]">
            Asset quality
          </p>
          <p className="mt-3 text-lg font-semibold">
            {scoredAssetsResult.count ?? 0} scored
          </p>
          <p className="mt-1 text-sm text-[#706b63]">
            Inspect classifications in the asset library.
          </p>
        </Card>
      </div>
    </div>
  );
}

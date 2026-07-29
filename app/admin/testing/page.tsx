import Link from "next/link";
import { ArrowRight, FlaskConical, Plus } from "lucide-react";

import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestAdmin } from "@/lib/internal-testing/access";
import { getSimulatedCreditBalance } from "@/lib/internal-testing/billing";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type TestWorkspace = {
  id: string;
  name: string;
  business_category: string;
  source_website: string | null;
  status: string;
  created_at: string;
  workspace_id: string;
  brand_id: string;
};

export default async function TestingCentrePage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; category?: string }>;
}) {
  const user = await requireUser();
  await requireInternalTestAdmin(user.id);
  const query = await searchParams;
  const database = createSupabaseAdminClient();
  let request = database
    .from("internal_test_workspaces")
    .select(
      "id,name,business_category,source_website,status,created_at,workspace_id,brand_id",
    )
    .order("created_at", { ascending: false });
  if (query.status === "ARCHIVED") request = request.eq("status", "ARCHIVED");
  else request = request.eq("status", "ACTIVE");
  if (query.category) request = request.eq("business_category", query.category);
  const { data, error } = await request;
  if (error) throw error;
  const testWorkspaces = (data ?? []) as TestWorkspace[];
  const rows = await Promise.all(
    testWorkspaces.map(async (workspace) => {
      const [{ data: brand }, assets, sessions, attempts, credits] =
        await Promise.all([
          database
            .from("brands")
            .select("name,onboarding_status,analysis_status")
            .eq("id", workspace.brand_id)
            .maybeSingle(),
          database
            .from("assets")
            .select("id", { count: "exact", head: true })
            .eq("workspace_id", workspace.workspace_id),
          database
            .from("internal_test_sessions")
            .select("id", { count: "exact", head: true })
            .eq("internal_test_workspace_id", workspace.id),
          database
            .from("internal_test_attempts")
            .select("id", { count: "exact", head: true })
            .in(
              "internal_test_session_id",
              (
                await database
                  .from("internal_test_sessions")
                  .select("id")
                  .eq("internal_test_workspace_id", workspace.id)
              ).data?.map((session) => session.id) ?? [
                "00000000-0000-0000-0000-000000000000",
              ],
            ),
          getSimulatedCreditBalance(workspace.id),
        ]);
      return {
        workspace,
        brand,
        assetCount: assets.count ?? 0,
        sessionCount: sessions.count ?? 0,
        attemptCount: attempts.count ?? 0,
        credits,
      };
    }),
  );
  const categories = [
    ...new Set(testWorkspaces.map((workspace) => workspace.business_category)),
  ];
  return (
    <div className="pb-10">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#c35435]">
            Internal only
          </p>
          <h1 className="mt-2 text-4xl font-semibold tracking-[-.05em]">
            Test realistic customer journeys
          </h1>
          <p className="mt-3 max-w-2xl text-[#67625a]">
            Each entry is an isolated BrandForge workspace using the production
            onboarding, asset, creative and Campaign domains. Publishing stays
            blocked.
          </p>
        </div>
        <Link
          href="/app/testing/new"
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#1e1d19] px-5 py-3 text-sm font-semibold text-white"
        >
          <Plus size={17} /> New test workspace
        </Link>
      </div>
      <div className="mt-7 flex flex-wrap gap-2 text-sm">
        <Link
          href="/app/testing"
          className="rounded-full border border-[#dcd7cf] bg-white px-3 py-1.5"
        >
          Active
        </Link>
        <Link
          href="/app/testing?status=ARCHIVED"
          className="rounded-full border border-[#dcd7cf] bg-white px-3 py-1.5"
        >
          Archived
        </Link>
        {categories.map((category) => (
          <Link
            key={category}
            href={`/app/testing?category=${encodeURIComponent(category)}`}
            className="rounded-full border border-[#dcd7cf] bg-white px-3 py-1.5"
          >
            {category}
          </Link>
        ))}
      </div>
      {rows.length ? (
        <div className="mt-6 grid gap-4">
          {rows.map(
            ({
              workspace,
              brand,
              assetCount,
              sessionCount,
              attemptCount,
              credits,
            }) => (
              <Card key={workspace.id} className="p-5 sm:p-6">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-xl font-semibold">
                        {workspace.name}
                      </h2>
                      <span className="rounded-full bg-[#fff0eb] px-2.5 py-1 text-xs font-semibold text-[#a8422b]">
                        {workspace.business_category}
                      </span>
                      <span className="rounded-full bg-[#e8f5ec] px-2.5 py-1 text-xs font-semibold text-[#28643e]">
                        {workspace.status}
                      </span>
                    </div>
                    <p className="mt-2 text-sm text-[#625d55]">
                      {brand?.name ?? "Business profile"} ·{" "}
                      {workspace.source_website ?? "No website added"}
                    </p>
                    <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-[#777167]">
                      <span>
                        {brand?.onboarding_status ?? "DRAFT"} onboarding
                      </span>
                      <span>{assetCount} assets</span>
                      <span>{sessionCount} sessions</span>
                      <span>{attemptCount} attempts</span>
                      <span>{credits} test credits remaining</span>
                    </div>
                  </div>
                  <Link
                    href={`/app/testing/${workspace.id}`}
                    className="inline-flex items-center gap-2 text-sm font-semibold text-[#9c3f2c]"
                  >
                    Open <ArrowRight size={16} />
                  </Link>
                </div>
              </Card>
            ),
          )}
        </div>
      ) : (
        <Card className="mt-7 grid min-h-72 place-items-center p-8 text-center">
          <div>
            <FlaskConical className="mx-auto text-[#c35435]" size={32} />
            <h2 className="mt-4 text-xl font-semibold">
              No test workspaces yet
            </h2>
            <p className="mt-2 text-sm text-[#6a655c]">
              Create one to run the real customer journey safely.
            </p>
            <Link
              href="/app/testing/new"
              className="mt-5 inline-flex rounded-full bg-[#1e1d19] px-4 py-2 text-sm font-semibold text-white"
            >
              Create workspace
            </Link>
          </div>
        </Card>
      )}
    </div>
  );
}

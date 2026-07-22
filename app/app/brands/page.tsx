import Link from "next/link";
import { ArrowRight, Plus } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";

export default async function BrandsPage() {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership) return <EmptyBrands />;
  const { data: brands } = await createSupabaseAdminClient()
    .from("brands")
    .select("*, creative_projects(count)")
    .eq("workspace_id", membership.workspace_id)
    .order("updated_at", { ascending: false });
  return (
    <div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-3">Brand memory</p>
          <h1 className="text-4xl font-semibold tracking-[-.05em]">Brands</h1>
          <p className="mt-2 text-[#6c6962]">
            The context behind every new creative.
          </p>
        </div>
        <Link
          href="/app/brands/new"
          className="inline-flex h-11 items-center gap-2 rounded-full bg-[#171716] px-5 text-sm font-semibold text-white"
        >
          <Plus size={17} />
          Add brand
        </Link>
      </div>
      <div className="mt-8 grid gap-4 md:grid-cols-2">
        {brands?.map((brand) => (
          <Link key={brand.id} href={`/app/brands/${brand.id}`}>
            <Card className="group p-6 transition-transform hover:-translate-y-0.5">
              <div className="flex items-start gap-4">
                <div
                  className="grid size-14 shrink-0 place-items-center rounded-2xl text-lg font-bold text-white"
                  style={{ background: brand.primary_colour }}
                >
                  {brand.name.slice(0, 1)}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between">
                    <h2 className="truncate text-xl font-semibold tracking-[-.03em]">
                      {brand.name}
                    </h2>
                    <ArrowRight
                      size={18}
                      className="text-[#969189] transition-transform group-hover:translate-x-1"
                    />
                  </div>
                  <p className="mt-1 truncate text-sm text-[#6c6962]">
                    {brand.website_url || "Manual brand profile"}
                  </p>
                  <div className="mt-4 flex gap-4 text-xs font-medium text-[#77736b]">
                    <span>{brand.onboarding_status.replaceAll("_", " ")}</span>
                    <span>
                      {brand.creative_projects?.[0]?.count || 0} projects
                    </span>
                    <span>
                      {new Date(brand.updated_at).toLocaleDateString()}
                    </span>
                  </div>
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}

function EmptyBrands() {
  return (
    <Card className="mx-auto max-w-xl p-10 text-center">
      <h1 className="text-3xl font-semibold tracking-[-.04em]">
        Create your first brand
      </h1>
      <p className="mt-3 text-[#6c6962]">
        BrandForge needs a little business context before it can make useful
        creative.
      </p>
      <Link
        href="/app/onboarding"
        className="mt-6 inline-flex h-11 items-center rounded-full bg-[#171716] px-6 text-sm font-semibold text-white"
      >
        Start setup
      </Link>
    </Card>
  );
}

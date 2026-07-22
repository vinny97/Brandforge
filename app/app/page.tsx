import Link from "next/link";
import { ArrowRight, Plus, Sparkles } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { Card } from "@/components/ui/card";
import { relationOne } from "@/lib/supabase/relations";

export default async function AppHome() {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  if (!membership)
    return (
      <div className="mx-auto max-w-2xl py-12">
        <p className="eyebrow mb-3">Welcome to BrandForge</p>
        <h1 className="text-5xl font-semibold tracking-[-.06em]">
          First, teach us the business.
        </h1>
        <p className="mt-4 text-lg leading-8 text-[#6c6962]">
          Create a workspace and brand profile so every future brief starts with
          the right context.
        </p>
        <Link
          href="/app/onboarding"
          className="mt-8 inline-flex h-13 items-center gap-2 rounded-full bg-[#ff5c35] px-7 font-semibold text-white"
        >
          Start brand setup <ArrowRight size={18} />
        </Link>
      </div>
    );
  const admin = createSupabaseAdminClient();
  const [{ data: projects }, { data: brands }] = await Promise.all([
    admin
      .from("creative_projects")
      .select(
        "id,title,status,updated_at,brands(name),creative_versions(version_number,headline,assets!creative_versions_final_asset_id_fkey(storage_path))",
      )
      .eq("workspace_id", membership.workspace_id)
      .order("updated_at", { ascending: false })
      .limit(6),
    admin
      .from("brands")
      .select("id,name,onboarding_status")
      .eq("workspace_id", membership.workspace_id),
  ]);
  const storage = new SupabaseAssetStorage();
  const recent = await Promise.all(
    (projects || []).map(async (project) => {
      const latest = [...(project.creative_versions || [])].sort(
        (a, b) => b.version_number - a.version_number,
      )[0];
      const asset = relationOne(latest?.assets);
      return {
        ...project,
        latest,
        imageUrl: asset?.storage_path
          ? await storage.createSignedUrl({ path: asset.storage_path })
          : null,
      };
    }),
  );
  const needsSetup =
    brands?.filter((brand) => brand.onboarding_status !== "COMPLETE") || [];
  return (
    <div>
      <section className="rounded-[28px] bg-[#171716] p-7 text-white sm:p-10">
        <div className="grid gap-8 lg:grid-cols-[1fr_auto] lg:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-[.16em] text-[#ff7b5b]">
              Your AI Creative Employee
            </p>
            <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-[-.055em] sm:text-6xl">
              Ready for the next brief.
            </h1>
            <p className="mt-4 max-w-xl text-white/60">
              Turn a clear business objective into branded copy, imagery and a
              finished social creative.
            </p>
          </div>
          <Link
            href="/app/create"
            className="inline-flex h-13 w-fit items-center gap-2 rounded-full bg-[#ff5c35] px-7 font-semibold"
          >
            <Sparkles size={18} />
            Start a new creative
          </Link>
        </div>
      </section>
      {needsSetup.length > 0 && (
        <Card className="mt-6 flex flex-wrap items-center justify-between gap-4 border-[#f0c6b8] bg-[#fff7f3] p-5">
          <div>
            <p className="font-semibold">
              {needsSetup.length} brand profile
              {needsSetup.length > 1 ? "s need" : " needs"} finishing
            </p>
            <p className="mt-1 text-sm text-[#6c6962]">
              Confirm the profile before briefing new creative.
            </p>
          </div>
          <Link
            href="/app/brands"
            className="text-sm font-semibold underline underline-offset-4"
          >
            Review brands
          </Link>
        </Card>
      )}
      <section className="mt-10">
        <div className="flex items-end justify-between">
          <div>
            <p className="eyebrow mb-2">Pick up where you left off</p>
            <h2 className="text-3xl font-semibold tracking-[-.045em]">
              Recent creative
            </h2>
          </div>
          <Link href="/app/library" className="text-sm font-semibold">
            View library →
          </Link>
        </div>
        <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {recent.map((item) => (
            <Link key={item.id} href={`/app/projects/${item.id}`}>
              <Card className="group overflow-hidden">
                <div className="aspect-[4/3] bg-[#e8e5dc]">
                  {item.imageUrl ? (
                    <img
                      className="h-full w-full object-cover transition-transform group-hover:scale-[1.02]"
                      src={item.imageUrl}
                      alt={item.latest?.headline || item.title}
                    />
                  ) : (
                    <div className="grid h-full place-items-center text-sm font-semibold text-[#8a867e]">
                      {item.status.replaceAll("_", " ")}
                    </div>
                  )}
                </div>
                <div className="p-5">
                  <div className="flex justify-between gap-3">
                    <h3 className="font-semibold">{item.title}</h3>
                    <ArrowRight size={17} className="shrink-0 text-[#8a867e]" />
                  </div>
                  <p className="mt-1 text-xs text-[#77736b]">
                    {relationOne(item.brands)?.name} ·{" "}
                    {new Date(item.updated_at).toLocaleDateString()}
                  </p>
                </div>
              </Card>
            </Link>
          ))}
          {!recent.length && (
            <Card className="grid min-h-56 place-items-center p-8 text-center sm:col-span-2 xl:col-span-3">
              <div>
                <Plus className="mx-auto text-[#ff5c35]" />
                <h3 className="mt-3 text-xl font-semibold">
                  Brief your first creative
                </h3>
                <p className="mt-2 text-sm text-[#6c6962]">
                  No fake metrics—just useful work when you create it.
                </p>
              </div>
            </Card>
          )}
        </div>
      </section>
    </div>
  );
}

import Link from "next/link";
import { Download } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { Card } from "@/components/ui/card";
import { relationOne } from "@/lib/supabase/relations";

export default async function LibraryPage() {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  let work: Array<Record<string, unknown>> = [];
  if (membership) {
    const { data } = await createSupabaseAdminClient()
      .from("creative_projects")
      .select(
        "id,title,status,output_format,updated_at,brands(name),creative_versions(id,version_number,headline,created_at,assets!creative_versions_final_asset_id_fkey(storage_path))",
      )
      .eq("workspace_id", membership.workspace_id)
      .eq("status", "READY")
      .order("updated_at", { ascending: false });
    const storage = new SupabaseAssetStorage();
    work = await Promise.all(
      (data || []).map(async (project) => {
        const versions = [...(project.creative_versions || [])].sort(
          (a, b) => b.version_number - a.version_number,
        );
        const version = versions[0];
        const asset = relationOne(version?.assets);
        return {
          ...project,
          version,
          imageUrl: asset?.storage_path
            ? await storage.createSignedUrl({
                path: asset.storage_path,
              })
            : null,
        };
      }),
    );
  }
  return (
    <div>
      <div>
        <p className="eyebrow mb-3">Your finished work</p>
        <h1 className="text-4xl font-semibold tracking-[-.05em]">
          Creative library
        </h1>
        <p className="mt-2 text-[#6c6962]">
          A visual archive of the latest saved version from every ready project.
        </p>
      </div>
      <div className="mt-8 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        {work.map((item) => {
          const brand = relationOne(
            item.brands as { name: string } | { name: string }[],
          )!;
          const version = item.version as {
            version_number: number;
            headline: string;
          };
          return (
            <Card key={String(item.id)} className="group overflow-hidden">
              <Link href={`/app/projects/${item.id}`}>
                <div className="aspect-square overflow-hidden bg-[#e6e3da]">
                  <img
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
                    src={String(item.imageUrl)}
                    alt={version.headline}
                  />
                </div>
              </Link>
              <div className="p-5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="font-semibold">{String(item.title)}</h2>
                    <p className="mt-1 text-xs text-[#77736b]">
                      {brand.name} · Version {version.version_number}
                    </p>
                  </div>
                  <a
                    aria-label="Download creative"
                    href={`/app/projects/${item.id}/download`}
                    className="grid size-9 place-items-center rounded-full border border-[#d9d7d0]"
                  >
                    <Download size={16} />
                  </a>
                </div>
                <p className="mt-4 line-clamp-2 text-sm text-[#5f5c55]">
                  {version.headline}
                </p>
              </div>
            </Card>
          );
        })}
        {!work.length && (
          <Card className="p-10 text-center sm:col-span-2 xl:col-span-3">
            <h2 className="text-2xl font-semibold tracking-[-.04em]">
              Your strongest work will live here.
            </h2>
            <p className="mt-2 text-[#6c6962]">
              Create and finish a brief to start the visual library.
            </p>
            <Link
              href="/app/create"
              className="mt-6 inline-flex rounded-full bg-[#171716] px-6 py-3 font-semibold text-white"
            >
              Create something
            </Link>
          </Card>
        )}
      </div>
    </div>
  );
}

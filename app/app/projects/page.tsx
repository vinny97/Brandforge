import Link from "next/link";
import { Plus } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";

export default async function ProjectsPage() {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  const projects = membership
    ? (
        await createSupabaseAdminClient()
          .from("creative_projects")
          .select(
            "*,brands(name),creative_versions(version_number,assets!creative_versions_final_asset_id_fkey(storage_path))",
          )
          .eq("workspace_id", membership.workspace_id)
          .order("updated_at", { ascending: false })
      ).data
    : [];
  return (
    <div>
      <div className="flex items-end justify-between">
        <div>
          <p className="eyebrow mb-3">The workbench</p>
          <h1 className="text-4xl font-semibold tracking-[-.05em]">Projects</h1>
          <p className="mt-2 text-[#6c6962]">
            Every brief, result and saved version.
          </p>
        </div>
        <Link
          href="/app/create"
          className="inline-flex h-11 items-center gap-2 rounded-full bg-[#171716] px-5 text-sm font-semibold text-white"
        >
          <Plus size={17} />
          New creative
        </Link>
      </div>
      <div className="mt-8 grid gap-3">
        {projects?.map((project) => (
          <Link key={project.id} href={`/app/projects/${project.id}`}>
            <Card className="grid gap-3 p-5 transition-transform hover:-translate-y-0.5 sm:grid-cols-[1fr_auto_auto] sm:items-center">
              <div>
                <h2 className="font-semibold">{project.title}</h2>
                <p className="mt-1 text-sm text-[#77736b]">
                  {project.brands.name} ·{" "}
                  {project.output_format.replaceAll("_", " ")}
                </p>
              </div>
              <span
                className={`w-fit rounded-full px-3 py-1.5 text-xs font-semibold ${project.status === "READY" ? "bg-[#e8f5e9] text-[#2e7d32]" : project.status === "FAILED" ? "bg-[#fff1ed] text-[#a53b23]" : "bg-[#fff7df] text-[#765b08]"}`}
              >
                {project.status.replaceAll("_", " ")}
              </span>
              <time className="text-xs text-[#77736b]">
                {new Date(project.updated_at).toLocaleDateString()}
              </time>
            </Card>
          </Link>
        ))}
        {!projects?.length && (
          <Card className="p-10 text-center">
            <h2 className="text-2xl font-semibold tracking-[-.04em]">
              No briefs yet
            </h2>
            <p className="mt-2 text-[#6c6962]">
              Your first creative project will appear here with its complete
              history.
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}

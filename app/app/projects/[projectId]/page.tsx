import { notFound } from "next/navigation";
import Link from "next/link";
import { Download, RefreshCw, RotateCcw, Save } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { requireWorkspaceAccess } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import {
  regenerateCreative,
  restoreCreative,
  saveCreativeEdit,
} from "@/app/actions/creatives";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { FormField } from "@/components/ui/form-field";
import { Button } from "@/components/ui/button";
import { templateRegistry } from "@/lib/rendering/renderer";

export default async function ProjectPage({
  params,
}: {
  params: Promise<{ projectId: string }>;
}) {
  const user = await requireUser();
  const { projectId } = await params;
  const admin = createSupabaseAdminClient();
  const { data: project, error } = await admin
    .from("creative_projects")
    .select("*, brands(*)")
    .eq("id", projectId)
    .single();
  if (error || !project) notFound();
  await requireWorkspaceAccess(user.id, project.workspace_id);
  const { data: versions } = await admin
    .from("creative_versions")
    .select("*, assets!creative_versions_final_asset_id_fkey(storage_path)")
    .eq("project_id", project.id)
    .order("version_number", { ascending: false });
  const storage = new SupabaseAssetStorage();
  const signedVersions = await Promise.all(
    (versions || []).map(async (version) => ({
      ...version,
      imageUrl: version.assets?.storage_path
        ? await storage.createSignedUrl({ path: version.assets.storage_path })
        : null,
    })),
  );
  const current = signedVersions[0];
  if (!current)
    return (
      <Card className="p-10">
        <p className="eyebrow mb-3">{project.status.replaceAll("_", " ")}</p>
        <h1 className="text-3xl font-semibold tracking-[-.04em]">
          We’re preparing your creative.
        </h1>
        <ol
          className="mt-6 grid gap-3 text-sm text-[#6c6962]"
          aria-live="polite"
        >
          {[
            "Preparing your brief",
            "Planning the creative",
            "Generating the visual",
            "Applying your brand",
            "Finalising the design",
          ].map((item, index) => (
            <li key={item} className="flex items-center gap-3">
              <span
                className={`size-2 rounded-full ${index === 0 ? "bg-[#ff5c35]" : "bg-[#d6d2c9]"}`}
              />
              {item}
            </li>
          ))}
        </ol>
      </Card>
    );
  return (
    <div>
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow mb-3">Creative project</p>
          <h1 className="text-4xl font-semibold tracking-[-.05em]">
            {project.title}
          </h1>
          <p className="mt-2 text-sm text-[#6c6962]">
            {project.brands.name} · {project.output_format.replaceAll("_", " ")}{" "}
            · Version {current.version_number}
          </p>
        </div>
        <a
          href={`/app/projects/${project.id}/download`}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-[#171716] px-5 text-sm font-semibold text-white"
        >
          <Download size={17} />
          Download PNG
        </a>
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
        <Card className="overflow-hidden bg-[#e9e7df] p-4 sm:p-8">
          <img
            className="mx-auto h-auto max-h-[78vh] w-auto rounded-xl object-contain shadow-[0_20px_60px_rgba(20,19,16,.2)]"
            src={current.imageUrl}
            alt={`${current.headline} creative`}
          />
        </Card>
        <div className="grid gap-5">
          <Card className="p-6">
            <h2 className="text-xl font-semibold tracking-[-.03em]">
              Refine this version
            </h2>
            <p className="mt-1 text-sm text-[#77736b]">
              Text and template edits re-render without calling AI.
            </p>
            <form
              action={saveCreativeEdit.bind(null, project.id)}
              className="mt-6 grid gap-5"
            >
              <FormField label="Headline" htmlFor="headline">
                <Input
                  id="headline"
                  name="headline"
                  maxLength={90}
                  defaultValue={current.headline}
                />
              </FormField>
              <FormField label="Supporting copy" htmlFor="supportingCopy">
                <Textarea
                  id="supportingCopy"
                  name="supportingCopy"
                  maxLength={180}
                  defaultValue={current.supporting_copy || ""}
                />
              </FormField>
              <FormField label="Call to action" htmlFor="callToAction">
                <Input
                  id="callToAction"
                  name="callToAction"
                  maxLength={40}
                  defaultValue={current.call_to_action}
                />
              </FormField>
              <FormField label="Caption" htmlFor="caption">
                <Textarea
                  id="caption"
                  name="caption"
                  maxLength={2200}
                  defaultValue={current.caption}
                />
              </FormField>
              <FormField label="Hashtags" htmlFor="hashtags">
                <Input
                  id="hashtags"
                  name="hashtags"
                  defaultValue={(current.hashtags || []).join(" ")}
                />
              </FormField>
              <FormField label="Template" htmlFor="templateKey">
                <select
                  id="templateKey"
                  name="templateKey"
                  className="h-12 rounded-xl border border-[#d9d7d0] bg-white px-4"
                  defaultValue={current.template_key}
                >
                  {Object.entries(templateRegistry).map(([key, value]) => (
                    <option key={key} value={key}>
                      {value.label}
                    </option>
                  ))}
                </select>
              </FormField>
              <Button type="submit">
                <Save size={17} />
                Save as new version
              </Button>
            </form>
          </Card>
          <Card className="p-6">
            <h2 className="font-semibold">Regenerate</h2>
            <div className="mt-4 grid gap-2">
              <form
                action={regenerateCreative.bind(
                  null,
                  project.id,
                  "REGENERATE_COPY",
                )}
              >
                <Button
                  type="submit"
                  variant="outline"
                  className="w-full justify-start"
                >
                  <RefreshCw size={16} />
                  Regenerate copy
                </Button>
              </form>
              <form
                action={regenerateCreative.bind(
                  null,
                  project.id,
                  "REGENERATE_VISUAL",
                )}
              >
                <Button
                  type="submit"
                  variant="outline"
                  className="w-full justify-start"
                >
                  <RefreshCw size={16} />
                  Regenerate visual
                </Button>
              </form>
              <form
                action={regenerateCreative.bind(
                  null,
                  project.id,
                  "REGENERATE_ALL",
                )}
              >
                <Button
                  type="submit"
                  variant="outline"
                  className="w-full justify-start"
                >
                  <RefreshCw size={16} />
                  Regenerate everything
                </Button>
              </form>
            </div>
          </Card>
        </div>
      </div>
      <section className="mt-10">
        <h2 className="text-2xl font-semibold tracking-[-.04em]">
          Version history
        </h2>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {signedVersions.map((version) => (
            <Card key={version.id} className="overflow-hidden">
              <img
                className="aspect-square w-full object-cover"
                src={version.imageUrl}
                alt={`Version ${version.version_number} thumbnail`}
              />
              <div className="p-4">
                <div className="flex items-center justify-between">
                  <p className="font-semibold">
                    Version {version.version_number}
                  </p>
                  <span className="text-xs text-[#77736b]">
                    {version.change_type.replaceAll("_", " ")}
                  </span>
                </div>
                <p className="mt-1 text-xs text-[#77736b]">
                  {new Date(version.created_at).toLocaleString()} ·{" "}
                  {
                    templateRegistry[
                      version.template_key as keyof typeof templateRegistry
                    ]?.label
                  }
                </p>
                <div className="mt-4 flex gap-2">
                  <a
                    href={version.imageUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-full border border-[#d9d7d0] px-3 py-2 text-xs font-semibold"
                  >
                    Preview
                  </a>
                  <form
                    action={restoreCreative.bind(null, project.id, version.id)}
                  >
                    <Button type="submit" size="sm" variant="ghost">
                      <RotateCcw size={14} />
                      Restore
                    </Button>
                  </form>
                </div>
              </div>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}

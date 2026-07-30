import Link from "next/link";

import {
  completeCreativeEditorTestRun,
  startCreativeEditorTestRun,
  updateCreativeEditorTemplateQualification,
} from "@/app/actions/internal-testing";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestWorkspaceAccess } from "@/lib/internal-testing/access";
import { EDITABLE_DOCUMENT_SCHEMA_VERSION } from "@/lib/creative-editor/contracts";
import { internalTemplateDefinitions } from "@/lib/templates/internal-template-definitions";
import { qualifyTemplateDefinitions } from "@/lib/templates/qualification";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export default async function CreativeEditorTestingPage({
  params,
  searchParams,
}: {
  params: Promise<{ testWorkspaceId: string }>;
  searchParams: Promise<{ run?: string }>;
}) {
  const { testWorkspaceId } = await params;
  const query = await searchParams;
  const user = await requireUser();
  const testWorkspace = await requireInternalTestWorkspaceAccess(
    user.id,
    testWorkspaceId,
  );
  const database = createSupabaseAdminClient();
  const [projectsResult, runsResult, qualificationResult] = await Promise.all([
    database
      .from("creative_projects")
      .select("id,title,current_version_id,creative_type,output_format")
      .eq("workspace_id", testWorkspace.workspace_id)
      .order("updated_at", { ascending: false })
      .limit(20),
    database
      .from("creative_editor_test_runs")
      .select(
        "id,project_id,status,outcome,notes,created_at,creative_projects(title)",
      )
      .eq("internal_test_workspace_id", testWorkspaceId)
      .order("created_at", { ascending: false })
      .limit(20),
    database
      .from("creative_editor_template_qualifications")
      .select("template_id,template_version,status,qualified_formats,notes"),
  ]);
  if (projectsResult.error) throw projectsResult.error;
  if (runsResult.error) throw runsResult.error;
  if (qualificationResult.error) throw qualificationResult.error;
  const persisted = new Map(
    (qualificationResult.data ?? []).map((row) => [
      `${row.template_id}:${row.template_version}`,
      row,
    ]),
  );
  const qualification = qualifyTemplateDefinitions(
    internalTemplateDefinitions,
  ).results;
  const activeRun = (runsResult.data ?? []).find((run) => run.id === query.run);
  return (
    <div className="pb-10">
      <Link
        href={`/app/testing/${testWorkspaceId}`}
        className="text-sm font-semibold text-[#6a655c]"
      >
        ← Testing Centre
      </Link>
      <div className="mt-5">
        <p className="eyebrow mb-3">Internal only</p>
        <h1 className="text-4xl font-semibold tracking-[-.05em]">
          Creative Editor testing
        </h1>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-[#67625a]">
          Test the real editor against this isolated workspace. Capture a
          qualitative result for each run; publishing remains disabled.
        </p>
      </div>
      <Card className="mt-7 p-6">
        <h2 className="text-xl font-semibold">Template qualification</h2>
        <p className="mt-1 text-sm text-[#67625a]">
          Qualification is explicit per template and format. No template is
          promoted automatically.
        </p>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          {qualification.map((item) => {
            const record = persisted.get(`${item.templateId}:${item.version}`);
            const status = record?.status ?? "NOT_STARTED";
            return (
              <div
                key={`${item.templateId}:${item.version}`}
                className="rounded-xl border border-[#e2ddd5] p-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <strong>{item.templateId}</strong>
                  <span className="rounded-full bg-[#f1efe9] px-2 py-1 text-[10px] font-bold">
                    {status.replaceAll("_", " ")}
                  </span>
                </div>
                <p className="mt-2 text-xs text-[#706b63]">
                  Schema {EDITABLE_DOCUMENT_SCHEMA_VERSION} ·{" "}
                  {record?.qualified_formats?.join(", ") ||
                    "No formats qualified"}
                </p>
                <p className="mt-2 text-xs text-[#706b63]">
                  {record?.notes ??
                    item.issues.map((issue) => issue.message).join(" ")}
                </p>
                <form
                  action={updateCreativeEditorTemplateQualification.bind(
                    null,
                    testWorkspaceId,
                  )}
                  className="mt-3 flex flex-wrap gap-2"
                >
                  <input
                    type="hidden"
                    name="templateId"
                    value={item.templateId}
                  />
                  <input
                    type="hidden"
                    name="templateVersion"
                    value={item.version}
                  />
                  <select
                    name="status"
                    defaultValue={status}
                    className="h-8 rounded-lg border border-[#d9d4cc] bg-white px-2 text-[11px]"
                  >
                    <option value="NOT_STARTED">Not started</option>
                    <option value="IN_PROGRESS">In progress</option>
                    <option value="QUALIFIED">Qualified</option>
                    <option value="REJECTED">Rejected</option>
                  </select>
                  <label className="flex items-center gap-1 text-[11px]">
                    <input
                      type="checkbox"
                      name="formats"
                      value="INSTAGRAM_SQUARE"
                      defaultChecked={record?.qualified_formats?.includes(
                        "INSTAGRAM_SQUARE",
                      )}
                    />
                    Square
                  </label>
                  <label className="flex items-center gap-1 text-[11px]">
                    <input
                      type="checkbox"
                      name="formats"
                      value="INSTAGRAM_PORTRAIT"
                      defaultChecked={record?.qualified_formats?.includes(
                        "INSTAGRAM_PORTRAIT",
                      )}
                    />
                    Portrait
                  </label>
                  <Button
                    type="submit"
                    variant="outline"
                    size="sm"
                    className="h-8 text-[11px]"
                  >
                    Update
                  </Button>
                </form>
              </div>
            );
          })}
        </div>
      </Card>
      <div className="mt-4 grid gap-4 lg:grid-cols-[1.1fr_.9fr]">
        <Card className="p-6">
          <h2 className="text-xl font-semibold">Start a test run</h2>
          <p className="mt-1 text-sm text-[#67625a]">
            The selected project and version are recorded before the editor
            opens.
          </p>
          <div className="mt-4 grid gap-3">
            {(projectsResult.data ?? []).map((project) => (
              <form
                key={project.id}
                action={startCreativeEditorTestRun.bind(null, testWorkspaceId)}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e2ddd5] p-4"
              >
                <input type="hidden" name="projectId" value={project.id} />
                <div>
                  <strong>{project.title}</strong>
                  <p className="mt-1 text-xs text-[#706b63]">
                    {project.creative_type.replaceAll("_", " ")} ·{" "}
                    {project.output_format.replaceAll("_", " ")}
                  </p>
                </div>
                <Button
                  type="submit"
                  size="sm"
                  disabled={!project.current_version_id}
                >
                  Open editor
                </Button>
              </form>
            ))}
            {!(projectsResult.data ?? []).length ? (
              <p className="text-sm text-[#706b63]">
                Create a project in this test workspace first.
              </p>
            ) : null}
          </div>
        </Card>
        <Card className="p-6">
          <h2 className="text-xl font-semibold">Record outcome</h2>
          {activeRun ? (
            <form
              action={completeCreativeEditorTestRun.bind(
                null,
                testWorkspaceId,
                activeRun.id,
              )}
              className="mt-4 grid gap-3"
            >
              <p className="text-sm text-[#67625a]">
                Complete the run after checking load, keyboard controls, direct
                edits, autosave, save and version state.
              </p>
              <select
                name="outcome"
                className="h-11 rounded-xl border border-[#d9d4cc] bg-white px-3 text-sm"
                defaultValue="USABLE"
              >
                <option value="PREFERRED">Preferred</option>
                <option value="USABLE">Usable</option>
                <option value="NEEDS_WORK">Needs work</option>
                <option value="UNUSABLE">Unusable</option>
              </select>
              <textarea
                name="notes"
                rows={4}
                maxLength={2000}
                placeholder="Observed outcome, browser/device and any failure code"
                className="rounded-xl border border-[#d9d4cc] p-3 text-sm"
              />
              <Button type="submit">Save outcome</Button>
            </form>
          ) : (
            <p className="mt-4 text-sm text-[#706b63]">
              Open a test run to record its outcome.
            </p>
          )}
        </Card>
      </div>
      <Card className="mt-4 p-6">
        <h2 className="text-xl font-semibold">Recent editor runs</h2>
        <div className="mt-4 divide-y divide-[#e4e0d9]">
          {(runsResult.data ?? []).map((run) => (
            <div
              key={run.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
            >
              <span>
                <strong>
                  {(Array.isArray(run.creative_projects)
                    ? run.creative_projects[0]
                    : run.creative_projects
                  )?.title ?? "Project"}
                </strong>
                <span className="ml-2 text-[#706b63]">
                  {run.status.toLowerCase()} ·{" "}
                  {run.outcome?.replaceAll("_", " ") ?? "not rated"}
                </span>
              </span>
              <time className="text-xs text-[#706b63]">
                {new Date(run.created_at).toLocaleString()}
              </time>
            </div>
          ))}
          {!(runsResult.data ?? []).length ? (
            <p className="py-3 text-sm text-[#706b63]">
              No editor runs recorded yet.
            </p>
          ) : null}
        </div>
      </Card>
    </div>
  );
}

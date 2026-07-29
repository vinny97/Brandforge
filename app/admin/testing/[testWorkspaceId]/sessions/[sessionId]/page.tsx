import Link from "next/link";
import { ExternalLink } from "lucide-react";

import { updateInternalAttemptReview } from "@/app/actions/internal-testing";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestWorkspaceAccess } from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export default async function TestSessionPage({
  params,
}: {
  params: Promise<{ testWorkspaceId: string; sessionId: string }>;
}) {
  const { testWorkspaceId, sessionId } = await params;
  const user = await requireUser();
  await requireInternalTestWorkspaceAccess(user.id, testWorkspaceId, {
    write: true,
  });
  const database = createSupabaseAdminClient();
  const { data: session, error } = await database
    .from("internal_test_sessions")
    .select("id,title,input_brief,workspace_id,brand_id")
    .eq("id", sessionId)
    .eq("internal_test_workspace_id", testWorkspaceId)
    .single();
  if (error) throw error;
  const { data: attempts } = await database
    .from("internal_test_attempts")
    .select(
      "id,attempt_number,project_id,simulated_credit_estimate,simulated_credit_final,internal_outcome,internal_notes,created_at,creative_projects(title,status,creative_versions(id,headline,supporting_copy,call_to_action,caption,template_key,final_asset_id,created_at))",
    )
    .eq("internal_test_session_id", sessionId)
    .order("attempt_number", { ascending: true });
  return (
    <div className="pb-10">
      <Link
        href={`/app/testing/${testWorkspaceId}`}
        className="text-sm font-semibold text-[#6a655c]"
      >
        ← Test workspace
      </Link>
      <div className="mt-6 flex items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#c35435]">
            Test session
          </p>
          <h1 className="mt-2 text-4xl font-semibold tracking-[-.05em]">
            {session.title}
          </h1>
          <p className="mt-2 text-[#67625a]">
            {session.input_brief ?? "No additional scenario notes."}
          </p>
        </div>
        <Link
          href={`/app/testing/${testWorkspaceId}/create?sessionId=${session.id}`}
          className="rounded-full bg-[#1e1d19] px-4 py-2.5 text-sm font-semibold text-white"
        >
          Try another design
        </Link>
      </div>
      <p className="mt-7 text-sm text-[#6e685f]">
        Compare attempts side by side below. The records preserve the creative
        project, template output and test-only assessment without exposing
        prompts or provider credentials.
      </p>
      <div className="mt-5 grid gap-4 xl:grid-cols-2">
        {attempts?.map((attempt) => {
          const project = Array.isArray(attempt.creative_projects)
            ? attempt.creative_projects[0]
            : attempt.creative_projects;
          const versions =
            project && Array.isArray(project.creative_versions)
              ? project.creative_versions
              : [];
          const version = versions?.[0];
          return (
            <Card key={attempt.id} className="p-5">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#a44b34]">
                    Attempt {attempt.attempt_number}
                  </p>
                  <h2 className="mt-1 text-lg font-semibold">
                    {version?.headline ?? project?.title ?? "Generation queued"}
                  </h2>
                </div>
                <span className="rounded-full bg-[#f2eee7] px-2 py-1 text-xs">
                  {project?.status ?? "QUEUED"}
                </span>
              </div>
              <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-[#7a746b]">CTA</dt>
                  <dd className="mt-1 font-medium">
                    {version?.call_to_action ?? "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#7a746b]">Template</dt>
                  <dd className="mt-1 font-medium">
                    {version?.template_key ?? "Pending"}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#7a746b]">Estimated customer cost</dt>
                  <dd className="mt-1 font-medium">
                    {attempt.simulated_credit_estimate} credits
                  </dd>
                </div>
                <div>
                  <dt className="text-[#7a746b]">QA</dt>
                  <dd className="mt-1 font-medium">Available after render</dd>
                </div>
              </dl>
              {attempt.project_id && (
                <Link
                  href={`/app/projects/${attempt.project_id}`}
                  className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#9a503b]"
                >
                  Inspect real project <ExternalLink size={15} />
                </Link>
              )}
              <form
                action={updateInternalAttemptReview.bind(null, attempt.id)}
                className="mt-5 grid gap-3 border-t border-[#e5e0d9] pt-4"
              >
                <select
                  name="outcome"
                  defaultValue={attempt.internal_outcome ?? ""}
                  className="h-10 rounded-xl border border-[#d9d4cc] bg-white px-3 text-sm"
                >
                  <option value="">Set internal outcome</option>
                  <option value="PREFERRED">Preferred</option>
                  <option value="USABLE">Usable</option>
                  <option value="NEEDS_WORK">Needs work</option>
                  <option value="UNUSABLE">Unusable</option>
                </select>
                <textarea
                  name="notes"
                  defaultValue={attempt.internal_notes ?? ""}
                  rows={2}
                  placeholder="Internal note: wrong image, strong layout…"
                  className="rounded-xl border border-[#d9d4cc] bg-white p-3 text-sm"
                />
                <Button size="sm" variant="outline" type="submit">
                  Save internal assessment
                </Button>
              </form>
            </Card>
          );
        })}
      </div>
      {!attempts?.length && (
        <Card className="mt-5 p-8 text-center text-sm text-[#6b665e]">
          No attempts yet.
        </Card>
      )}
    </div>
  );
}

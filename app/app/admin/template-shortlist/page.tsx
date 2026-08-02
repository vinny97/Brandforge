import Link from "next/link";

import { updateTemplateRebuildCandidate } from "@/app/actions/template-references";
import { Card } from "@/components/ui/card";
import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestAdmin } from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type Candidate = {
  id: string;
  reference_id: string | null;
  cluster_id: string | null;
  proposed_family: string;
  priority_score: number;
  reason_summary: string;
  recommended_action: string;
  approved: boolean;
};

type Reference = {
  id: string;
  source_label: string;
  source_path: string;
  reference_family: string | null;
  business_model_hint: string | null;
};

type Cluster = { id: string; cluster_name: string; status: string };

export default async function TemplateShortlistPage() {
  const user = await requireUser();
  await requireInternalTestAdmin(user.id);
  const database = createSupabaseAdminClient();
  const { data, error } = await database
    .from("template_rebuild_candidates")
    .select(
      "id,reference_id,cluster_id,proposed_family,priority_score,reason_summary,recommended_action,approved",
    )
    .order("approved", { ascending: true })
    .order("priority_score", { ascending: false })
    .limit(120);
  if (error) throw error;
  const candidates = (data ?? []) as Candidate[];
  const referenceIds = candidates
    .map((candidate) => candidate.reference_id)
    .filter((id): id is string => Boolean(id));
  const clusterIds = candidates
    .map((candidate) => candidate.cluster_id)
    .filter((id): id is string => Boolean(id));
  const [
    { data: referenceRows, error: referenceError },
    { data: clusterRows, error: clusterError },
  ] = await Promise.all([
    referenceIds.length
      ? database
          .from("template_references")
          .select(
            "id,source_label,source_path,reference_family,business_model_hint",
          )
          .in("id", referenceIds)
      : Promise.resolve({ data: [], error: null }),
    clusterIds.length
      ? database
          .from("template_reference_clusters")
          .select("id,cluster_name,status")
          .in("id", clusterIds)
      : Promise.resolve({ data: [], error: null }),
  ]);
  if (referenceError) throw referenceError;
  if (clusterError) throw clusterError;
  const references = new Map(
    ((referenceRows ?? []) as Reference[]).map((reference) => [
      reference.id,
      reference,
    ]),
  );
  const clusters = new Map(
    ((clusterRows ?? []) as Cluster[]).map((cluster) => [cluster.id, cluster]),
  );

  return (
    <div className="pb-10">
      <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[.16em] text-[#c35435]">
            Internal only
          </p>
          <h1 className="mt-2 text-4xl font-semibold tracking-[-.05em]">
            Template rebuild shortlist
          </h1>
          <p className="mt-3 max-w-3xl text-[#67625a]">
            Approve a reference or cluster for a structured rebuild. Approval
            never promotes a design to customer selection; renderer
            implementation and qualification still remain required.
          </p>
        </div>
        <Link
          href="/app/admin/template-references"
          className="rounded-full border border-[#dcd7cf] bg-white px-4 py-2 text-sm font-semibold"
        >
          Reference library
        </Link>
      </div>

      {candidates.length ? (
        <div className="mt-7 grid gap-4">
          {candidates.map((candidate) => {
            const reference = candidate.reference_id
              ? references.get(candidate.reference_id)
              : null;
            const cluster = candidate.cluster_id
              ? clusters.get(candidate.cluster_id)
              : null;
            return (
              <Card key={candidate.id} className="p-5 sm:p-6">
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[#fff0eb] px-2.5 py-1 text-xs font-semibold text-[#a8422b]">
                        Priority {candidate.priority_score}
                      </span>
                      {candidate.approved ? (
                        <span className="rounded-full bg-[#e8f5ec] px-2.5 py-1 text-xs font-semibold text-[#28643e]">
                          Approved for rebuild
                        </span>
                      ) : (
                        <span className="rounded-full bg-[#f4f1ec] px-2.5 py-1 text-xs font-semibold text-[#625d55]">
                          Needs review
                        </span>
                      )}
                    </div>
                    <h2 className="mt-3 text-xl font-semibold">
                      {candidate.proposed_family.replaceAll("_", " ")}
                    </h2>
                    <p className="mt-2 text-sm text-[#625d55]">
                      {reference
                        ? `${reference.source_label} · ${reference.business_model_hint ?? "no business hint"}`
                        : (cluster?.cluster_name ??
                          "Source record unavailable")}
                    </p>
                    <p className="mt-3 max-w-3xl text-sm text-[#625d55]">
                      {candidate.reason_summary}
                    </p>
                  </div>
                  <form
                    action={updateTemplateRebuildCandidate}
                    className="grid min-w-64 gap-2 text-sm"
                  >
                    <input type="hidden" name="id" value={candidate.id} />
                    <label>
                      Family
                      <input
                        name="proposedFamily"
                        defaultValue={candidate.proposed_family}
                        className="mt-1 w-full rounded-lg border border-[#ded8cf] px-2.5 py-2"
                      />
                    </label>
                    <label>
                      Priority
                      <input
                        name="priorityScore"
                        type="number"
                        min="0"
                        max="100"
                        defaultValue={candidate.priority_score}
                        className="mt-1 w-full rounded-lg border border-[#ded8cf] px-2.5 py-2"
                      />
                    </label>
                    <label>
                      Action
                      <select
                        name="recommendedAction"
                        defaultValue={candidate.recommended_action}
                        className="mt-1 w-full rounded-lg border border-[#ded8cf] px-2.5 py-2"
                      >
                        <option value="REBUILD_AS_NEW_FAMILY">
                          Rebuild as new family
                        </option>
                        <option value="REBUILD_AS_VARIANT">
                          Rebuild as variant
                        </option>
                        <option value="KEEP_AS_REFERENCE_ONLY">
                          Keep as reference only
                        </option>
                        <option value="REJECT">Reject</option>
                      </select>
                    </label>
                    <label>
                      Reason
                      <textarea
                        name="reasonSummary"
                        defaultValue={candidate.reason_summary}
                        rows={3}
                        className="mt-1 w-full rounded-lg border border-[#ded8cf] px-2.5 py-2"
                      />
                    </label>
                    <input
                      type="hidden"
                      name="approved"
                      value={candidate.approved ? "false" : "true"}
                    />
                    <button className="rounded-lg bg-[#1e1d19] px-3 py-2 font-semibold text-white">
                      {candidate.approved
                        ? "Return to review"
                        : "Approve for rebuild"}
                    </button>
                  </form>
                </div>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card className="mt-7 grid min-h-64 place-items-center p-8 text-center">
          <div>
            <h2 className="text-xl font-semibold">No rebuild candidates yet</h2>
            <p className="mt-2 text-sm text-[#6a655c]">
              Import the reference library, then run the clustering script to
              create an explainable shortlist.
            </p>
          </div>
        </Card>
      )}
    </div>
  );
}

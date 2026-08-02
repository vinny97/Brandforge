import { createRequire } from "node:module";

import { createClient } from "@supabase/supabase-js";

import {
  suggestReferenceClusters,
  type ClusterableReference,
} from "../lib/templates/reference-clustering";

const apply = process.argv.includes("--apply");
const require = createRequire(import.meta.url);
const NodeWebSocket = require("ws");

function environment(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required when using --apply.`);
  return value;
}

async function main() {
  if (!apply) {
    console.log(
      "Dry-run needs a deployed reference library. Run with --apply after import to persist initial metadata clusters.",
    );
    return;
  }
  const database = createClient(
    environment("NEXT_PUBLIC_SUPABASE_URL"),
    environment("SUPABASE_SERVICE_ROLE_KEY"),
    {
      auth: { autoRefreshToken: false, persistSession: false },
      realtime: {
        transport: NodeWebSocket as unknown as typeof globalThis.WebSocket,
      },
    },
  );
  const { data, error } = await database
    .from("template_references")
    .select(
      "id,source_label,reference_family,layout_type,business_model_hint,rebuild_priority,reusability_score,risk_score,copyright_risk,status",
    );
  if (error) throw error;
  const clusters = suggestReferenceClusters(
    (data ?? []) as ClusterableReference[],
  );
  let candidates = 0;
  for (const suggestion of clusters) {
    const { data: cluster, error: clusterError } = await database
      .from("template_reference_clusters")
      .upsert(
        {
          cluster_key: suggestion.clusterKey,
          cluster_name: suggestion.clusterName,
          family: suggestion.family,
          business_model_hint: suggestion.businessModelHint,
          description:
            "Initial metadata-derived cluster. Confirm, merge or split during review.",
          priority_score: suggestion.priorityScore,
        },
        { onConflict: "cluster_key" },
      )
      .select("id")
      .single();
    if (clusterError) throw clusterError;
    const { error: itemsError } = await database
      .from("template_reference_cluster_items")
      .upsert(
        suggestion.members.map((member) => ({
          cluster_id: cluster.id,
          reference_id: member.referenceId,
          role: member.role,
          similarity_score: member.similarityScore,
        })),
        { onConflict: "cluster_id,reference_id" },
      );
    if (itemsError) throw itemsError;
    if (suggestion.candidate) {
      const { error: candidateError } = await database
        .from("template_rebuild_candidates")
        .upsert(
          {
            reference_id: suggestion.candidate.referenceId,
            proposed_family: suggestion.candidate.proposedFamily,
            priority_score: suggestion.candidate.priorityScore,
            reason_summary: suggestion.candidate.reasonSummary,
            recommended_action: suggestion.candidate.recommendedAction,
          },
          { onConflict: "reference_id" },
        );
      if (candidateError) throw candidateError;
      candidates += 1;
    }
  }
  console.log(
    JSON.stringify({ clusters: clusters.length, candidates }, null, 2),
  );
}

await main();

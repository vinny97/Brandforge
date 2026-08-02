export type ClusterableReference = {
  id: string;
  source_label: string;
  reference_family: string | null;
  layout_type: string | null;
  business_model_hint: string | null;
  rebuild_priority: number;
  reusability_score: number;
  risk_score: number;
  copyright_risk: number;
  status: string;
};

export type ReferenceClusterSuggestion = {
  clusterKey: string;
  clusterName: string;
  family: string;
  businessModelHint: string;
  priorityScore: number;
  members: Array<{
    referenceId: string;
    role: "ANCHOR" | "STRONG_EXAMPLE" | "VARIANT" | "DUPLICATE";
    similarityScore: number;
  }>;
  candidate: {
    referenceId: string;
    proposedFamily: string;
    priorityScore: number;
    reasonSummary: string;
    recommendedAction:
      | "REBUILD_AS_NEW_FAMILY"
      | "REBUILD_AS_VARIANT"
      | "KEEP_AS_REFERENCE_ONLY"
      | "REJECT";
  } | null;
};

function clean(value: string | null, fallback: string) {
  return (value ?? fallback)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 80);
}

function score(values: number[]) {
  return Math.round(
    values.reduce((total, value) => total + value, 0) / values.length,
  );
}

function memberRole(
  index: number,
): ReferenceClusterSuggestion["members"][number]["role"] {
  if (index === 0) return "ANCHOR";
  if (index < 4) return "STRONG_EXAMPLE";
  return "VARIANT";
}

/**
 * Initial, explainable clustering. It intentionally uses reviewable metadata
 * rather than opaque visual similarity; later CV similarity can enrich, not
 * replace, these clusters.
 */
export function suggestReferenceClusters(
  references: ClusterableReference[],
): ReferenceClusterSuggestion[] {
  const eligible = references.filter(
    (reference) =>
      !["ARCHIVED", "REJECTED", "CONVERTED"].includes(reference.status) &&
      Boolean(reference.reference_family),
  );
  const groups = new Map<string, ClusterableReference[]>();
  for (const reference of eligible) {
    const family = clean(reference.reference_family, "unclassified");
    const businessModel = clean(reference.business_model_hint, "other");
    const layout = clean(reference.layout_type, "general");
    const key = `${family}__${businessModel}__${layout}`;
    groups.set(key, [...(groups.get(key) ?? []), reference]);
  }
  return [...groups.entries()]
    .map(([clusterKey, members]) => {
      const ordered = [...members].sort(
        (left, right) =>
          right.rebuild_priority - left.rebuild_priority ||
          right.reusability_score - left.reusability_score ||
          left.source_label.localeCompare(right.source_label),
      );
      const anchor = ordered[0]!;
      const priorityScore = score(
        ordered.map((reference) =>
          Math.round(
            reference.rebuild_priority * 0.5 +
              reference.reusability_score * 0.35 +
              (100 - reference.risk_score) * 0.15,
          ),
        ),
      );
      const family = clean(anchor.reference_family, "unclassified");
      const businessModel = clean(anchor.business_model_hint, "other");
      const recommendedAction =
        priorityScore >= 70
          ? "REBUILD_AS_NEW_FAMILY"
          : priorityScore >= 48
            ? "REBUILD_AS_VARIANT"
            : "KEEP_AS_REFERENCE_ONLY";
      return {
        clusterKey,
        clusterName: `${family.replaceAll("_", " ")} · ${businessModel.replaceAll("_", " ")}`,
        family,
        businessModelHint: businessModel,
        priorityScore,
        members: ordered.map((reference, index) => ({
          referenceId: reference.id,
          role: memberRole(index),
          similarityScore: Math.max(45, 100 - index * 7),
        })),
        candidate:
          recommendedAction === "KEEP_AS_REFERENCE_ONLY"
            ? null
            : {
                referenceId: anchor.id,
                proposedFamily: family,
                priorityScore,
                reasonSummary: `${ordered.length} reference${ordered.length === 1 ? "" : "s"} share the ${family.replaceAll("_", " ")} pattern for ${businessModel.replaceAll("_", " ")} businesses. ${anchor.source_label} is the strongest current anchor.`,
                recommendedAction,
              },
      } satisfies ReferenceClusterSuggestion;
    })
    .sort(
      (left, right) =>
        right.priorityScore - left.priorityScore ||
        left.clusterKey.localeCompare(right.clusterKey),
    );
}

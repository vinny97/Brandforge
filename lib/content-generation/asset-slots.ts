import type {
  AssetRole,
  ConceptAssetAssignment,
  ContentConcept,
  MediaStrategy,
} from "./types";

export type AvailableAsset = {
  id: string;
  source?: string;
  type?: string;
  subjectTags?: string[];
  isPreferred?: boolean;
};

const roleAliases: Record<AssetRole, string[]> = {
  HERO_PRODUCT: ["product", "hero", "packaging", "product_photo"],
  PRODUCT_CUTOUT: ["product", "cutout", "packaging"],
  APP_SCREENSHOT: ["screenshot", "app", "ui", "dashboard", "product_screenshot"],
  UI_SCREENSHOT: ["screenshot", "ui", "interface", "dashboard"],
  LOGO: ["logo", "brandmark", "wordmark"],
  CUSTOMER_PHOTO: ["customer", "client", "people"],
  FOUNDER_PHOTO: ["founder", "owner", "ceo", "director"],
  TEAM_PHOTO: ["team", "staff", "people"],
  LOCATION_PHOTO: ["location", "storefront", "office", "venue"],
  LIFESTYLE_IMAGE: ["lifestyle", "scene", "context"],
  BEFORE_IMAGE: ["before", "before_after"],
  AFTER_IMAGE: ["after", "result", "before_after"],
  TESTIMONIAL: ["testimonial", "review", "quote"],
  PROOF_BADGE: ["badge", "proof", "award", "cert"],
  BACKGROUND_IMAGE: ["background", "texture", "scene"],
  SUPPORTING_IMAGE: ["supporting", "image", "photo"],
  DECORATIVE_ELEMENT: ["decorative", "icon"],
};

/** Default slots for a concept type / media strategy. */
export function requiredRolesForConcept(input: {
  conceptType: ContentConcept["conceptType"];
  mediaStrategy: MediaStrategy;
  angle?: string;
}): AssetRole[] {
  if (input.mediaStrategy === "TYPOGRAPHY_ONLY") return [];
  if (input.angle?.includes("proof") || input.angle?.includes("testimonial"))
    return ["TESTIMONIAL", "LOGO"];
  if (input.angle?.includes("screenshot") || input.angle?.includes("feature"))
    return ["APP_SCREENSHOT", "LOGO"];
  if (input.conceptType === "CREATIVE")
    return input.mediaStrategy === "AI_GENERATED"
      ? ["SUPPORTING_IMAGE"]
      : ["HERO_PRODUCT", "SUPPORTING_IMAGE"];
  if (input.conceptType === "TEMPLATE_PRIMARY")
    return ["HERO_PRODUCT", "LOGO"];
  return ["SUPPORTING_IMAGE"];
}

function assetMatchesRole(asset: AvailableAsset, role: AssetRole) {
  const haystack = [
    asset.type,
    ...(asset.subjectTags ?? []),
    asset.source,
  ]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
  return roleAliases[role].some((alias) => haystack.includes(alias));
}

function sourceForAsset(asset?: AvailableAsset): ConceptAssetAssignment["source"] {
  if (!asset) return "NONE";
  const source = (asset.source ?? "").toUpperCase();
  if (source.includes("WEBSITE")) return "WEBSITE";
  if (source.includes("STOCK")) return "STOCK";
  if (source.includes("GENERAT") || source.includes("AI")) return "GENERATED";
  return "CUSTOMER_UPLOAD";
}

/**
 * Assign existing BrandForge library assets to concept roles.
 * Does not create a second asset store.
 */
export function assignAssetsToConcept(input: {
  concept: ContentConcept;
  availableAssets: AvailableAsset[];
  preferredAssetIds?: string[];
}): {
  assignments: ConceptAssetAssignment[];
  assignedAssetIds: string[];
  mediaStrategy: MediaStrategy;
  requiresAiGeneration: boolean;
  fallbackNotes: string[];
} {
  const preferred = new Set(input.preferredAssetIds ?? []);
  const used = new Set<string>();
  const orderedAssets = [...input.availableAssets].sort((left, right) => {
    const leftPref = preferred.has(left.id) || left.isPreferred ? 1 : 0;
    const rightPref = preferred.has(right.id) || right.isPreferred ? 1 : 0;
    return rightPref - leftPref;
  });

  const roles =
    input.concept.requiredAssetRoles.length > 0
      ? input.concept.requiredAssetRoles
      : requiredRolesForConcept({
          conceptType: input.concept.conceptType,
          mediaStrategy: input.concept.mediaStrategy,
          angle: input.concept.angle,
        });

  const assignments: ConceptAssetAssignment[] = [];
  const fallbackNotes: string[] = [];

  for (const role of roles) {
    const match =
      orderedAssets.find(
        (asset) => !used.has(asset.id) && assetMatchesRole(asset, role),
      ) ??
      // First fallback: any unused preferred/relevant asset.
      orderedAssets.find((asset) => !used.has(asset.id));

    if (match) {
      used.add(match.id);
      const exact = assetMatchesRole(match, role);
      assignments.push({
        conceptId: input.concept.id,
        assetRole: role,
        assetId: match.id,
        source: sourceForAsset(match),
        fitScore: exact ? 0.9 : 0.55,
        required: true,
        assignmentStatus: "ASSIGNED",
        fallbackApplied: exact ? undefined : "role_relaxed",
      });
      if (!exact)
        fallbackNotes.push(
          `Used a compatible asset for ${role.replaceAll("_", " ").toLowerCase()}.`,
        );
    } else {
      assignments.push({
        conceptId: input.concept.id,
        assetRole: role,
        source: "NONE",
        fitScore: 0,
        required: true,
        assignmentStatus: "MISSING",
      });
    }
  }

  const assignedAssetIds = assignments
    .map((item) => item.assetId)
    .filter((id): id is string => Boolean(id));
  const missingRequired = assignments.some(
    (item) => item.required && item.assignmentStatus === "MISSING",
  );

  let mediaStrategy = input.concept.mediaStrategy;
  let requiresAiGeneration = mediaStrategy === "AI_GENERATED";

  // Second fallback: typography when essential assets are missing.
  if (missingRequired && assignedAssetIds.length === 0) {
    mediaStrategy = "TYPOGRAPHY_ONLY";
    requiresAiGeneration = false;
    fallbackNotes.push("Switched to typography-led layout (no suitable assets).");
    for (const assignment of assignments) {
      if (assignment.assignmentStatus === "MISSING") {
        assignment.assignmentStatus = "OPTIONAL";
        assignment.required = false;
        assignment.fallbackApplied = "typography_only";
      }
    }
  } else if (missingRequired && mediaStrategy === "AI_GENERATED") {
    // Keep AI path only when still selected as creative concept.
    for (const assignment of assignments) {
      if (assignment.assignmentStatus === "MISSING") {
        assignment.assignmentStatus = "REQUIRES_GENERATION";
        assignment.source = "GENERATED";
      }
    }
    fallbackNotes.push("Missing assets may require deferred AI supporting media.");
  } else if (missingRequired) {
    mediaStrategy = "TEMPLATE";
    requiresAiGeneration = false;
    fallbackNotes.push("Using template with fewer asset requirements.");
  }

  return {
    assignments,
    assignedAssetIds,
    mediaStrategy,
    requiresAiGeneration,
    fallbackNotes,
  };
}

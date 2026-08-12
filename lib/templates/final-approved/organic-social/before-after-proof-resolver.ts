export type BeforeAfterProofAsset = {
  id: string;
  type:
    | "PRODUCT_IMAGE"
    | "SERVICE_IMAGE"
    | "RESULT_IMAGE"
    | "APP_SCREENSHOT"
    | "BRAND_RELEVANT_IMAGE"
    | "BEFORE_RESULT_IMAGE"
    | "BEFORE_STATE_IMAGE"
    | "BEFORE_SCREENSHOT"
    | "AFTER_RESULT_IMAGE"
    | "AFTER_STATE_IMAGE"
    | "AFTER_SCREENSHOT";
  width: number;
  height: number;
  /** The same non-empty key must be present on both comparison images. */
  pairKey?: string;
  /** Set only when the asset review identifies a believable visible change. */
  transformationVerified?: boolean;
  /** Hero and pair must be from the same business/story. */
  contextKey?: string;
  aiGenerated?: boolean;
};

export type BeforeAfterProofInput = {
  hero: BeforeAfterProofAsset;
  before: BeforeAfterProofAsset;
  after: BeforeAfterProofAsset;
  creativeFormat: "before_after" | "comparison";
  copyAngle: "proof" | "transformation" | "comparison" | "result";
};

export type BeforeAfterProofResolution =
  | { accepted: true }
  | { accepted: false; reason: string };

const heroTypes = new Set<BeforeAfterProofAsset["type"]>([
  "PRODUCT_IMAGE",
  "SERVICE_IMAGE",
  "RESULT_IMAGE",
  "APP_SCREENSHOT",
  "BRAND_RELEVANT_IMAGE",
]);
const beforeTypes = new Set<BeforeAfterProofAsset["type"]>([
  "BEFORE_RESULT_IMAGE",
  "BEFORE_STATE_IMAGE",
  "BEFORE_SCREENSHOT",
]);
const afterTypes = new Set<BeforeAfterProofAsset["type"]>([
  "AFTER_RESULT_IMAGE",
  "AFTER_STATE_IMAGE",
  "AFTER_SCREENSHOT",
]);

function cropSafe(asset: BeforeAfterProofAsset) {
  return asset.width >= 600 && asset.height >= 600;
}

/** Conservative gate: no inferred or unrelated proof is allowed through. */
export function resolveBeforeAfterProof(
  input: BeforeAfterProofInput,
): BeforeAfterProofResolution {
  if (
    !heroTypes.has(input.hero.type) ||
    !beforeTypes.has(input.before.type) ||
    !afterTypes.has(input.after.type)
  )
    return { accepted: false, reason: "INCOMPATIBLE_ASSET_TYPE" };
  if (![input.hero, input.before, input.after].every(cropSafe))
    return { accepted: false, reason: "INSUFFICIENT_RESOLUTION" };
  if (!input.before.pairKey || input.before.pairKey !== input.after.pairKey)
    return { accepted: false, reason: "PAIR_NOT_VERIFIED" };
  if (
    !input.before.transformationVerified ||
    !input.after.transformationVerified
  )
    return { accepted: false, reason: "CHANGE_NOT_VERIFIED" };
  if (
    !input.hero.contextKey ||
    input.hero.contextKey !== input.before.contextKey ||
    input.hero.contextKey !== input.after.contextKey
  )
    return { accepted: false, reason: "HERO_CONTEXT_MISMATCH" };
  if (input.before.aiGenerated || input.after.aiGenerated)
    return { accepted: false, reason: "AI_PROOF_NOT_ALLOWED" };
  if (
    input.creativeFormat !== "before_after" ||
    !["proof", "transformation", "comparison", "result"].includes(
      input.copyAngle,
    )
  )
    return { accepted: false, reason: "COPY_ANGLE_INCOMPATIBLE" };
  return { accepted: true };
}

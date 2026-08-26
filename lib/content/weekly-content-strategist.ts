/**
 * Pure, deterministic planning layer for a brand's first week of content.
 *
 * This deliberately creates directions, not copy or visuals. Generation must
 * still use confirmed brand facts and the evidence/asset checks in the
 * creative pipeline. Keeping this separate lets us test the content mix before
 * it is exposed to onboarding or Autopilot.
 */
export const WEEKLY_CONTENT_PILLARS = [
  "EDUCATE",
  "SHOW",
  "PROVE",
  "PERSONALISE",
  "ENGAGE",
  "UPDATE",
  "PROMOTE",
] as const;

export type WeeklyContentPillar = (typeof WEEKLY_CONTENT_PILLARS)[number];
export type WeeklyBusinessType =
  | "ECOMMERCE"
  | "LOCAL_HOSPITALITY"
  | "LOCAL_SERVICE"
  | "SAAS"
  | "PROFESSIONAL_SERVICE"
  | "OTHER";

export type ConfirmedWeeklyEvidence = {
  kind:
    | "CUSTOMER_QUOTE"
    | "RESULT"
    | "STATISTIC"
    | "PRODUCT"
    | "SERVICE"
    | "LOCATION"
    | "SCREENSHOT"
    | "EVENT"
    | "OFFER";
  /** A confirmed fact the final creative may use. Never an inferred claim. */
  statement: string;
  verified?: boolean;
};

export type WeeklyContentStrategistInput = {
  brandName: string;
  businessType: WeeklyBusinessType;
  productsOrServices: string[];
  goals?: string[];
  audience?: string;
  recentPillars?: WeeklyContentPillar[];
  evidence?: ConfirmedWeeklyEvidence[];
  postCount?: number;
};

export type WeeklyContentDirection = {
  day: number;
  pillar: WeeklyContentPillar;
  objective: string;
  angle: string;
  commercialIntensity: "LOW" | "MEDIUM" | "HIGH";
  evidenceRequired: boolean;
  permittedEvidence: ConfirmedWeeklyEvidence[];
  safetyNotes: string[];
};

export type WeeklyContentPlan = {
  brandName: string;
  businessType: WeeklyBusinessType;
  directions: WeeklyContentDirection[];
  validation: {
    valid: boolean;
    issues: string[];
  };
};

const basePillars: Record<WeeklyBusinessType, WeeklyContentPillar[]> = {
  ECOMMERCE: [
    "SHOW",
    "EDUCATE",
    "PERSONALISE",
    "ENGAGE",
    "PROMOTE",
    "UPDATE",
    "PROVE",
  ],
  LOCAL_HOSPITALITY: [
    "SHOW",
    "PERSONALISE",
    "ENGAGE",
    "UPDATE",
    "EDUCATE",
    "PROMOTE",
    "PROVE",
  ],
  LOCAL_SERVICE: [
    "EDUCATE",
    "SHOW",
    "PERSONALISE",
    "ENGAGE",
    "PROVE",
    "PROMOTE",
    "UPDATE",
  ],
  SAAS: [
    "EDUCATE",
    "SHOW",
    "PROVE",
    "PERSONALISE",
    "ENGAGE",
    "UPDATE",
    "PROMOTE",
  ],
  PROFESSIONAL_SERVICE: [
    "EDUCATE",
    "PERSONALISE",
    "SHOW",
    "PROVE",
    "ENGAGE",
    "UPDATE",
    "PROMOTE",
  ],
  OTHER: [
    "EDUCATE",
    "SHOW",
    "PERSONALISE",
    "ENGAGE",
    "UPDATE",
    "PROMOTE",
    "PROVE",
  ],
};

function hasVerifiedProof(evidence: ConfirmedWeeklyEvidence[]) {
  return evidence.some(
    (item) =>
      item.verified === true &&
      ["CUSTOMER_QUOTE", "RESULT", "STATISTIC"].includes(item.kind),
  );
}

function hasEvidenceForPillar(
  pillar: WeeklyContentPillar,
  evidence: ConfirmedWeeklyEvidence[],
) {
  if (pillar !== "PROVE") return true;
  return hasVerifiedProof(evidence);
}

function rotateAwayFromRecent(
  pillars: WeeklyContentPillar[],
  recent: WeeklyContentPillar[],
) {
  const recentSet = new Set(recent.slice(-3));
  const fresh = pillars.filter((pillar) => !recentSet.has(pillar));
  return fresh.length
    ? [...fresh, ...pillars.filter((pillar) => recentSet.has(pillar))]
    : pillars;
}

function angleFor(
  input: WeeklyContentStrategistInput,
  pillar: WeeklyContentPillar,
) {
  const subject = input.productsOrServices[0] ?? "what the business offers";
  const audience = input.audience ?? "the right customers";
  const byPillar: Record<WeeklyContentPillar, string> = {
    EDUCATE: `A useful, specific tip about ${subject} for ${audience}.`,
    SHOW: `A real look at ${subject}, using a confirmed customer asset where available.`,
    PROVE: `A verified customer quote, result, or statistic about ${subject}.`,
    PERSONALISE: `The people, process, place, or founder behind ${input.brandName}.`,
    ENGAGE: `A simple question or choice that invites ${audience} to respond.`,
    UPDATE: `A timely confirmed update, event, availability, or behind-the-scenes moment.`,
    PROMOTE: `A clear, factual invitation to explore ${subject}.`,
  };
  return byPillar[pillar];
}

function objectiveFor(pillar: WeeklyContentPillar) {
  const objectives: Record<WeeklyContentPillar, string> = {
    EDUCATE: "Build trust by being useful",
    SHOW: "Make the offer tangible",
    PROVE: "Build confidence with verified proof",
    PERSONALISE: "Make the brand feel human",
    ENGAGE: "Start a relevant conversation",
    UPDATE: "Keep the feed timely and active",
    PROMOTE: "Create a clear next step",
  };
  return objectives[pillar];
}

export function validateWeeklyContentPlan(plan: WeeklyContentDirection[]) {
  const issues: string[] = [];
  if (
    plan.some(
      (item) => item.pillar === "PROVE" && !item.permittedEvidence.length,
    )
  )
    issues.push("UNSUPPORTED_PROOF");
  if (plan.filter((item) => item.commercialIntensity === "HIGH").length > 1)
    issues.push("TOO_MANY_PROMOTIONAL_POSTS");
  if (
    plan.some(
      (item, index) => index > 0 && item.pillar === plan[index - 1].pillar,
    )
  )
    issues.push("REPEATED_ADJACENT_PILLAR");
  return { valid: issues.length === 0, issues };
}

export function planWeeklyContent(
  input: WeeklyContentStrategistInput,
): WeeklyContentPlan {
  const count = Math.max(3, Math.min(7, input.postCount ?? 7));
  const evidence = input.evidence ?? [];
  const ordered = rotateAwayFromRecent(
    basePillars[input.businessType],
    input.recentPillars ?? [],
  );
  const usable = ordered.filter((pillar) =>
    hasEvidenceForPillar(pillar, evidence),
  );
  const fallback = ordered.filter((pillar) => pillar !== "PROVE");
  const pillars = usable.length >= count ? usable : fallback;
  const directions: WeeklyContentDirection[] = Array.from(
    { length: count },
    (_, index) => {
      const pillar = pillars[index % pillars.length];
      const permittedEvidence =
        pillar === "PROVE"
          ? evidence.filter(
              (item) =>
                item.verified === true &&
                ["CUSTOMER_QUOTE", "RESULT", "STATISTIC"].includes(item.kind),
            )
          : evidence.filter((item) => item.verified !== false);
      const commercialIntensity: WeeklyContentDirection["commercialIntensity"] =
        pillar === "PROMOTE" ? "HIGH" : pillar === "SHOW" ? "MEDIUM" : "LOW";
      return {
        day: index + 1,
        pillar,
        objective: objectiveFor(pillar),
        angle: angleFor(input, pillar),
        commercialIntensity,
        evidenceRequired: pillar === "PROVE",
        permittedEvidence,
        safetyNotes: [
          "Use only confirmed business facts and customer assets.",
          ...(pillar === "PROVE"
            ? [
                "Do not create proof, results, testimonials, or statistics that are not verified.",
              ]
            : []),
          ...(pillar === "SHOW"
            ? ["Do not invent products, premises, staff, or customer outcomes."]
            : []),
        ],
      };
    },
  );
  return {
    brandName: input.brandName,
    businessType: input.businessType,
    directions,
    validation: validateWeeklyContentPlan(directions),
  };
}

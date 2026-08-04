import { randomUUID } from "node:crypto";

import type {
  ConceptVariationRequest,
  ContentConcept,
} from "./types";

/**
 * Controlled concept variations — change one component without full rebuild.
 * No AI media is generated here.
 */
export function createConceptVariation(
  source: ContentConcept,
  request: ConceptVariationRequest,
): ContentConcept {
  const id = randomUUID();
  const next: ContentConcept = {
    ...source,
    id,
    createdAt: new Date().toISOString(),
    status: "DRAFT",
    visualBrief: {
      ...source.visualBrief,
      conceptId: id,
    },
    assetAssignments: source.assetAssignments?.map((assignment) => ({
      ...assignment,
      conceptId: id,
    })),
  };

  switch (request.variationType) {
    case "HOOK":
      next.hook = `Another angle: ${source.hook}`.slice(0, 90);
      next.title = `Alt hook · ${source.title}`.slice(0, 80);
      next.angle = `${source.angle}_hook_variant`;
      break;
    case "CTA":
      next.callToAction =
        source.callToAction.toLowerCase().includes("learn")
          ? "Get started"
          : "Learn more";
      break;
    case "COPY_LENGTH":
      next.summary = source.summary.split(/[.!?]/)[0]?.slice(0, 120) ?? source.summary;
      next.supportingMessages = (source.supportingMessages ?? []).slice(0, 1);
      break;
    case "TEMPLATE":
      next.templateFamily =
        source.templateFamily === "bold-headline"
          ? "product-spotlight"
          : "bold-headline";
      next.conceptType =
        source.conceptType === "TEMPLATE_PRIMARY"
          ? "TEMPLATE_ALTERNATIVE"
          : "TEMPLATE_PRIMARY";
      break;
    case "ASSET":
      next.assignedAssetIds = [...(source.assignedAssetIds ?? [])].reverse();
      break;
    case "FORMAT":
      next.format = source.format.toUpperCase() === "IMAGE" ? "CAROUSEL" : "IMAGE";
      break;
    case "ANGLE":
      next.angle =
        source.angle === "educational_template"
          ? "problem_solution"
          : "educational_template";
      next.hook = `Reframed: ${source.hook}`.slice(0, 90);
      break;
  }

  if (request.changeInstructions?.length) {
    next.summary = `${next.summary} (${request.changeInstructions.join("; ")})`.slice(
      0,
      280,
    );
  }

  // Preserve requested fields.
  if (request.preserve?.includes("hook")) next.hook = source.hook;
  if (request.preserve?.includes("cta")) next.callToAction = source.callToAction;
  if (request.preserve?.includes("template"))
    next.templateFamily = source.templateFamily;
  if (request.preserve?.includes("assets"))
    next.assignedAssetIds = source.assignedAssetIds;

  next.fitReasons = [
    `Variation: ${request.variationType.toLowerCase().replaceAll("_", " ")}`,
    ...(source.fitReasons ?? []).slice(0, 3),
  ];
  return next;
}

/**
 * Safe abstract remix: combine hook type + narrative + template family.
 * Never pulls competitor assets or distinctive competitor wording.
 */
export function remixAbstractConcept(input: {
  base: ContentConcept;
  hookFrom?: ContentConcept;
  narrativeFrom?: ContentConcept;
  templateFamily?: string;
}): ContentConcept {
  const id = randomUUID();
  return {
    ...input.base,
    id,
    createdAt: new Date().toISOString(),
    status: "DRAFT",
    hook: input.hookFrom?.hook ?? input.base.hook,
    narrativeStructure:
      input.narrativeFrom?.narrativeStructure ?? input.base.narrativeStructure,
    templateFamily: input.templateFamily ?? input.base.templateFamily,
    angle: `remix_${input.base.angle}`,
    title: `Remix: ${input.base.title}`.slice(0, 80),
    visualBrief: {
      ...input.base.visualBrief,
      conceptId: id,
      // Keep customer asset IDs only from the base concept.
      customerAssetIds: input.base.visualBrief.customerAssetIds,
    },
    fitReasons: ["Remixed from abstract structures only", "Uses your brand assets"],
  };
}

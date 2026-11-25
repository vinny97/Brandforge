import { CREATIVE_FORMATS, type CreativeFormat } from "./types";

export type CreativeVarietyAssignmentMarker = {
  creativeFormat: CreativeFormat;
  contentPillar?: string;
  hookStyle?: string;
  ctaType?: string;
  narrativeType?: string;
  platformOutputFormat?: string;
};

export function creativeVarietyAssignmentFromInstructions(
  value: string | null | undefined,
): CreativeVarietyAssignmentMarker | undefined {
  const marker = value?.match(/Creative variety assignment:\s*([^.]*)/i)?.[1];
  if (!marker) return undefined;
  const fields = Object.fromEntries(
    marker.split(";").flatMap((part) => {
      const separator = part.indexOf("=");
      if (separator < 1) return [];
      return [
        [part.slice(0, separator).trim(), part.slice(separator + 1).trim()],
      ];
    }),
  );
  if (!CREATIVE_FORMATS.includes(fields.format as CreativeFormat))
    return undefined;
  return {
    creativeFormat: fields.format as CreativeFormat,
    contentPillar: fields.pillar,
    hookStyle: fields.hook,
    ctaType: fields.cta,
    narrativeType: fields.narrative,
    platformOutputFormat: fields.output,
  };
}

/** Serialize a variety marker for project.additional_instructions. */
export function formatCreativeVarietyAssignment(
  marker: CreativeVarietyAssignmentMarker,
): string {
  return [
    "Creative variety assignment:",
    [
      `format=${marker.creativeFormat}`,
      `pillar=${marker.contentPillar ?? ""}`,
      `hook=${marker.hookStyle ?? ""}`,
      `cta=${marker.ctaType ?? ""}`,
      `narrative=${marker.narrativeType ?? ""}`,
      `output=${marker.platformOutputFormat ?? ""}`,
    ].join("; "),
  ].join(" ");
}

/** True when a preview or Autopilot slot explicitly forbids AI imagery. */
export function varietyDisallowsAiBackground(
  value: string | null | undefined,
): boolean {
  return /AI supporting visuals are disabled for this (?:preview|Autopilot) slot/i.test(
    value ?? "",
  );
}

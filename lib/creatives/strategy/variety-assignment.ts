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

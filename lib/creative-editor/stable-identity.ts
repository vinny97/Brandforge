export function stableLayerId(input: {
  templateId: string;
  templateVersion: number;
  format: string;
  semanticRole: string;
  templateElementKey: string;
  occurrenceIndex?: number;
}) {
  const format = input.format
    .toLowerCase()
    .replace(/^instagram_/, "")
    .replace(/^facebook_/, "");
  return [
    input.templateId,
    `v${input.templateVersion}`,
    format,
    input.semanticRole.toLowerCase(),
    input.templateElementKey,
    input.occurrenceIndex ?? 0,
  ].join(":");
}

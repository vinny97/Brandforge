export const TEMPLATE_PERFORMANCE_EVENT_TYPES = [
  "RENDERED",
  "APPROVED",
  "EDITED",
  "FAILED",
] as const;
export type TemplatePerformanceEventType = (typeof TEMPLATE_PERFORMANCE_EVENT_TYPES)[number];

export type TemplatePerformanceEvent = {
  templateId: string;
  templateVersion: number;
  eventType: TemplatePerformanceEventType;
};

export type TemplatePerformanceRollup = {
  templateId: string;
  templateVersion: number;
  renders: number;
  approvals: number;
  edits: number;
  failures: number;
  acceptanceRate: number | null;
  editRate: number | null;
  failureRate: number | null;
};

export function rollupTemplatePerformance(
  events: readonly TemplatePerformanceEvent[],
): TemplatePerformanceRollup[] {
  const rollups = new Map<string, TemplatePerformanceRollup>();
  for (const event of events) {
    const key = `${event.templateId}:${event.templateVersion}`;
    const current = rollups.get(key) ?? {
      templateId: event.templateId,
      templateVersion: event.templateVersion,
      renders: 0,
      approvals: 0,
      edits: 0,
      failures: 0,
      acceptanceRate: null,
      editRate: null,
      failureRate: null,
    };
    if (event.eventType === "RENDERED") current.renders += 1;
    if (event.eventType === "APPROVED") current.approvals += 1;
    if (event.eventType === "EDITED") current.edits += 1;
    if (event.eventType === "FAILED") current.failures += 1;
    rollups.set(key, current);
  }
  return [...rollups.values()]
    .map((rollup) => ({
      ...rollup,
      acceptanceRate: rollup.renders ? rollup.approvals / rollup.renders : null,
      editRate: rollup.approvals ? rollup.edits / rollup.approvals : null,
      failureRate: rollup.renders ? rollup.failures / rollup.renders : null,
    }))
    .sort((left, right) => left.templateId.localeCompare(right.templateId) || left.templateVersion - right.templateVersion);
}

export function recommendedTemplateStatus(rollup: TemplatePerformanceRollup): "QUALIFIED" | "DISABLED" | "INSUFFICIENT_DATA" {
  if (rollup.renders < 10) return "INSUFFICIENT_DATA";
  if ((rollup.failureRate ?? 0) > 0.2 || (rollup.acceptanceRate ?? 0) < 0.4)
    return "DISABLED";
  return "QUALIFIED";
}

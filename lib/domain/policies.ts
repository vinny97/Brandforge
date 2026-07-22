import type { WorkspaceRole } from "./types";
import { GenerationLimitError } from "./errors";

export function roleIsAllowed(role: WorkspaceRole, allowed?: WorkspaceRole[]) {
  return !allowed || allowed.includes(role);
}

export function assertWithinGenerationLimit(
  currentCount: number,
  limit: number,
) {
  if (currentCount >= limit) throw new GenerationLimitError();
}

const projectTransitions = {
  DRAFT: ["QUEUED", "ARCHIVED"],
  QUEUED: ["PLANNING", "FAILED", "ARCHIVED"],
  PLANNING: ["GENERATING_IMAGE", "FAILED"],
  GENERATING_IMAGE: ["RENDERING", "FAILED"],
  RENDERING: ["READY", "FAILED"],
  READY: ["PLANNING", "GENERATING_IMAGE", "RENDERING", "ARCHIVED"],
  FAILED: ["QUEUED", "PLANNING", "ARCHIVED"],
  ARCHIVED: ["READY"],
} as const;

export type ProjectStatus = keyof typeof projectTransitions;

export function canTransitionProject(from: ProjectStatus, to: ProjectStatus) {
  return (projectTransitions[from] as readonly ProjectStatus[]).includes(to);
}

export function calculateNextVersionNumber(
  versions: Array<{ version_number: number }>,
) {
  return Math.max(0, ...versions.map((version) => version.version_number)) + 1;
}

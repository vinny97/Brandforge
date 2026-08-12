import { createHash } from "node:crypto";

import {
  SharpStaticCreativeRenderer,
  templateFamilies,
  type TemplateFamily,
} from "@/lib/brandforge/static-renderer";

import {
  type CreativeTemplateDefinition,
  type TemplateValidationIssue,
  validateTemplateDefinition,
} from "./contract";
import { InternalTemplateRegistry } from "./registry";

const INTERNAL_DEFINITION_PATH =
  "lib/templates/internal-template-definitions.ts";
const PILOT_DEFINITION_PATH = "lib/templates/pilot-template-definitions.ts";
const TRUSTED_DEFINITION_PATHS = new Set([
  INTERNAL_DEFINITION_PATH,
  PILOT_DEFINITION_PATH,
  "lib/templates/final-approved/organic-social/template-definitions.ts",
  "lib/templates/final-approved/organic-social/onboarding-template-definitions.ts",
]);

export type TemplateQualificationCode =
  | TemplateValidationIssue["code"]
  | "UNTRUSTED_DEFINITION_PATH"
  | "UNKNOWN_RENDERER_TEMPLATE"
  | "DISABLED_TEMPLATE"
  | "DUPLICATE_TEMPLATE"
  | "RENDER_FAILED"
  | "RENDER_OVERFLOW"
  | "SERVER_FONT_FALLBACK";

export type TemplateQualificationIssue = {
  code: TemplateQualificationCode;
  severity: "error" | "warning";
  message: string;
};

export type TemplateQualificationResult = {
  templateId: string;
  version: number;
  fingerprint: string;
  status: "QA" | "DISABLED";
  rendererKey?: TemplateFamily | "before_after_proof_grid";
  issues: TemplateQualificationIssue[];
};

export type TemplateQualificationReport = {
  generatedAt: string;
  results: TemplateQualificationResult[];
  qualifiedTemplateIds: string[];
  disabledTemplateIds: string[];
};

function structuralFingerprint(definition: CreativeTemplateDefinition) {
  const structure: Partial<CreativeTemplateDefinition> = { ...definition };
  delete structure.id;
  delete structure.name;
  delete structure.version;
  delete structure.status;
  delete structure.tags;
  return createHash("sha256").update(JSON.stringify(structure)).digest("hex");
}

function validationIssues(
  issues: TemplateValidationIssue[],
): TemplateQualificationIssue[] {
  return issues.map((issue) => ({ ...issue, severity: "error" as const }));
}

export function qualifyTemplateDefinition(
  raw: unknown,
): TemplateQualificationResult {
  const validation = validateTemplateDefinition(raw);
  if (!validation.success) {
    const maybeDefinition = raw as Partial<CreativeTemplateDefinition>;
    return {
      templateId: maybeDefinition.id ?? "unknown",
      version: maybeDefinition.version ?? 0,
      fingerprint: "invalid",
      status: "DISABLED",
      issues: validationIssues(validation.issues),
    };
  }

  const definition = validation.definition;
  const issues: TemplateQualificationIssue[] = [];
  const rendererKey =
    definition.layout.rendererKey === "before_after_proof_grid"
      ? "before_after_proof_grid"
      : templateFamilies.includes(
            definition.layout.rendererKey as TemplateFamily,
          )
        ? (definition.layout.rendererKey as TemplateFamily)
        : undefined;
  if (definition.status === "DISABLED") {
    issues.push({
      code: "DISABLED_TEMPLATE",
      severity: "error",
      message: "A disabled template cannot be qualified.",
    });
  }
  if (!TRUSTED_DEFINITION_PATHS.has(definition.layout.definitionPath)) {
    issues.push({
      code: "UNTRUSTED_DEFINITION_PATH",
      severity: "error",
      message:
        "Only reviewed internal or pilot template definition files may be qualified in this release.",
    });
  }
  if (!rendererKey) {
    issues.push({
      code: "UNKNOWN_RENDERER_TEMPLATE",
      severity: "error",
      message:
        "No trusted Sharp/SVG renderer implementation is registered for this template.",
    });
  }
  issues.push({
    code: "SERVER_FONT_FALLBACK",
    severity: "warning",
    message:
      "Preview uses the current server font fallback; production font provisioning still needs deployment verification.",
  });

  return {
    templateId: definition.id,
    version: definition.version,
    fingerprint: structuralFingerprint(definition),
    status: issues.some((issue) => issue.severity === "error")
      ? "DISABLED"
      : "QA",
    ...(rendererKey ? { rendererKey } : {}),
    issues,
  };
}

export function qualifyTemplateDefinitions(
  definitions: readonly unknown[],
  generatedAt = new Date().toISOString(),
): TemplateQualificationReport {
  const results = definitions.map(qualifyTemplateDefinition);
  const fingerprintGroups = new Map<string, TemplateQualificationResult[]>();
  for (const result of results) {
    if (result.status !== "QA") continue;
    const group = fingerprintGroups.get(result.fingerprint) ?? [];
    group.push(result);
    fingerprintGroups.set(result.fingerprint, group);
  }
  for (const group of fingerprintGroups.values()) {
    if (group.length < 2) continue;
    for (const duplicate of [...group]
      .sort((a, b) => a.templateId.localeCompare(b.templateId))
      .slice(1)) {
      duplicate.status = "DISABLED";
      duplicate.issues.push({
        code: "DUPLICATE_TEMPLATE",
        severity: "error",
        message:
          "This template has the same qualified structure as another template and is withheld from the registry.",
      });
    }
  }
  return {
    generatedAt,
    results,
    qualifiedTemplateIds: results
      .filter((result) => result.status === "QA")
      .map((result) => result.templateId),
    disabledTemplateIds: results
      .filter((result) => result.status === "DISABLED")
      .map((result) => result.templateId),
  };
}

export function qualifiedDefinitions(
  definitions: readonly CreativeTemplateDefinition[],
  report: TemplateQualificationReport,
) {
  const qualified = new Set(report.qualifiedTemplateIds);
  return definitions.filter(
    (definition) =>
      qualified.has(definition.id) &&
      (definition.status === "APPROVED" ||
        definition.status === "ONBOARDING_APPROVED"),
  );
}

/**
 * Qualification validates structural readiness but never promotes a draft.
 * Availability requires an explicit APPROVED or ONBOARDING_APPROVED status.
 */
export function createQualifiedTemplateRegistry(
  definitions: readonly CreativeTemplateDefinition[],
  report: TemplateQualificationReport,
) {
  return new InternalTemplateRegistry(
    qualifiedDefinitions(definitions, report),
  );
}

export async function renderQualificationPreview(
  definition: CreativeTemplateDefinition,
): Promise<Uint8Array> {
  const result = qualifyTemplateDefinition(definition);
  if (result.status !== "QA" || !result.rendererKey)
    throw new Error(
      `Template ${definition.id} is not eligible for preview rendering.`,
    );
  if (result.rendererKey === "before_after_proof_grid")
    throw new Error(
      "Before / After Proof Grid qualification requires its three-image fixture gallery.",
    );

  const renderer = new SharpStaticCreativeRenderer();
  const rendered = await renderer.render({
    format: "instagram_portrait",
    template: result.rendererKey,
    colourMode: "dark",
    headline: "A clear message, designed to be read",
    body: "Internal qualification preview for BrandForge templates.",
    callToAction: "Learn more",
    brand: {
      name: "BrandForge",
      primaryColour: "#1A1731",
      accentColour: "#B9FF66",
      backgroundColour: "#1A1731",
      foregroundColour: "#FFFFFF",
    },
    output: "png",
  });
  if (rendered.textMetrics.overflow)
    throw new Error(
      `Template ${definition.id} overflowed its qualification preview.`,
    );
  return rendered.bytes;
}

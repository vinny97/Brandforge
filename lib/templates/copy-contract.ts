import { z } from "zod";

import type { CreativeTemplateDefinition } from "./contract";

export const templateCopySchema = z
  .object({
    headline: z.string().trim().min(1).max(160),
    supportingText: z.string().trim().max(360).optional(),
    cta: z.string().trim().max(64).optional(),
    factReferences: z
      .array(
        z.object({
          factId: z.string().trim().min(1).max(128),
          sourceId: z.string().trim().min(1).max(128),
        }),
      )
      .max(12)
      .default([]),
  })
  .strict();
export type TemplateCopy = z.infer<typeof templateCopySchema>;
export type TemplateCopyInput = z.input<typeof templateCopySchema>;

export type CopyFitIssueCode =
  | "COPY_INVALID_SCHEMA"
  | "REQUIRED_FIELD_MISSING"
  | "HEADLINE_TOO_LONG"
  | "HEADLINE_TOO_MANY_LINES"
  | "SUPPORTING_TEXT_TOO_LONG"
  | "SUPPORTING_TEXT_TOO_MANY_LINES"
  | "CTA_TOO_LONG"
  | "CTA_TOO_MANY_LINES"
  | "UNKNOWN_FACT_REFERENCE";

export type CopyFitIssue = {
  code: CopyFitIssueCode;
  field?: "headline" | "supportingText" | "cta";
  message: string;
};

export type WrappedText = { lines: string[]; overflow: boolean };

export type TemplateCopyConstraints = {
  headline: { maxCharacters: number; maxLines: number };
  supportingText: { maxCharacters: number; maxLines: number };
  cta: { maxCharacters: number; maxLines: number };
  requiredFields: Array<"headline" | "supportingText" | "cta">;
};

/** The public contract used once a strategy has selected a layout. */
export type LayoutCopyConstraints = {
  headline?: { maxCharacters: number; maxLines: number };
  body?: { maxCharacters: number; maxLines: number };
  cta?: { maxCharacters: number; maxLines: number };
  slides?: Array<{
    role: string;
    headlineMaxCharacters?: number;
    bodyMaxCharacters?: number;
    maxBulletCount?: number;
  }>;
};

export function layoutCopyConstraintsForTemplate(
  template: CreativeTemplateDefinition,
): LayoutCopyConstraints {
  const constraints = copyConstraintsForTemplate(template);
  return {
    headline: constraints.headline,
    body: constraints.supportingText,
    cta: constraints.cta,
  };
}

export function copyConstraintsForTemplate(
  template: CreativeTemplateDefinition,
): TemplateCopyConstraints {
  return {
    headline: {
      maxCharacters: template.textConstraints.headlineMaxCharacters,
      maxLines: template.textConstraints.headlineMaxLines,
    },
    supportingText: {
      maxCharacters: template.textConstraints.supportingTextMaxCharacters,
      maxLines: template.textConstraints.supportingTextMaxLines,
    },
    cta: {
      maxCharacters: template.textConstraints.ctaMaxCharacters,
      maxLines: 1,
    },
    requiredFields: template.requirements.requiredFields,
  };
}

/** Word-aware wrapping used by both the copy validator and renderer metadata. */
export function wrapCopyText(
  value: string,
  maximumCharacters: number,
  maximumLines: number,
): WrappedText {
  if (!value.trim()) return { lines: [], overflow: false };
  if (!maximumCharacters || !maximumLines) return { lines: [], overflow: true };
  const tokens = value
    .trim()
    .split(/\s+/)
    .flatMap(
      (word) =>
        word.match(new RegExp(`.{1,${maximumCharacters}}`, "g")) ?? [word],
    );
  const lines: string[] = [];
  let line = "";
  for (const token of tokens) {
    const next = line ? `${line} ${token}` : token;
    if (next.length <= maximumCharacters) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    line = token;
    if (lines.length >= maximumLines)
      return { lines: lines.slice(0, maximumLines), overflow: true };
  }
  if (line) lines.push(line);
  return {
    lines: lines.slice(0, maximumLines),
    overflow: lines.length > maximumLines,
  };
}

function validateField(
  value: string | undefined,
  field: "headline" | "supportingText" | "cta",
  limits: { maxCharacters: number; maxLines: number },
  required: boolean,
): CopyFitIssue[] {
  const issues: CopyFitIssue[] = [];
  if (!value?.trim()) {
    if (required)
      issues.push({
        code: "REQUIRED_FIELD_MISSING",
        field,
        message: `${field} is required by this template.`,
      });
    return issues;
  }
  if (value.length > limits.maxCharacters)
    issues.push({
      code:
        field === "headline"
          ? "HEADLINE_TOO_LONG"
          : field === "supportingText"
            ? "SUPPORTING_TEXT_TOO_LONG"
            : "CTA_TOO_LONG",
      field,
      message: `${field} exceeds the template character limit.`,
    });
  if (wrapCopyText(value, limits.maxCharacters, limits.maxLines).overflow)
    issues.push({
      code:
        field === "headline"
          ? "HEADLINE_TOO_MANY_LINES"
          : field === "supportingText"
            ? "SUPPORTING_TEXT_TOO_MANY_LINES"
            : "CTA_TOO_MANY_LINES",
      field,
      message: `${field} cannot fit safely within the allowed line count.`,
    });
  return issues;
}

export function validateCopyForTemplate(input: {
  copy: unknown;
  template: CreativeTemplateDefinition;
  availableFactIds?: Iterable<string>;
}):
  | {
      success: true;
      copy: TemplateCopy;
      wrapped: Record<"headline" | "supportingText" | "cta", WrappedText>;
    }
  | { success: false; issues: CopyFitIssue[] } {
  const parsed = templateCopySchema.safeParse(input.copy);
  if (!parsed.success)
    return {
      success: false,
      issues: parsed.error.issues.map((issue) => ({
        code: "COPY_INVALID_SCHEMA" as const,
        message: `${issue.path.join(".")}: ${issue.message}`,
      })),
    };
  const copy = parsed.data;
  const constraints = copyConstraintsForTemplate(input.template);
  const issues = [
    ...validateField(
      copy.headline,
      "headline",
      constraints.headline,
      constraints.requiredFields.includes("headline"),
    ),
    ...validateField(
      copy.supportingText,
      "supportingText",
      constraints.supportingText,
      constraints.requiredFields.includes("supportingText"),
    ),
    ...validateField(
      copy.cta,
      "cta",
      constraints.cta,
      constraints.requiredFields.includes("cta"),
    ),
  ];
  if (input.availableFactIds) {
    const facts = new Set(input.availableFactIds);
    for (const reference of copy.factReferences)
      if (!facts.has(reference.factId))
        issues.push({
          code: "UNKNOWN_FACT_REFERENCE",
          message: `Fact reference ${reference.factId} is not available to this brand.`,
        });
  }
  if (issues.length) return { success: false, issues };
  return {
    success: true,
    copy,
    wrapped: {
      headline: wrapCopyText(
        copy.headline,
        constraints.headline.maxCharacters,
        constraints.headline.maxLines,
      ),
      supportingText: wrapCopyText(
        copy.supportingText ?? "",
        constraints.supportingText.maxCharacters,
        constraints.supportingText.maxLines,
      ),
      cta: wrapCopyText(
        copy.cta ?? "",
        constraints.cta.maxCharacters,
        constraints.cta.maxLines,
      ),
    },
  };
}

export function copyRewriteInstructions(
  template: CreativeTemplateDefinition,
  issues: CopyFitIssue[],
) {
  const constraints = copyConstraintsForTemplate(template);
  return {
    constraints,
    issues,
    instruction:
      "Rewrite only the flagged fields. Preserve the intended meaning and use only supplied fact references. Return the bounded template copy schema exactly.",
  };
}

export async function fitCopyToTemplate(input: {
  copy: unknown;
  template: CreativeTemplateDefinition;
  availableFactIds?: Iterable<string>;
  rewrite?: (
    request: ReturnType<typeof copyRewriteInstructions>,
  ) => Promise<unknown>;
}) {
  const firstPass = validateCopyForTemplate(input);
  if (firstPass.success || !input.rewrite)
    return { ...firstPass, rewritten: false as const };
  const rewritten = await input.rewrite(
    copyRewriteInstructions(input.template, firstPass.issues),
  );
  return {
    ...validateCopyForTemplate({ ...input, copy: rewritten }),
    rewritten: true as const,
  };
}

/**
 * The strategy pipeline calls this after it has selected a compatible layout.
 * The implementation intentionally reuses the proven field-level rewrite path.
 */
export async function generateLayoutBoundedCopy(input: {
  draft: TemplateCopyInput;
  layout: CreativeTemplateDefinition;
  availableFactIds?: Iterable<string>;
  rewrite?: (
    request: ReturnType<typeof copyRewriteInstructions>,
  ) => Promise<unknown>;
}) {
  return fitCopyToTemplate({
    copy: input.draft,
    template: input.layout,
    availableFactIds: input.availableFactIds,
    rewrite: input.rewrite,
  });
}

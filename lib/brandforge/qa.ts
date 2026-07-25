import sharp, { type Metadata } from "sharp";
import type { CreativeBrief } from "./domain";

export type DeterministicQaInput = {
  bytes: Uint8Array;
  expected: { width: number; height: number; mimeType: string };
  brief: CreativeBrief;
  renderedText: { headline?: string; body?: string; callToAction?: string };
  prohibitedPhrases: string[];
  approvedClaims: string[];
  textOverflow?: boolean;
  slideCount?: number;
  slideIds?: string[];
  video?: {
    durationSeconds: number;
    minimumSeconds: number;
    maximumSeconds: number;
  };
};

export type QaIssue = {
  code: string;
  message: string;
  severity: "warning" | "error";
};

export function validateClaims(
  copy: string,
  brief: CreativeBrief,
  approvedClaims: string[],
) {
  const issues: QaIssue[] = [];
  const riskyPatterns = [
    /\b\d+%\b/g,
    /(?:£|\$|€)\s?\d+(?:[.,]\d+)?/g,
    /\b(?:guaranteed|award-winning|number one|#1|clinically proven|limited time|ends? (?:today|tomorrow|\w+day))\b/gi,
  ];
  const approved = [...approvedClaims, ...brief.approvedClaimsUsed]
    .join(" ")
    .toLowerCase();
  for (const pattern of riskyPatterns) {
    for (const match of copy.match(pattern) ?? []) {
      if (!approved.includes(match.toLowerCase()))
        issues.push({
          code: "untraceable_claim",
          message: `“${match}” is not traceable to an approved claim.`,
          severity: "error",
        });
    }
  }
  return issues;
}

export async function runDeterministicQa(input: DeterministicQaInput) {
  const issues: QaIssue[] = [];
  let metadata: Metadata;
  try {
    metadata = await sharp(input.bytes).metadata();
  } catch {
    return {
      passed: false,
      score: 0,
      issues: [
        {
          code: "decode_failed",
          message: "The rendered image could not be decoded.",
          severity: "error" as const,
        },
      ],
    };
  }
  if (
    metadata.width !== input.expected.width ||
    metadata.height !== input.expected.height
  )
    issues.push({
      code: "invalid_dimensions",
      message: `Expected ${input.expected.width}×${input.expected.height}, received ${metadata.width}×${metadata.height}.`,
      severity: "error",
    });
  if (input.bytes.byteLength < 1024)
    issues.push({
      code: "file_too_small",
      message: "The rendered file is unexpectedly small.",
      severity: "error",
    });
  if (input.textOverflow)
    issues.push({
      code: "text_overflow",
      message: "At least one text box could not fit safely.",
      severity: "error",
    });
  if (
    input.brief.callToAction &&
    !input.renderedText.callToAction?.includes(input.brief.callToAction)
  )
    issues.push({
      code: "missing_cta",
      message: "The approved call to action is missing.",
      severity: "error",
    });
  const allCopy = Object.values(input.renderedText).filter(Boolean).join(" ");
  for (const phrase of input.prohibitedPhrases)
    if (phrase && allCopy.toLowerCase().includes(phrase.toLowerCase()))
      issues.push({
        code: "prohibited_phrase",
        message: `Prohibited phrase detected: “${phrase}”.`,
        severity: "error",
      });
  issues.push(...validateClaims(allCopy, input.brief, input.approvedClaims));
  if (
    input.slideCount !== undefined &&
    (input.slideCount < 3 || input.slideCount > 10)
  )
    issues.push({
      code: "invalid_slide_count",
      message: "Carousels must contain 3–10 slides.",
      severity: "error",
    });
  if (input.slideIds && new Set(input.slideIds).size !== input.slideIds.length)
    issues.push({
      code: "duplicate_slides",
      message: "Duplicate slide IDs were detected.",
      severity: "error",
    });
  if (
    input.video &&
    (input.video.durationSeconds < input.video.minimumSeconds ||
      input.video.durationSeconds > input.video.maximumSeconds)
  )
    issues.push({
      code: "invalid_duration",
      message: "The Reel duration is outside its template limits.",
      severity: "error",
    });
  const score = Math.max(
    0,
    100 -
      issues.reduce(
        (total, issue) => total + (issue.severity === "error" ? 18 : 7),
        0,
      ),
  );
  return {
    passed: issues.every((issue) => issue.severity !== "error"),
    score,
    issues,
  };
}

export function shouldRepair(score: number, attempts: number, minimum = 80) {
  return score < minimum && attempts < 2;
}

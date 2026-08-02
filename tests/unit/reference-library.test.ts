import { describe, expect, it } from "vitest";

import {
  importRecordForAuditedReference,
  tagsForAuditedReference,
  type AuditedReferenceRecord,
} from "@/lib/templates/reference-library";

const beforeAfter: AuditedReferenceRecord = {
  path: "ad-templates-organized/before-after/example.jpg",
  filename: "example.jpg",
  width: 720,
  height: 720,
  format: "jpeg",
  dominantColours: ["#e2c6a8"],
  likelyCategory: "BEFORE_AFTER",
  likelyIndustry: "Beauty and wellness",
  imageSlots: 2,
  textHierarchy: "headline → proof points → CTA",
  supportsNoImage: false,
  complexity: "HIGH",
  duplicateGroup: null,
  designFamily: "Before-and-after proof",
  rebuildDifficulty: "HIGH",
  recommendation: "NEEDS_REVIEW",
  sourceCategory: "before-after",
};

describe("template reference library mapping", () => {
  it("maps a reference into a safe, reviewable catalogue record", () => {
    expect(importRecordForAuditedReference(beforeAfter)).toMatchObject({
      source_type: "LOCAL_REFERENCE_LIBRARY",
      business_model_hint: "health_wellness",
      reference_family: "before_and_after_proof",
      uses_before_after: true,
      uses_testimonial: true,
      image_count: 2,
      copyright_risk: 100,
      risk_score: 72,
      rebuild_priority: 68,
      status: "CLASSIFIED",
    });
  });

  it("creates deterministic tags and marks duplicates for clustering", () => {
    expect(
      tagsForAuditedReference({ ...beforeAfter, duplicateGroup: "exact-123" }),
    ).toEqual(
      expect.arrayContaining([
        "before_after",
        "before_and_after_proof",
        "exact_duplicate",
        "health_wellness",
      ]),
    );
  });
});

import { describe, expect, it } from "vitest";

import { recommendedTemplateStatus, rollupTemplatePerformance } from "@/lib/templates/performance";

describe("template performance", () => {
  it("calculates usage, acceptance, edit and failure rates per template version", () => {
    const result = rollupTemplatePerformance([
      ...Array.from({ length: 10 }, () => ({ templateId: "editorial-split", templateVersion: 1, eventType: "RENDERED" as const })),
      ...Array.from({ length: 7 }, () => ({ templateId: "editorial-split", templateVersion: 1, eventType: "APPROVED" as const })),
      { templateId: "editorial-split", templateVersion: 1, eventType: "EDITED" as const },
      { templateId: "editorial-split", templateVersion: 1, eventType: "FAILED" as const },
    ])[0]!;
    expect(result).toMatchObject({ renders: 10, approvals: 7, edits: 1, failures: 1, acceptanceRate: 0.7, editRate: 1 / 7, failureRate: 0.1 });
    expect(recommendedTemplateStatus(result)).toBe("QUALIFIED");
  });

  it("does not disable templates with too little evidence and disables reliably poor versions", () => {
    const result = rollupTemplatePerformance([
      { templateId: "small", templateVersion: 1, eventType: "RENDERED" },
      ...Array.from({ length: 10 }, () => ({ templateId: "poor", templateVersion: 1, eventType: "RENDERED" as const })),
      { templateId: "poor", templateVersion: 1, eventType: "APPROVED" },
      { templateId: "poor", templateVersion: 1, eventType: "FAILED" },
      { templateId: "poor", templateVersion: 1, eventType: "FAILED" },
      { templateId: "poor", templateVersion: 1, eventType: "FAILED" },
    ]);
    const small = result.find((item) => item.templateId === "small")!;
    const poor = result.find((item) => item.templateId === "poor")!;
    expect(recommendedTemplateStatus(small!)).toBe("INSUFFICIENT_DATA");
    expect(recommendedTemplateStatus(poor!)).toBe("DISABLED");
  });
});

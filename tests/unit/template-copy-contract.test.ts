import { describe, expect, it } from "vitest";

import { internalTemplateDefinitions } from "@/lib/templates/internal-template-definitions";
import type { CreativeTemplateDefinition } from "@/lib/templates/contract";
import {
  fitCopyToTemplate,
  generateLayoutBoundedCopy,
  layoutCopyConstraintsForTemplate,
  validateCopyForTemplate,
  wrapCopyText,
} from "@/lib/templates/copy-contract";

const template: CreativeTemplateDefinition = {
  ...internalTemplateDefinitions[0]!,
  status: "QUALIFIED" as const,
  requirements: {
    ...internalTemplateDefinitions[0]!.requirements,
    requiredFields: ["headline", "cta"],
  },
  textConstraints: {
    ...internalTemplateDefinitions[0]!.textConstraints,
    headlineMaxCharacters: 20,
    headlineMaxLines: 2,
    ctaMaxCharacters: 10,
  },
};

describe("fit-aware copy contract", () => {
  it("validates bounded copy, wraps deterministic lines, and preserves fact references", () => {
    const result = validateCopyForTemplate({
      template,
      availableFactIds: ["fact-1"],
      copy: {
        headline: "Crafted daily",
        cta: "Shop now",
        factReferences: [{ factId: "fact-1", sourceId: "source-1" }],
      },
    });

    expect(result.success).toBe(true);
    if (result.success)
      expect(result.wrapped.headline.lines).toEqual(["Crafted daily"]);
  });

  it("rejects overflow, missing required fields, and untraceable fact references", () => {
    const result = validateCopyForTemplate({
      template,
      availableFactIds: ["fact-1"],
      copy: {
        headline:
          "This deliberately overlong sentence cannot possibly fit in the selected template safely",
        factReferences: [{ factId: "unknown", sourceId: "source-1" }],
      },
    });

    expect(result.success).toBe(false);
    if (!result.success)
      expect(result.issues.map((issue) => issue.code)).toEqual(
        expect.arrayContaining([
          "HEADLINE_TOO_LONG",
          "HEADLINE_TOO_MANY_LINES",
          "REQUIRED_FIELD_MISSING",
          "UNKNOWN_FACT_REFERENCE",
        ]),
      );
  });

  it("uses a provider-owned rewrite callback once when a draft does not fit", async () => {
    const result = await fitCopyToTemplate({
      template,
      copy: {
        headline: "This draft is too long for the strict template limits",
        cta: "A much longer button",
      },
      rewrite: async () => ({ headline: "Made daily", cta: "Shop" }),
    });

    expect(result.success).toBe(true);
    expect(result.rewritten).toBe(true);
  });

  it("breaks long unspaced tokens without losing overflow detection", () => {
    expect(wrapCopyText("abcdefghijkl", 4, 2)).toEqual({
      lines: ["abcd", "efgh"],
      overflow: true,
    });
  });

  it("exposes layout constraints and rewrites only overflowing layout copy", async () => {
    expect(layoutCopyConstraintsForTemplate(template).headline).toEqual({
      maxCharacters: 20,
      maxLines: 2,
    });
    const result = await generateLayoutBoundedCopy({
      layout: template,
      draft: {
        headline: "This draft is too long for the selected layout",
        cta: "Shop",
      },
      rewrite: async () => ({ headline: "Made daily", cta: "Shop" }),
    });
    expect(result.success).toBe(true);
    expect(result.rewritten).toBe(true);
  });
});

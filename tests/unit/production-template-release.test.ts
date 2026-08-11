import { describe, expect, it } from "vitest";

import { evaluateCreativeEditorEligibility } from "@/lib/creative-editor/eligibility";
import { createTemplateGeneratedDocument } from "@/lib/creative-editor/generated-document";
import { productionTemplateDefinitions } from "@/lib/templates/production-template-definitions";
import {
  qualifiedDefinitions,
  qualifyTemplateDefinitions,
} from "@/lib/templates/qualification";
import { selectTemplate } from "@/lib/templates/selection";

const brand = {
  name: "Morrow Rituals",
  primaryColour: "#9A422C",
  accentColour: "#D8A56D",
  backgroundColour: "#241A17",
  foregroundColour: "#FFF8F0",
  headingFontToken: "system-arial",
  bodyFontToken: "system-arial",
};

describe("production template release", () => {
  it("ships governed metadata for every qualified definition", () => {
    const templates = qualifiedDefinitions(
      productionTemplateDefinitions,
      qualifyTemplateDefinitions(productionTemplateDefinitions),
    );

    expect(templates).toHaveLength(18);
    for (const template of templates) {
      expect(template.version).toBe(2);
      expect(template.metadata.family).toMatch(/^[A-Z][A-Z0-9_]*$/);
      expect(template.metadata.purposes.length).toBeGreaterThan(0);
      expect(template.metadata.goals.length).toBeGreaterThan(0);
      expect(template.metadata.businessTypes.length).toBeGreaterThan(0);
    }
  });

  it("makes each rebuilt family available only after qualification", () => {
    const templates = qualifiedDefinitions(
      productionTemplateDefinitions,
      qualifyTemplateDefinitions(productionTemplateDefinitions),
    );
    expect(templates.map((template) => template.id)).toEqual(
      expect.arrayContaining([
        "pedestal-product-pilot",
        "benefit-checklist-pilot",
        "menu-product-feature-pilot",
        "seasonal-callout-pilot",
        "offer-callout-pilot",
      ]),
    );
    expect(
      selectTemplate(templates, {
        category: "OFFER",
        assetCount: 0,
        tone: "BOLD",
        format: "INSTAGRAM_SQUARE",
        platform: "INSTAGRAM",
        requestedTemplateId: "offer-callout-pilot",
      }).template?.id,
    ).toBe("offer-callout-pilot");
  });

  it("creates a structured editor document for a no-image production template", async () => {
    const generated = await createTemplateGeneratedDocument({
      documentId: "10000000-0000-4000-8000-000000000001",
      workspaceId: "10000000-0000-4000-8000-000000000002",
      brandId: "10000000-0000-4000-8000-000000000003",
      projectId: "10000000-0000-4000-8000-000000000004",
      creativeVersionId: "10000000-0000-4000-8000-000000000005",
      createdBy: "10000000-0000-4000-8000-000000000006",
      createdAt: "2026-08-03T10:00:00.000Z",
      templateId: "offer-callout-pilot",
      format: "INSTAGRAM_SQUARE",
      platform: "INSTAGRAM",
      copy: {
        headline: "A clear offer",
        supportingText: "Simple value; Limited time; A confident next step",
        cta: "Claim offer",
        factReferences: [],
      },
      brand,
    });
    expect(
      evaluateCreativeEditorEligibility({
        document: generated.document,
        referencedAssetIds: [],
        directManipulation: true,
      }),
    ).toMatchObject({ eligible: true, mode: "STRUCTURED" });
  });
});

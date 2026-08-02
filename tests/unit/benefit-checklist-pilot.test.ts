import { describe, expect, it } from "vitest";

import { resolveBenefitChecklistTemplateLayout } from "@/lib/creative-editor/benefit-checklist-resolver";
import { pilotTemplateDefinitions } from "@/lib/templates/pilot-template-definitions";
import { qualifyTemplateDefinition } from "@/lib/templates/qualification";
import { SharpSvgTemplateRendererV2 } from "@/lib/templates/sharp-svg-renderer-v2";

const pilot = pilotTemplateDefinitions.find(
  (template) => template.id === "benefit-checklist-pilot",
)!;
const brand = {
  name: "Morrow Rituals",
  primaryColour: "#9A422C",
  accentColour: "#D8A56D",
  backgroundColour: "#241A17",
  foregroundColour: "#FFF8F0",
  headingFont: "Arial",
  bodyFont: "Arial",
};

describe("benefit checklist pilot", () => {
  it("is a qualified no-image draft with independently editable proof points", async () => {
    expect(qualifyTemplateDefinition(pilot).status).toBe("QUALIFIED");
    const layout = await resolveBenefitChecklistTemplateLayout({
      templateVersion: 1,
      format: "INSTAGRAM_PORTRAIT",
      platform: "INSTAGRAM",
      copy: {
        headline: "Three reasons to make your daily ritual simpler",
        supportingText:
          "Fast to use; Easy to understand; Made for everyday consistency",
        cta: "Explore the guide",
        factReferences: [],
      },
      brand,
    });
    const movableText = layout.layers.filter(
      (layer) => layer.type === "TEXT" && layer.constraints.movable,
    );
    expect(
      movableText.map((layer) => layer.binding.templateElementKey),
    ).toEqual(
      expect.arrayContaining([
        "headline",
        "proofPoint0",
        "proofPoint1",
        "proofPoint2",
        "cta",
      ]),
    );
  });

  it("renders without a source image and retains fitted text boxes", async () => {
    const result = await new SharpSvgTemplateRendererV2().render({
      template: { ...pilot, status: "QUALIFIED" },
      format: "INSTAGRAM_SQUARE",
      platform: "INSTAGRAM",
      brand,
      copy: {
        headline: "Make your next choice feel simpler",
        supportingText:
          "Clear benefits; Practical proof; A confident next step",
        cta: "Learn more",
        factReferences: [],
      },
    });
    expect(result.width).toBe(1080);
    expect(result.height).toBe(1080);
    expect(
      Object.values(result.metadata.textLines).every((item) => !item.overflow),
    ).toBe(true);
  });
});

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { onboardingTemplateDefinitions } from "@/lib/templates/final-approved/organic-social/onboarding-template-definitions";
import { SharpSvgTemplateRendererV2 } from "@/lib/templates/sharp-svg-renderer-v2";
import { runTemplateRenderQa } from "@/lib/templates/render-qa";

describe("onboarding internal template fixture smoke renders", () => {
  it("renders every approved onboarding template at the canonical portrait size", async () => {
    const fixtureImage = await sharp({
      create: {
        width: 1200,
        height: 900,
        channels: 3,
        background: "#B6D9D0",
      },
    })
      .png()
      .toBuffer();
    const renderer = new SharpSvgTemplateRendererV2();
    for (const template of onboardingTemplateDefinitions) {
      const result = await renderer.render({
        template,
        copy: {
          headline: "A clear idea for your next post",
          supportingText: "Useful guidance that stays easy to read.",
          cta: "Learn more",
          factReferences: [],
        },
        format: "INSTAGRAM_PORTRAIT",
        platform: "INSTAGRAM",
        brand: {
          name: "Fixture Brand",
          primaryColour: "#22313A",
          accentColour: "#E6A15A",
          backgroundColour: "#F5F0E8",
          foregroundColour: "#172027",
        },
        ...(template.requirements.minImages > 0
          ? { approvedImages: [fixtureImage] }
          : {}),
      });
      expect(result.width).toBe(1080);
      expect(result.height).toBe(1350);
      expect(result.bytes.byteLength).toBeGreaterThan(1000);
      expect(result.metadata.textLines.headline.overflow).toBe(false);
      const qa = await runTemplateRenderQa({
        rendered: result,
        template,
        brand: {
          name: "Fixture Brand",
          primaryColour: "#22313A",
          accentColour: "#E6A15A",
          backgroundColour: "#F5F0E8",
          foregroundColour: "#172027",
        },
        workspaceId: "00000000-0000-4000-8000-000000000001",
        brandId: "00000000-0000-4000-8000-000000000002",
      });
      expect(qa.passed).toBe(true);
    }
  });
});

import { describe, expect, it } from "vitest";
import sharp from "sharp";

import {
  LayeredHtmlRendererError,
  renderLayeredHtmlProductionCreative,
} from "@/lib/creatives/html-renderer/production-adapter";
import type { HtmlSocialRasterizer } from "@/lib/creatives/html-renderer/types";

const rasterizer: HtmlSocialRasterizer = {
  rasterize: async ({ outputPath }) => {
    await import("node:fs/promises").then(({ writeFile }) =>
      writeFile(outputPath, Buffer.from("fixture")),
    );
    return {
      heroLoaded: true,
      logoOrBrandRendered: true,
      headlineRendered: true,
      criticalElementsWithinCanvas: true,
      readableTypography: true,
      textElementsWithinCanvas: true,
      contentOverflow: false,
      browserErrors: [],
    };
  },
};

const brand = {
  name: "Willow & Sage Studio",
  primaryColour: "#4C6155",
  accentColour: "#DAB9A6",
  backgroundColour: "#F7F2ED",
  foregroundColour: "#243029",
  visualStyle: "calm premium natural",
  industry: "beauty salon",
};

describe("layered HTML production adapter", () => {
  it("renders a no-image typography fallback without a paid visual", async () => {
    const result = await renderLayeredHtmlProductionCreative({
      headline: "Choosing the right treatment",
      supportingCopy:
        "Treatment recommendations are made after the stylist assesses the hair.",
      contentGoal: "educate",
      creativeFormat: "typography",
      brand,
      rasterizer,
    });
    expect(result.metadata.templateId).toBe("typography-editorial-01");
    expect(result.metadata.imageAnalysis).toBeNull();
    expect(result.metadata.fallbackApplied).toBe(true);
  });

  it("renders process evidence with the dedicated process layout", async () => {
    const result = await renderLayeredHtmlProductionCreative({
      headline: "What happens at your appointment",
      supportingCopy:
        "Talk through your goals. Assess your hair. Choose the right treatment.",
      contentGoal: "educate",
      creativeFormat: "process",
      brand,
      rasterizer,
    });
    expect(result.metadata.templateId).toBe("process-notes-01");
    expect(result.metadata.qa?.contentOverflow).toBe(false);
  });

  it("fits long visual copy to the selected layout without changing source evidence", async () => {
    const result = await renderLayeredHtmlProductionCreative({
      headline:
        "A deliberately long educational headline that would otherwise overflow a production social image and make the renderer fail",
      supportingCopy:
        "This deliberately long supporting sentence remains evidence-backed, but the renderer should keep its visual version within the declared template limit so unattended generation remains reliable.",
      contentGoal: "educate",
      creativeFormat: "typography",
      brand,
      rasterizer,
    });
    expect(result.metadata.visualCopy.shortened).toBe(true);
    expect(result.metadata.visualCopy.headline?.length).toBeLessThanOrEqual(84);
    expect(result.metadata.visualCopy.body?.length).toBeLessThanOrEqual(180);
  });

  it("retries a safe internal layout when the selected layout fails render QA", async () => {
    const sourceImage = await sharp({
      create: {
        width: 600,
        height: 750,
        channels: 3,
        background: "#334455",
      },
    })
      .png()
      .toBuffer();
    let calls = 0;
    const result = await renderLayeredHtmlProductionCreative({
      sourceImage,
      headline: "A supported service detail",
      supportingCopy: "Copy taken from approved business evidence.",
      contentGoal: "engage",
      creativeFormat: "asset_led",
      brand,
      rasterizer: {
        rasterize: async ({ outputPath }) => {
          calls += 1;
          await import("node:fs/promises").then(({ writeFile }) =>
            writeFile(outputPath, sourceImage),
          );
          return {
            heroLoaded: true,
            logoOrBrandRendered: false,
            headlineRendered: true,
            criticalElementsWithinCanvas: true,
            readableTypography: true,
            textElementsWithinCanvas: true,
            contentOverflow: calls === 1,
            browserErrors: [],
          };
        },
      },
    });
    expect(calls).toBe(2);
    expect(result.metadata.templateId).toBe("photo-first-context-01");
    expect(result.metadata.fallbackApplied).toBe(true);
    expect(result.metadata.renderAttempts).toHaveLength(2);
  });

  it("classifies a missing worker browser after exhausting bounded fallbacks", async () => {
    await expect(
      renderLayeredHtmlProductionCreative({
        headline: "A supported service detail",
        contentGoal: "educate",
        creativeFormat: "typography",
        brand,
        rasterizer: {
          rasterize: async () => {
            throw new Error(
              "browserType.launch: executable doesn't exist; run playwright install",
            );
          },
        },
      }),
    ).rejects.toMatchObject({
      code: "HTML_RENDERER_RUNTIME_UNAVAILABLE",
    } satisfies Partial<LayeredHtmlRendererError>);
  });
});

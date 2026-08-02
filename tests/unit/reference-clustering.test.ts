import { describe, expect, it } from "vitest";

import { suggestReferenceClusters } from "@/lib/templates/reference-clustering";

describe("template reference clustering", () => {
  it("creates deterministic, explainable clusters and rebuild candidates", () => {
    const [cluster] = suggestReferenceClusters([
      {
        id: "b",
        source_label: "variant.jpg",
        reference_family: "product_showcase",
        layout_type: "hero_image_text_block",
        business_model_hint: "ecommerce",
        rebuild_priority: 70,
        reusability_score: 80,
        risk_score: 20,
        copyright_risk: 100,
        status: "CLASSIFIED",
      },
      {
        id: "a",
        source_label: "anchor.jpg",
        reference_family: "product_showcase",
        layout_type: "hero_image_text_block",
        business_model_hint: "ecommerce",
        rebuild_priority: 90,
        reusability_score: 86,
        risk_score: 20,
        copyright_risk: 100,
        status: "CLASSIFIED",
      },
    ]);

    expect(cluster).toMatchObject({
      clusterKey: "product_showcase__ecommerce__hero_image_text_block",
      priorityScore: 81,
      candidate: {
        referenceId: "a",
        recommendedAction: "REBUILD_AS_NEW_FAMILY",
      },
    });
    expect(cluster?.members).toEqual([
      expect.objectContaining({ referenceId: "a", role: "ANCHOR" }),
      expect.objectContaining({ referenceId: "b", role: "STRONG_EXAMPLE" }),
    ]);
  });
});

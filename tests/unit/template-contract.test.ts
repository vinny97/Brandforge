import { describe, expect, it } from "vitest";
import { internalTemplateDefinitions } from "@/lib/templates/internal-template-definitions";
import { InternalTemplateRegistry } from "@/lib/templates/registry";
import { validateTemplateDefinition } from "@/lib/templates/contract";

describe("internal template contract", () => {
  it("validates every trusted internal template definition", () => {
    for (const definition of internalTemplateDefinitions)
      expect(validateTemplateDefinition(definition).success).toBe(true);
  });

  it("keeps templates unavailable until qualification", () => {
    const registry = new InternalTemplateRegistry(internalTemplateDefinitions);
    expect(registry.list()).toHaveLength(internalTemplateDefinitions.length);
    expect(registry.listQualified()).toEqual([]);
  });

  it("requires two real images for before-and-after", () => {
    const result = validateTemplateDefinition({
      ...internalTemplateDefinitions[0],
      id: "before-after-invalid",
      category: "BEFORE_AFTER",
      requirements: {
        ...internalTemplateDefinitions[0].requirements,
        minImages: 1,
        maxImages: 1,
      },
    });
    expect(result).toMatchObject({
      success: false,
      issues: [{ code: "BEFORE_AFTER_REQUIRES_TWO_IMAGES" }],
    });
  });

  it("rejects a template that claims no-image support while requiring an image", () => {
    const result = validateTemplateDefinition({
      ...internalTemplateDefinitions[0],
      id: "no-image-conflict",
      requirements: {
        ...internalTemplateDefinitions[0].requirements,
        supportsNoImage: true,
      },
    });
    expect(result).toMatchObject({
      success: false,
      issues: [{ code: "NO_IMAGE_CONFLICT" }],
    });
  });
});

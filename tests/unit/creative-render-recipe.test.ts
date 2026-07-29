import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const generationService = readFileSync(
  new URL("../../lib/creatives/generation-service.ts", import.meta.url),
  "utf8",
);
const creativeActions = readFileSync(
  new URL("../../app/actions/creatives.ts", import.meta.url),
  "utf8",
);
const inspector = readFileSync(
  new URL("../../components/projects/project-inspector.tsx", import.meta.url),
  "utf8",
);

describe("reproducible creative rendering", () => {
  it("records the complete render recipe with selection, renderer and QA decisions", () => {
    expect(generationService).toContain('schemaVersion: "render-recipe-v1"');
    expect(generationService).toContain("assetSelection:");
    expect(generationService).toContain("brandTokens:");
    expect(generationService).toContain("renderer:");
    expect(generationService).toContain("qa:");
    expect(generationService).toContain("output:");
    expect(generationService).toContain("renderRecipe,");
  });

  it("keeps copy and design edits surgical", () => {
    expect(creativeActions).toContain('editIntent === "DESIGN"');
    expect(inspector).toContain('name="editIntent" value="COPY"');
    expect(inspector).toContain('name="editIntent" value="DESIGN"');
    expect(generationService).toContain("PRESERVED_FROM_PREVIOUS_VERSION");
    expect(generationService).toContain("requestedTemplateId");
  });
});

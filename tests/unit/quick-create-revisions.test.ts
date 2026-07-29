import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import { parseQuickCreateRevisionCommand } from "@/lib/quick-create/revision-command";

const assetIds = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
  "33333333-3333-4333-8333-333333333333",
];
const revisionService = readFileSync(
  "lib/quick-create/revision-service.ts",
  "utf8",
);

describe("Quick Create revision commands", () => {
  it("turns copy requests into a bounded structured rewrite", () => {
    expect(
      parseQuickCreateRevisionCommand("Make the headline shorter", assetIds),
    ).toEqual({
      kind: "REWRITE_COPY",
      instructions: "Make the headline shorter",
    });
  });

  it("maps numbered image requests only to available approved candidates", () => {
    expect(
      parseQuickCreateRevisionCommand("Use the second image", assetIds),
    ).toEqual({
      kind: "CHANGE_IMAGE",
      assetId: assetIds[1],
    });
    expect(() =>
      parseQuickCreateRevisionCommand("Use the fifth image", assetIds),
    ).toThrow("not available");
  });

  it("extracts a constrained CTA without treating it as free-form code", () => {
    expect(
      parseQuickCreateRevisionCommand("Change the CTA to Book now", assetIds),
    ).toEqual({ kind: "CHANGE_CTA", callToAction: "Book now" });
    expect(() =>
      parseQuickCreateRevisionCommand(
        `Change the CTA to ${"x".repeat(41)}`,
        assetIds,
      ),
    ).toThrow("between 2 and 40");
  });

  it("selects another design as a structured template change", () => {
    expect(
      parseQuickCreateRevisionCommand("Please use another design", assetIds),
    ).toEqual({ kind: "ANOTHER_DESIGN" });
  });

  it("rejects unsupported format changes and unknown commands", () => {
    expect(() =>
      parseQuickCreateRevisionCommand("Turn this into a carousel", assetIds),
    ).toThrow("cannot turn this image into a carousel");
    expect(() =>
      parseQuickCreateRevisionCommand("Surprise me", assetIds),
    ).toThrow("Try asking");
  });

  it("queues surgical modes that preserve unaffected creative inputs", () => {
    expect(revisionService).toContain('mode: "REGENERATE_COPY"');
    expect(revisionService).toContain('mode: "EDIT"');
    expect(revisionService).toContain("requestedTemplateId: templateId");
    expect(revisionService).toContain(
      "requestedSourceAssetId: revision.assetId",
    );
    expect(revisionService).toContain(
      "requestedSourceAssetId: previous.sourceImageAssetId",
    );
    expect(revisionService).toContain("callToAction: revision.callToAction");
    expect(revisionService).not.toContain('mode: "REGENERATE_ALL"');
  });
});

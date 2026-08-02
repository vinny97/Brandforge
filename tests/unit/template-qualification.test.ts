import { describe, expect, it } from "vitest";

import { internalTemplateDefinitions } from "@/lib/templates/internal-template-definitions";
import {
  createQualifiedTemplateRegistry,
  qualifiedDefinitions,
  qualifyTemplateDefinitions,
  renderQualificationPreview,
} from "@/lib/templates/qualification";

describe("internal template qualification", () => {
  it("qualifies each reviewed internal template and produces a preview", async () => {
    const report = qualifyTemplateDefinitions(
      internalTemplateDefinitions,
      "2026-07-28T00:00:00.000Z",
    );

    expect(report.qualifiedTemplateIds).toHaveLength(
      internalTemplateDefinitions.length,
    );
    expect(report.disabledTemplateIds).toEqual([]);
    expect(
      createQualifiedTemplateRegistry(
        internalTemplateDefinitions,
        report,
      ).listQualified(),
    ).toHaveLength(internalTemplateDefinitions.length);
    await expect(
      renderQualificationPreview(internalTemplateDefinitions[0]!),
    ).resolves.toBeInstanceOf(Uint8Array);
  });

  it("blocks untrusted template definitions", () => {
    const template = {
      ...internalTemplateDefinitions[0]!,
      id: "untrusted-template",
      layout: {
        ...internalTemplateDefinitions[0]!.layout,
        definitionPath: "lib/templates/customer-template.ts",
      },
    };
    const report = qualifyTemplateDefinitions([template]);

    expect(report.qualifiedTemplateIds).toEqual([]);
    expect(report.results[0]!.issues).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "UNTRUSTED_DEFINITION_PATH" }),
      ]),
    );
  });

  it("disables deterministic duplicate structures and exposes only the canonical definition", () => {
    const duplicate = {
      ...internalTemplateDefinitions[0]!,
      id: "z-editorial-split-copy",
      name: "Editorial split copy",
    };
    const report = qualifyTemplateDefinitions([
      duplicate,
      internalTemplateDefinitions[0]!,
    ]);
    const qualified = qualifiedDefinitions(
      [duplicate, internalTemplateDefinitions[0]!],
      report,
    );

    expect(report.qualifiedTemplateIds).toEqual(["editorial-split"]);
    expect(
      report.results.find(
        (result) => result.templateId === "z-editorial-split-copy",
      )!.issues,
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: "DUPLICATE_TEMPLATE" }),
      ]),
    );
    expect(qualified.map((template) => template.id)).toEqual([
      "editorial-split",
    ]);
  });
});

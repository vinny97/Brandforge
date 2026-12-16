import { readFileSync } from "node:fs";
import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";

import { evaluateCreativeEditorEligibility } from "@/lib/creative-editor/eligibility";
import { documentToFabricDescriptor } from "@/lib/creative-editor/fabric/adapter";
import { validateEditableCreativeDocument } from "@/lib/creative-editor/validation";
import {
  READY_TO_USE_STORED_TEMPLATES,
  renderStoredLayeredTemplate,
} from "@/lib/templates/stored-layered-templates";

const IDS = {
  document: "a1000000-0000-4000-8000-000000000001",
  workspace: "a1000000-0000-4000-8000-000000000002",
  brand: "a1000000-0000-4000-8000-000000000003",
  project: "a1000000-0000-4000-8000-000000000004",
  version: "a1000000-0000-4000-8000-000000000005",
  user: "a1000000-0000-4000-8000-000000000006",
  photo: "a1000000-0000-4000-8000-000000000007",
  logo: "a1000000-0000-4000-8000-000000000008",
};

const sampleBrand = {
  name: "Oslo Bakehouse",
  primaryColour: "#9A422C",
  accentColour: "#D8A56D",
  backgroundColour: "#241A17",
  foregroundColour: "#FFF8F0",
};

let photoBytes: Buffer;
let logoBytes: Buffer;

beforeAll(async () => {
  photoBytes = await sharp({
    create: {
      width: 1200,
      height: 1500,
      channels: 4,
      background: "#B87333",
    },
  })
    .png()
    .toBuffer();
  logoBytes = await sharp({
    create: {
      width: 300,
      height: 100,
      channels: 4,
      background: "#FFF8F0",
    },
  })
    .png()
    .toBuffer();
});

describe("stored layered templates (5 ready-to-use)", () => {
  it("defines 5 ready-to-use templates and seeds all 5 in the Supabase migration", () => {
    expect(READY_TO_USE_STORED_TEMPLATES).toHaveLength(5);
    const migrationSql = readFileSync(
      "supabase/migrations/202612160001_stored_layered_templates.sql",
      "utf8",
    );
    for (const template of READY_TO_USE_STORED_TEMPLATES) {
      expect(migrationSql).toContain(`'${template.templateKey}'`);
      expect(migrationSql).toContain("'stored_layered'");
    }
  });

  it("renders all 5 templates to valid PNGs in portrait and square and opens cleanly in the editor", async () => {
    const assets = new Map<string, Uint8Array>([
      [IDS.photo, photoBytes],
      [IDS.logo, logoBytes],
    ]);

    for (const template of READY_TO_USE_STORED_TEMPLATES) {
      for (const format of ["INSTAGRAM_PORTRAIT", "INSTAGRAM_SQUARE"] as const) {
        const result = await renderStoredLayeredTemplate({
          templateKey: template.templateKey,
          renderSchema: template.renderSchema,
          format,
          platform: "INSTAGRAM",
          brand: sampleBrand,
          copy: {
            headline: "Fresh sourdough baked every morning",
            supportingText: "Hand-shaped loaves ready from 7am at our corner bakery.",
            cta: "Visit today",
            badge: "NEW MENU",
          },
          primaryAsset: { id: IDS.photo, width: 1200, height: 1500 },
          logoAsset: { id: IDS.logo, width: 300, height: 100 },
          documentId: IDS.document,
          workspaceId: IDS.workspace,
          brandId: IDS.brand,
          projectId: IDS.project,
          creativeVersionId: IDS.version,
          createdBy: IDS.user,
          assets,
        });

        // 1. Real PNG output with expected dimensions
        const meta = await sharp(result.rendered.bytes).metadata();
        expect(meta.format).toBe("png");
        expect(meta.width).toBe(1080);
        expect(meta.height).toBe(format === "INSTAGRAM_PORTRAIT" ? 1350 : 1080);

        // 2. Passes strict creative-editor document validation & eligibility
        const validated = validateEditableCreativeDocument(result.document);
        const eligibility = evaluateCreativeEditorEligibility({
          document: validated,
          referencedAssetIds: validated.sourceAssetIds,
          directManipulation: true,
          aiChat: true,
        });
        expect(eligibility.eligible).toBe(true);
        expect(eligibility.capabilities.moveLayers).toBe(true);
        expect(eligibility.capabilities.editText).toBe(true);
        expect(eligibility.capabilities.aiChat).toBe(true);

        // 3. Maps cleanly to Fabric.js canvas objects
        const fabricDescriptor = documentToFabricDescriptor(validated);
        expect(fabricDescriptor.objects.length).toBe(validated.layers.length);
      }
    }
  });
});

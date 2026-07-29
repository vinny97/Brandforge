import { readFileSync } from "node:fs";
import path from "node:path";

import sharp from "sharp";
import { beforeAll, describe, expect, it } from "vitest";

import type { AssetPolicyRecord } from "@/lib/assets/asset-policy";
import { layoutToEditableDocument } from "@/lib/creative-editor/document";
import {
  applyHistoryOperations,
  createCreativeEditBatch,
  nextUndoBatch,
  recordCreativeEditBatch,
  emptyCreativeEditorHistory,
} from "@/lib/creative-editor/history";
import { creativeEditorSaveIdempotencyKey } from "@/lib/creative-editor/save-idempotency";
import { runEditorSaveQa } from "@/lib/creative-editor/save-qa";
import {
  editableDocumentToSharpRenderSpec,
  renderSharpCreativeSpec,
} from "@/lib/creative-editor/sharp-render-spec";
import { applyCreativeEditOperation } from "@/lib/creative-editor/operations";
import { resolvePedestalTemplateLayout } from "@/lib/creative-editor/pedestal-resolver";

const IDS = {
  document: "60000000-0000-4000-8000-000000000001",
  workspace: "60000000-0000-4000-8000-000000000002",
  brand: "60000000-0000-4000-8000-000000000003",
  project: "60000000-0000-4000-8000-000000000004",
  version: "60000000-0000-4000-8000-000000000005",
  user: "60000000-0000-4000-8000-000000000006",
  product: "60000000-0000-4000-8000-000000000007",
  logo: "60000000-0000-4000-8000-000000000008",
};

let productBytes: Buffer;
let logoBytes: Buffer;

beforeAll(async () => {
  productBytes = await sharp({
    create: {
      width: 1280,
      height: 1280,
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

async function editableDocument() {
  const layout = await resolvePedestalTemplateLayout({
    templateVersion: 1,
    format: "INSTAGRAM_PORTRAIT",
    platform: "INSTAGRAM",
    copy: {
      headline: "An immutable creative",
      supportingText: "Rendered from the canonical edited document.",
      cta: "Use this version",
      factReferences: [],
    },
    selectedAsset: { id: IDS.product, width: 1280, height: 1280 },
    logoAsset: { id: IDS.logo, width: 300, height: 100 },
    brand: {
      name: "Morrow",
      primaryColour: "#9A422C",
      accentColour: "#D8A56D",
      backgroundColour: "#241A17",
      foregroundColour: "#FFF8F0",
    },
  });
  return layoutToEditableDocument({
    layout,
    id: IDS.document,
    workspaceId: IDS.workspace,
    brandId: IDS.brand,
    projectId: IDS.project,
    baseCreativeVersionId: IDS.version,
    generatedDocumentId: IDS.document,
    createdBy: IDS.user,
    createdAt: "2026-07-29T12:00:00.000Z",
    status: "WORKING",
  });
}

function sourceAsset(
  id: string,
  width: number,
  height: number,
): AssetPolicyRecord {
  return {
    id,
    workspace_id: IDS.workspace,
    brand_id: IDS.brand,
    source: "UPLOAD",
    type: "PRODUCT_IMAGE",
    mime_type: "image/png",
    width,
    height,
    approval_status: "APPROVED",
    eligibility_status: "READY_TO_USE",
    is_preferred: true,
    do_not_use: false,
  };
}

function visualDocument(
  document: Awaited<ReturnType<typeof editableDocument>>,
) {
  return {
    schemaVersion: document.schemaVersion,
    template: document.template,
    format: document.format,
    brandTokens: document.brandTokens,
    layers: document.layers,
    policy: document.policy,
    sourceAssetIds: document.sourceAssetIds,
  };
}

describe("E5 immutable editor saves", () => {
  it("keys retries by action version, project, document, revision and visual content", () => {
    const first = creativeEditorSaveIdempotencyKey({
      projectId: IDS.project,
      workingDocumentId: IDS.document,
      revision: 4,
      visualChecksum: "a".repeat(64),
    });
    expect(
      creativeEditorSaveIdempotencyKey({
        projectId: IDS.project,
        workingDocumentId: IDS.document,
        revision: 4,
        visualChecksum: "a".repeat(64),
      }),
    ).toBe(first);
    expect(first).toMatch(/^editor-save-v1:[a-f0-9]{64}$/);
    expect(
      creativeEditorSaveIdempotencyKey({
        projectId: IDS.project,
        workingDocumentId: IDS.document,
        revision: 5,
        visualChecksum: "a".repeat(64),
      }),
    ).not.toBe(first);
  });

  it("renders the exact edited document and passes the expanded QA gate", async () => {
    const document = await editableDocument();
    const headline = document.layers.find(
      (layer) => layer.type === "TEXT" && layer.semanticRole === "HEADLINE",
    )!;
    const edited = applyCreativeEditOperation(document, {
      type: "CHANGE_COLOUR",
      layerId: headline.id,
      target: "TEXT",
      previousValue:
        headline.type === "TEXT" ? headline.text.colourToken : null,
      requestedValue: "brand.foreground",
      source: "DIRECT_CONTROL",
      clientOperationId: "60000000-0000-4000-8000-000000000020",
    });
    const spec = editableDocumentToSharpRenderSpec(edited);
    const assets = new Map<string, Uint8Array>([
      [IDS.product, productBytes],
      [IDS.logo, logoBytes],
    ]);
    const rendered = await renderSharpCreativeSpec({ spec, assets });
    const metadata = await sharp(rendered.bytes).metadata();
    expect(metadata).toMatchObject({
      width: edited.format.width,
      height: edited.format.height,
      format: "png",
    });
    const qa = await runEditorSaveQa({
      document: edited,
      spec,
      rendered,
      assets,
      sourceAssets: [
        sourceAsset(IDS.product, 1280, 1280),
        sourceAsset(IDS.logo, 300, 100),
      ],
    });
    expect(qa.issues.filter((issue) => issue.severity === "error")).toEqual([]);
    expect(qa.passed).toBe(true);
  });

  it("blocks a required layer outside the safe area before rendering", async () => {
    const document = await editableDocument();
    const headline = document.layers.find(
      (layer) => layer.type === "TEXT" && layer.semanticRole === "HEADLINE",
    )!;
    const unsafe = {
      ...document,
      layers: document.layers.map((layer) =>
        layer.id === headline.id
          ? {
              ...layer,
              geometry: { ...layer.geometry, x: -layer.geometry.width },
            }
          : layer,
      ),
    };
    expect(() => editableDocumentToSharpRenderSpec(unsafe)).toThrow(
      /exceeds the canvas bounds/,
    );
  });

  it("restores a complete saved document through undo and redo", async () => {
    const before = await editableDocument();
    const requested = {
      ...visualDocument(before),
      brandTokens: {
        ...before.brandTokens,
        colours: {
          ...before.brandTokens.colours,
          "brand.background": "#123456",
        },
      },
    };
    const operation = {
      type: "RESTORE_DOCUMENT" as const,
      layerId: before.id,
      previousValue: visualDocument(before),
      requestedValue: requested,
      source: "SYSTEM" as const,
      clientOperationId: "60000000-0000-4000-8000-000000000021",
    };
    const after = applyCreativeEditOperation(before, operation);
    const batch = createCreativeEditBatch({
      id: "60000000-0000-4000-8000-000000000022",
      source: "RESET_DOCUMENT",
      summary: "Restore saved version",
      operations: [operation],
      before,
      after,
      createdAt: "2026-07-29T12:01:00.000Z",
      idFactory: () => "60000000-0000-4000-8000-000000000023",
    });
    const undo = nextUndoBatch(
      recordCreativeEditBatch(emptyCreativeEditorHistory(), batch),
      {
        id: "60000000-0000-4000-8000-000000000024",
        createdAt: "2026-07-29T12:02:00.000Z",
      },
    )!;
    expect(
      applyHistoryOperations(after, undo.batch.operations).brandTokens.colours[
        "brand.background"
      ],
    ).toBe(before.brandTokens.colours["brand.background"]);
  });

  it("persists atomically without selecting or mutating scheduled posts", () => {
    const migration = readFileSync(
      path.join(
        process.cwd(),
        "supabase/migrations/202607290015_creative_editor_immutable_save.sql",
      ),
      "utf8",
    );
    expect(migration).toContain(
      "create table public.creative_editor_save_jobs",
    );
    expect(migration).toContain("EDITABLE_DOCUMENT_CONFLICT");
    expect(migration).toContain("'EDITOR_EDIT'");
    expect(migration).toContain(
      "current_version_id = original_current_version_id",
    );
    expect(migration).toContain("creative_editor_confirmation_required");
    expect(migration).toContain("where social_post_id = p_post_id");
    const completion = migration.split(
      "create or replace function public.select_creative_editor_version",
    )[0]!;
    expect(completion).not.toContain("update public.social_posts");
    expect(completion).not.toContain("update public.campaign_execution_slots");
  });

  it("uses the canonical server render path and records immutable metadata", () => {
    const service = readFileSync(
      path.join(process.cwd(), "lib/creative-editor/save-service.ts"),
      "utf8",
    );
    expect(service).toContain("editableDocumentToSharpRenderSpec(document");
    expect(service).toContain("runEditorSaveQa");
    expect(service).toContain("documentChecksum:");
    expect(service).toContain("visualChecksum:");
    expect(service).toContain("parentVersionId:");
    expect(service).not.toContain("toDataURL(");
    expect(service).not.toContain("canvas.to");
  });
});

import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  creativeEditPlanSchema,
  type CreativeEditPlan,
} from "@/lib/creative-editor/chat-contracts";
import { resolveLocalCreativeEditorCommand } from "@/lib/creative-editor/chat-local";
import { MockCreativeEditorChatProvider } from "@/lib/creative-editor/chat-provider";
import {
  buildCreativeEditorChatContext,
  compileCreativeEditPlan,
  CreativeEditorChatError,
  interpretCreativeEditorInstruction,
} from "@/lib/creative-editor/chat-service";
import { layoutToEditableDocument } from "@/lib/creative-editor/document";
import { resolvePedestalTemplateLayout } from "@/lib/creative-editor/pedestal-resolver";

const IDS = {
  document: "70000000-0000-4000-8000-000000000001",
  workspace: "70000000-0000-4000-8000-000000000002",
  brand: "70000000-0000-4000-8000-000000000003",
  project: "70000000-0000-4000-8000-000000000004",
  version: "70000000-0000-4000-8000-000000000005",
  user: "70000000-0000-4000-8000-000000000006",
  product: "70000000-0000-4000-8000-000000000007",
  logo: "70000000-0000-4000-8000-000000000008",
  replacement: "70000000-0000-4000-8000-000000000009",
};

async function document() {
  const layout = await resolvePedestalTemplateLayout({
    templateVersion: 1,
    format: "INSTAGRAM_PORTRAIT",
    platform: "INSTAGRAM",
    copy: {
      headline: "Thoughtful care for every day",
      supportingText: "A factual product message without invented claims.",
      cta: "Discover more",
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

function asset(
  overrides: Partial<{
    id: string;
    workspaceId: string;
    brandId: string;
  }> = {},
) {
  return {
    id: overrides.id ?? IDS.replacement,
    workspaceId: overrides.workspaceId ?? IDS.workspace,
    brandId: overrides.brandId ?? IDS.brand,
    approvalStatus: "APPROVED" as const,
    eligibilityStatus: "READY_TO_USE" as const,
    doNotUse: false,
    label: "Second product photo",
    source: "UPLOAD",
  };
}

describe("E6 strict edit planning", () => {
  it("rejects free-form, partial and contradictory plans", () => {
    expect(
      creativeEditPlanSchema.safeParse({
        intent: "STRUCTURED_EDIT",
        operations: [],
        requiresConfirmation: false,
        estimatedCredits: 0,
        responseMessage: "Done",
        warnings: [],
      }).success,
    ).toBe(false);
    expect(
      creativeEditPlanSchema.safeParse({
        intent: "CLARIFICATION_REQUIRED",
        operations: [],
        requiresConfirmation: false,
        estimatedCredits: 0,
        responseMessage: "Which one?",
        warnings: [],
        extra: "unvalidated",
      }).success,
    ).toBe(false);
  });

  it("resolves deterministic commands locally without a provider", async () => {
    const source = await document();
    const supporting = source.layers.find(
      (layer) => layer.semanticRole === "BODY_TEXT",
    )!;
    expect(
      resolveLocalCreativeEditorCommand({
        instruction: "Hide the supporting text",
        document: source,
        selectedLayerId: null,
      }),
    ).toMatchObject({
      kind: "PLAN",
      plan: {
        operations: [{ type: "HIDE_LAYER", layerId: supporting.id }],
        estimatedCredits: 0,
      },
    });
    expect(
      resolveLocalCreativeEditorCommand({
        instruction: "Undo",
        document: source,
        selectedLayerId: null,
      }),
    ).toMatchObject({ kind: "HISTORY", action: "UNDO" });
  });

  it("asks for clarification when the request has no actionable target", async () => {
    const source = await document();
    expect(
      resolveLocalCreativeEditorCommand({
        instruction: "Make it better",
        document: source,
        selectedLayerId: null,
      }),
    ).toMatchObject({
      kind: "PLAN",
      plan: {
        intent: "CLARIFICATION_REQUIRED",
        clarificationQuestion: expect.stringContaining("wording"),
      },
    });
  });

  it("sends only minimal tenant-safe context to the provider", async () => {
    const source = await document();
    const context = buildCreativeEditorChatContext({
      document: source,
      selectedLayerId: null,
      assets: [asset()],
      conversation: [{ role: "USER", content: "Make it warmer" }],
    });
    const serialized = JSON.stringify(context);
    expect(serialized).not.toContain("signed");
    expect(serialized).not.toContain("storage_path");
    expect(serialized).not.toContain("createdBy");
    expect(context.approvedAssets).toEqual([
      {
        id: IDS.replacement,
        label: "Second product photo",
        source: "UPLOAD",
      },
    ]);
  });

  it("validates a combined plan atomically and rejects a locked layer", async () => {
    const source = await document();
    const headline = source.layers.find(
      (layer) => layer.semanticRole === "HEADLINE",
    )!;
    const logo = source.layers.find((layer) => layer.semanticRole === "LOGO")!;
    const plan: CreativeEditPlan = {
      intent: "STRUCTURED_EDIT",
      operations: [
        {
          type: "MOVE_LAYER",
          layerId: headline.id,
          position: {
            x: headline.geometry.x,
            y: headline.geometry.y + 5,
          },
        },
        {
          type: "MOVE_LAYER",
          layerId: logo.id,
          position: { x: logo.geometry.x, y: logo.geometry.y + 5 },
        },
      ],
      requiresConfirmation: false,
      estimatedCredits: 0,
      responseMessage: "Moved both layers.",
      warnings: [],
    };
    await expect(
      compileCreativeEditPlan({
        plan,
        document: source,
        generatedDocument: source,
        savedDocument: source,
        assets: [asset()],
        confirmed: false,
      }),
    ).rejects.toMatchObject({ code: "EDIT_LAYER_LOCKED" });
    expect(
      source.layers.find((layer) => layer.id === headline.id)?.geometry.y,
    ).toBe(headline.geometry.y);
  });

  it("fits safe rewrites and blocks invented commercial claims", async () => {
    const source = await document();
    const headline = source.layers.find(
      (layer) => layer.semanticRole === "HEADLINE",
    )!;
    const safe = await compileCreativeEditPlan({
      plan: {
        intent: "STRUCTURED_EDIT",
        operations: [
          {
            type: "REWRITE_TEXT",
            layerId: headline.id,
            value: "Thoughtful daily care",
          },
        ],
        requiresConfirmation: false,
        estimatedCredits: 0,
        responseMessage: "Shortened the headline.",
        warnings: [],
      },
      document: source,
      generatedDocument: source,
      savedDocument: source,
      assets: [asset()],
      confirmed: false,
    });
    expect(safe.plan.operations).toHaveLength(1);
    expect(safe.contexts[0]?.textFit?.overflow).toBe(false);

    await expect(
      compileCreativeEditPlan({
        plan: {
          intent: "STRUCTURED_EDIT",
          operations: [
            {
              type: "REWRITE_TEXT",
              layerId: headline.id,
              value: "Best-selling care — 50% off today",
            },
          ],
          requiresConfirmation: false,
          estimatedCredits: 0,
          responseMessage: "Rewrote the headline.",
          warnings: [],
        },
        document: source,
        generatedDocument: source,
        savedDocument: source,
        assets: [asset()],
        confirmed: false,
      }),
    ).rejects.toBeInstanceOf(CreativeEditorChatError);
  });

  it("blocks cross-tenant image candidates", async () => {
    const source = await document();
    const product = source.layers.find(
      (layer) => layer.semanticRole === "PRODUCT_IMAGE",
    )!;
    await expect(
      compileCreativeEditPlan({
        plan: {
          intent: "STRUCTURED_EDIT",
          operations: [
            {
              type: "REPLACE_IMAGE",
              layerId: product.id,
              assetId: IDS.replacement,
            },
          ],
          requiresConfirmation: false,
          estimatedCredits: 0,
          responseMessage: "Replaced the image.",
          warnings: [],
        },
        document: source,
        generatedDocument: source,
        savedDocument: source,
        assets: [asset({ brandId: "70000000-0000-4000-8000-000000000099" })],
        confirmed: false,
      }),
    ).rejects.toMatchObject({ code: "EDIT_ASSET_NOT_ELIGIBLE" });
  });

  it("chooses only an approved candidate ID for image replacement", async () => {
    const source = await document();
    const result = await interpretCreativeEditorInstruction({
      instruction: "Use the second product photo",
      document: source,
      generatedDocument: source,
      savedDocument: source,
      selectedLayerId: null,
      assets: [asset()],
      conversation: [],
      confirmed: false,
      provider: new MockCreativeEditorChatProvider(),
    });
    expect(result.plan.operations).toMatchObject([
      { type: "REPLACE_IMAGE", requestedValue: IDS.replacement },
    ]);
  });

  it("requires confirmation without charging or applying broad edits", async () => {
    const source = await document();
    const result = await interpretCreativeEditorInstruction({
      instruction: "Regenerate this as a completely new design",
      document: source,
      generatedDocument: source,
      savedDocument: source,
      selectedLayerId: null,
      assets: [asset()],
      conversation: [],
      confirmed: false,
      provider: {
        async interpret() {
          return {
            intent: "REGENERATE_CREATIVE",
            operations: [],
            requiresConfirmation: true,
            estimatedCredits: 1,
            responseMessage: "Confirm before regenerating.",
            warnings: ["No changes applied."],
          };
        },
      },
    });
    expect(result.plan).toMatchObject({
      requiresConfirmation: true,
      operations: [],
      estimatedCredits: 1,
    });
  });

  it("keeps model output away from Fabric and persistence", () => {
    const service = readFileSync(
      path.join(process.cwd(), "lib/creative-editor/chat-service.ts"),
      "utf8",
    );
    const route = readFileSync(
      path.join(process.cwd(), "app/api/creative-editor/chat/route.ts"),
      "utf8",
    );
    expect(service).not.toContain("fabric");
    expect(service).not.toContain(".from(");
    expect(route).not.toContain(".update(");
    expect(route).not.toContain(".insert(");
    expect(route).not.toContain(".delete(");
    expect(route).toContain("isCreativeEditorAiChatEnabled");
    expect(route).toContain("requireWorkspaceAccess");
    expect(route).toContain('eq("workspace_id", document.workspaceId)');
  });
});

import "server-only";

import { randomUUID } from "node:crypto";

import type { OutputFormat } from "@/lib/domain/types";
import type { SocialProvider } from "@/lib/social/capability-types";
import { SupabaseAssetStorage } from "@/lib/storage/supabase";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { TemplateCopy } from "@/lib/templates/copy-contract";

import { createPedestalGeneratedDocument } from "./generated-document";
import {
  persistGeneratedCreativeVersionWithDocument,
  type GeneratedCreativeVersionInsert,
} from "./persistence";

type StoredFinalAsset = {
  bucket: string;
  path: string;
};

export type GeneratedPedestalVersionDependencies = {
  storeFinalAsset(input: {
    workspaceId: string;
    projectId: string;
    assetId: string;
    bytes: Uint8Array;
    mimeType: "image/png" | "image/jpeg";
  }): Promise<StoredFinalAsset>;
  createFinalAssetRecord(input: {
    id: string;
    workspaceId: string;
    brandId: string;
    stored: StoredFinalAsset;
    bytes: Uint8Array;
    mimeType: "image/png" | "image/jpeg";
    width: number;
    height: number;
    metadata: Record<string, unknown>;
  }): Promise<void>;
  persistVersionAndDocument(input: {
    version: GeneratedCreativeVersionInsert;
    document: Awaited<
      ReturnType<typeof createPedestalGeneratedDocument>
    >["document"];
  }): Promise<{
    creativeVersionId: string;
    editableDocumentId: string;
  }>;
  deleteFinalAssetRecord(assetId: string): Promise<void>;
  deleteStoredFinalAsset(path: string): Promise<void>;
};

export async function persistRenderedPedestalVersion(
  input: {
    qaPassed: boolean;
    workspaceId: string;
    brandId: string;
    projectId: string;
    creativeVersionId: string;
    documentId: string;
    createdBy: string;
    createdAt: string;
    format: OutputFormat;
    platform: SocialProvider;
    copy: TemplateCopy;
    selectedAsset: { id: string; width: number; height: number };
    logoAsset?: { id: string; width: number; height: number };
    brand: {
      name: string;
      primaryColour: string;
      accentColour: string;
      backgroundColour: string;
      foregroundColour: string;
      headingFontToken?: string;
      bodyFontToken?: string;
    };
    rendered: {
      bytes: Uint8Array;
      mimeType: "image/png" | "image/jpeg";
      width: number;
      height: number;
      metadata: Record<string, unknown>;
    };
    version: Omit<
      GeneratedCreativeVersionInsert,
      | "id"
      | "projectId"
      | "finalAssetId"
      | "outputAssetIds"
      | "sourceAssetIds"
      | "sourceImageAssetId"
      | "createdBy"
    >;
    finalAssetId?: string;
  },
  dependencies: GeneratedPedestalVersionDependencies,
) {
  if (!input.qaPassed)
    throw new Error("A pedestal creative cannot be persisted before QA passes.");
  const finalAssetId = input.finalAssetId ?? randomUUID();
  const generated = await createPedestalGeneratedDocument({
    documentId: input.documentId,
    workspaceId: input.workspaceId,
    brandId: input.brandId,
    projectId: input.projectId,
    creativeVersionId: input.creativeVersionId,
    createdBy: input.createdBy,
    createdAt: input.createdAt,
    format: input.format,
    platform: input.platform,
    copy: input.copy,
    selectedAsset: input.selectedAsset,
    ...(input.logoAsset ? { logoAsset: input.logoAsset } : {}),
    brand: input.brand,
  });
  let stored: StoredFinalAsset | undefined;
  let assetRecordCreated = false;
  try {
    stored = await dependencies.storeFinalAsset({
      workspaceId: input.workspaceId,
      projectId: input.projectId,
      assetId: finalAssetId,
      bytes: input.rendered.bytes,
      mimeType: input.rendered.mimeType,
    });
    await dependencies.createFinalAssetRecord({
      id: finalAssetId,
      workspaceId: input.workspaceId,
      brandId: input.brandId,
      stored,
      bytes: input.rendered.bytes,
      mimeType: input.rendered.mimeType,
      width: input.rendered.width,
      height: input.rendered.height,
      metadata: {
        ...input.rendered.metadata,
        editableDocument: {
          id: generated.document.id,
          documentChecksum: generated.documentChecksum,
          visualChecksum: generated.visualChecksum,
        },
      },
    });
    assetRecordCreated = true;
    const saved = await dependencies.persistVersionAndDocument({
      version: {
        ...input.version,
        id: input.creativeVersionId,
        projectId: input.projectId,
        sourceImageAssetId: input.selectedAsset.id,
        sourceAssetIds: generated.document.sourceAssetIds,
        finalAssetId,
        outputAssetIds: [finalAssetId],
        createdBy: input.createdBy,
      },
      document: generated.document,
    });
    return {
      ...saved,
      finalAssetId,
      documentChecksum: generated.documentChecksum,
      visualChecksum: generated.visualChecksum,
    };
  } catch (error) {
    if (assetRecordCreated)
      await dependencies
        .deleteFinalAssetRecord(finalAssetId)
        .catch(() => undefined);
    if (stored)
      await dependencies
        .deleteStoredFinalAsset(stored.path)
        .catch(() => undefined);
    throw error;
  }
}

export function createGeneratedPedestalVersionDependencies(): GeneratedPedestalVersionDependencies {
  const storage = new SupabaseAssetStorage();
  const database = createSupabaseAdminClient();
  return {
    async storeFinalAsset(input) {
      return storage.upload({
        workspaceId: input.workspaceId,
        projectId: input.projectId,
        assetId: input.assetId,
        kind: "final",
        bytes: Buffer.from(input.bytes),
        mimeType: input.mimeType,
        fileName: input.mimeType === "image/jpeg" ? ".jpg" : ".png",
      });
    },
    async createFinalAssetRecord(input) {
      const { error } = await database.from("assets").insert({
        id: input.id,
        workspace_id: input.workspaceId,
        brand_id: input.brandId,
        type: "FINAL_CREATIVE",
        source: "RENDERED",
        storage_bucket: input.stored.bucket,
        storage_path: input.stored.path,
        mime_type: input.mimeType,
        width: input.width,
        height: input.height,
        file_size_bytes: input.bytes.byteLength,
        metadata: input.metadata,
      });
      if (error) throw error;
    },
    persistVersionAndDocument:
      persistGeneratedCreativeVersionWithDocument,
    async deleteFinalAssetRecord(assetId) {
      const { error } = await database.from("assets").delete().eq("id", assetId);
      if (error) throw error;
    },
    async deleteStoredFinalAsset(path) {
      await storage.delete({ path });
    },
  };
}

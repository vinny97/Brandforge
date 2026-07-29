import "server-only";

import type { AiImageReferenceAsset, AiImageReferenceRole } from "../contracts";
import { riverflowError } from "../errors";

const ALLOWED_REFERENCE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
]);

export type ReferenceAssetRecord = {
  id: string;
  workspaceId: string;
  brandId: string | null;
  approvalStatus: "PENDING" | "APPROVED" | "REJECTED" | "ARCHIVED";
  eligibilityStatus: "READY_TO_USE" | "NEEDS_REVIEW" | "UNSUITABLE";
  doNotUse: boolean;
  mimeType: string;
  storageBucket: string | null;
  storagePath: string | null;
};

export type PreparedProviderReference = {
  assetId: string;
  role: AiImageReferenceRole;
  order: number;
  signedUrl: string;
};

export type SafeReferenceMetadata = {
  assetId: string;
  role: AiImageReferenceRole;
  order: number;
};

export interface AiImageReferencePreparer {
  prepare(
    references: readonly AiImageReferenceAsset[],
    maximumReferences: number,
  ): Promise<{
    providerReferences: PreparedProviderReference[];
    safeMetadata: SafeReferenceMetadata[];
  }>;
}

export type ReferencePreparationDependencies = {
  resolveAsset(assetId: string): Promise<ReferenceAssetRecord | null>;
  createSignedUrl(input: {
    bucket: string;
    path: string;
    expiresInSeconds: number;
  }): Promise<string>;
};

export class PolicyEnforcedReferencePreparer implements AiImageReferencePreparer {
  constructor(
    private readonly context: { workspaceId: string; brandId: string },
    private readonly dependencies: ReferencePreparationDependencies,
    private readonly signedUrlTtlSeconds = 600,
  ) {}

  async prepare(
    references: readonly AiImageReferenceAsset[],
    maximumReferences: number,
  ) {
    if (references.length > maximumReferences)
      throw riverflowError(
        "REFERENCE_LIMIT_EXCEEDED",
        "The selected endpoint does not support this many references.",
      );
    const ordered = [...references].sort(
      (left, right) => left.order - right.order,
    );
    const providerReferences: PreparedProviderReference[] = [];
    for (const reference of ordered) {
      const asset = await this.dependencies.resolveAsset(reference.assetId);
      if (!asset)
        throw riverflowError(
          "REFERENCE_ASSET_NOT_FOUND",
          "A requested reference asset could not be found.",
        );
      if (
        asset.workspaceId !== this.context.workspaceId ||
        asset.brandId !== this.context.brandId
      )
        throw riverflowError(
          "REFERENCE_ASSET_CROSS_TENANT",
          "A requested reference asset belongs to another workspace.",
        );
      if (asset.doNotUse)
        throw riverflowError(
          "REFERENCE_ASSET_DO_NOT_USE",
          "A requested reference asset is marked Do not use.",
        );
      if (asset.approvalStatus !== "APPROVED")
        throw riverflowError(
          "REFERENCE_ASSET_NOT_APPROVED",
          "A requested reference asset is not approved.",
        );
      if (
        asset.eligibilityStatus !== "READY_TO_USE" ||
        !ALLOWED_REFERENCE_MIME_TYPES.has(asset.mimeType) ||
        !asset.storageBucket ||
        !asset.storagePath
      )
        throw riverflowError(
          "REFERENCE_ASSET_NOT_READY",
          "A requested reference asset is not ready to use.",
        );
      let signedUrl: string;
      try {
        signedUrl = await this.dependencies.createSignedUrl({
          bucket: asset.storageBucket,
          path: asset.storagePath,
          expiresInSeconds: Math.min(
            900,
            Math.max(60, this.signedUrlTtlSeconds),
          ),
        });
      } catch {
        throw riverflowError(
          "REFERENCE_ASSET_NOT_READY",
          "A requested reference asset is temporarily unavailable.",
          { retryable: true },
        );
      }
      if (!/^https:\/\//i.test(signedUrl))
        throw riverflowError(
          "REFERENCE_ASSET_NOT_READY",
          "A requested reference asset is temporarily unavailable.",
          { retryable: true },
        );
      providerReferences.push({ ...reference, signedUrl });
    }
    return {
      providerReferences,
      safeMetadata: providerReferences.map(({ signedUrl: _, ...safe }) => safe),
    };
  }
}

export class NoReferencePreparer implements AiImageReferencePreparer {
  async prepare(
    references: readonly AiImageReferenceAsset[],
    maximumReferences: number,
  ) {
    if (references.length > maximumReferences)
      throw riverflowError(
        "REFERENCE_LIMIT_EXCEEDED",
        "The selected endpoint does not support this many references.",
      );
    if (references.length)
      throw riverflowError(
        "REFERENCE_ASSET_NOT_READY",
        "Reference preparation is not configured.",
      );
    return { providerReferences: [], safeMetadata: [] };
  }
}

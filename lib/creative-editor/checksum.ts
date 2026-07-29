import { createHash } from "node:crypto";

import type {
  EditableCreativeDocumentV1,
  ResolvedCreativeLayoutV1,
} from "./contracts";

function normalizedNumber(value: number) {
  if (!Number.isFinite(value))
    throw new Error("Checksums cannot include non-finite numbers.");
  if (Object.is(value, -0)) return 0;
  return Number(value.toFixed(6));
}

function canonicalValue(value: unknown): unknown {
  if (typeof value === "number") return normalizedNumber(value);
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (value && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .filter(([, item]) => item !== undefined)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, canonicalValue(item)]),
    );
  return value;
}

export function canonicalSerialize(value: unknown) {
  return JSON.stringify(canonicalValue(value));
}

function sha256(value: unknown) {
  return createHash("sha256").update(canonicalSerialize(value)).digest("hex");
}

export function documentIdentityChecksum(
  document: EditableCreativeDocumentV1,
) {
  const identity = { ...document } as Partial<EditableCreativeDocumentV1>;
  delete identity.createdAt;
  delete identity.updatedAt;
  return sha256(identity);
}

export function visualContentForDocument(
  document: EditableCreativeDocumentV1,
): ResolvedCreativeLayoutV1 {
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

export function visualContentChecksum(
  documentOrLayout: EditableCreativeDocumentV1 | ResolvedCreativeLayoutV1,
) {
  return sha256(
    "id" in documentOrLayout
      ? visualContentForDocument(documentOrLayout)
      : documentOrLayout,
  );
}

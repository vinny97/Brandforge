import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import path from "node:path";

import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

import {
  importRecordForAuditedReference,
  tagsForAuditedReference,
  type AuditedReferenceRecord,
} from "../lib/templates/reference-library";

type Audit = { records: AuditedReferenceRecord[] };

const require = createRequire(import.meta.url);
const NodeWebSocket = require("ws");

const apply = process.argv.includes("--apply");
function numberArgument(name: string) {
  const argumentIndex = process.argv.indexOf(name);
  if (argumentIndex < 0) return undefined;

  const value = Number(process.argv[argumentIndex + 1]);
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${name} must be a non-negative whole number.`);
  }
  return value;
}

const limit = numberArgument("--limit");
const offset = numberArgument("--offset") ?? 0;
const referenceRoot = path.resolve(process.cwd());
const auditPath = path.join(
  referenceRoot,
  "docs/templates/audit/reference-inventory.json",
);

function environment(name: string) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required when using --apply.`);
  return value;
}

function extensionFor(record: AuditedReferenceRecord) {
  if (record.format === "png") return ".png";
  if (record.format === "webp") return ".webp";
  return ".jpg";
}

async function uploadReference(
  storage: ReturnType<ReturnType<typeof createClient>["storage"]["from"]>,
  record: AuditedReferenceRecord,
) {
  const sourceFile = path.join(referenceRoot, record.path);
  const bytes = await readFile(sourceFile);
  const digest = createHash("sha256").update(bytes).digest("hex");
  const sourcePath = `source/${digest}${extensionFor(record)}`;
  const thumbnailPath = `thumbnails/${digest}.webp`;
  const source = importRecordForAuditedReference(record);
  const thumbnail = await sharp(bytes)
    .rotate()
    .resize({
      width: 420,
      height: 420,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 82 })
    .toBuffer();
  const sourceUpload = await storage.upload(sourcePath, bytes, {
    upsert: true,
    contentType: source.mime_type ?? "image/jpeg",
  });
  if (sourceUpload.error) throw sourceUpload.error;
  const thumbnailUpload = await storage.upload(thumbnailPath, thumbnail, {
    upsert: true,
    contentType: "image/webp",
  });
  if (thumbnailUpload.error) throw thumbnailUpload.error;
  return { sourcePath, thumbnailPath };
}

async function main() {
  const audit = JSON.parse(await readFile(auditPath, "utf8")) as Audit;
  const records = audit.records.slice(
    offset,
    typeof limit === "number" ? offset + limit : undefined,
  );

  if (!apply) {
    console.log(
      JSON.stringify(
        {
          mode: "dry-run",
          offset,
          referenceCount: records.length,
          remainingReferenceCount: Math.max(
            0,
            audit.records.length - offset - records.length,
          ),
          examples: records.slice(0, 3).map((record) => ({
            record: importRecordForAuditedReference(record),
            tags: tagsForAuditedReference(record),
          })),
          next: "Run with --apply after the template-reference migration is deployed. Use --offset and --limit to run resumable batches.",
        },
        null,
        2,
      ),
    );
    return;
  }

  const database = createClient(
    environment("NEXT_PUBLIC_SUPABASE_URL"),
    environment("SUPABASE_SERVICE_ROLE_KEY"),
    {
      auth: { autoRefreshToken: false, persistSession: false },
      realtime: {
        transport: NodeWebSocket as unknown as typeof globalThis.WebSocket,
      },
    },
  );
  const storage = database.storage.from("template-references");
  const sourcePaths = records.map(
    (record) => importRecordForAuditedReference(record).source_path,
  );
  const { data: existingRecords, error: existingRecordsError } = await database
    .from("template_references")
    .select("source_path")
    .in("source_path", sourcePaths);
  if (existingRecordsError) throw existingRecordsError;
  const existingSourcePaths = new Set(
    (existingRecords ?? []).map((record) => record.source_path),
  );
  const pendingRecords = records.filter(
    (record) =>
      !existingSourcePaths.has(
        importRecordForAuditedReference(record).source_path,
      ),
  );
  let imported = 0;
  for (const record of pendingRecords) {
    const importedRecord = importRecordForAuditedReference(record);
    const stored = await uploadReference(storage, record);
    const { data, error } = await database
      .from("template_references")
      .upsert(
        {
          ...importedRecord,
          storage_path: stored.sourcePath,
          thumbnail_path: stored.thumbnailPath,
        },
        { onConflict: "source_path" },
      )
      .select("id")
      .single();
    if (error) throw error;
    const { error: clearAutoTagsError } = await database
      .from("template_reference_tags")
      .delete()
      .eq("reference_id", data.id)
      .eq("tag_type", "AUTO");
    if (clearAutoTagsError) throw clearAutoTagsError;
    const tags = tagsForAuditedReference(record);
    if (tags.length) {
      const { error: tagError } = await database
        .from("template_reference_tags")
        .insert(
          tags.map((tag) => ({ reference_id: data.id, tag, tag_type: "AUTO" })),
        );
      if (tagError) throw tagError;
    }
    imported += 1;
    if (imported % 25 === 0 || imported === pendingRecords.length)
      console.log(
        JSON.stringify({
          offset,
          imported,
          alreadyPresent: existingSourcePaths.size,
          total: records.length,
          completeThrough: offset + imported,
          remainingReferenceCount: Math.max(
            0,
            audit.records.length - offset - imported,
          ),
        }),
      );
  }
}

await main();

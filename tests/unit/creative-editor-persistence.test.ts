import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  path.resolve(
    process.cwd(),
    "supabase/migrations/202607290011_editable_creative_documents.sql",
  ),
  "utf8",
);
const persistence = readFileSync(
  path.resolve(process.cwd(), "lib/creative-editor/persistence.ts"),
  "utf8",
);
const autosaveMigration = readFileSync(
  path.resolve(
    process.cwd(),
    "supabase/migrations/202607290014_creative_editor_autosave.sql",
  ),
  "utf8",
);

describe("E1 editable document persistence boundary", () => {
  it("stores one canonical working draft and immutable saved documents", () => {
    expect(migration).toContain(
      "editable_creative_documents_one_working_draft_idx",
    );
    expect(migration).toContain("saved_editable_document_is_immutable");
    expect(migration).toContain("pg_column_size(document_json) <= 262144");
  });

  it("creates the creative version and generated document in one transaction", () => {
    const functionStart = migration.indexOf(
      "create_creative_version_with_generated_document",
    );
    const versionInsert = migration.indexOf(
      "insert into public.creative_versions",
      functionStart,
    );
    const documentInsert = migration.indexOf(
      "insert into public.editable_creative_documents",
      versionInsert,
    );
    expect(functionStart).toBeGreaterThan(-1);
    expect(versionInsert).toBeGreaterThan(functionStart);
    expect(documentInsert).toBeGreaterThan(versionInsert);
    expect(migration).toContain(
      "grant execute on function public.create_creative_version_with_generated_document",
    );
  });

  it("uses compare-and-swap revision checks for autosave conflicts", () => {
    expect(persistence).toContain(
      '"autosave_editable_creative_document"',
    );
    expect(autosaveMigration).toContain(
      "and revision = p_expected_revision",
    );
    expect(persistence).toContain("EDITABLE_DOCUMENT_CONFLICT");
  });

  it("pins saved documents to approved, ready, same-tenant assets", () => {
    expect(persistence).toContain("validateEditableDocumentAssets");
    expect(persistence).toContain("validateDocumentBrandSnapshot");
  });
});

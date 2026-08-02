import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/202608010016_database_function_lint_repairs.sql",
  "utf8",
);

describe("database function lint repairs", () => {
  it("casts retry states to the generation job enum", () => {
    expect(migration.match(/public\.generation_job_status/g)?.length).toBe(4);
  });

  it("sets explicit conflict handling for older editor functions", () => {
    expect(migration).toContain("#variable_conflict");
    expect(migration).toContain(
      "create_creative_version_with_generated_document",
    );
    expect(migration).toContain("autosave_editable_creative_document");
    expect(migration).toContain("complete_creative_editor_save");
    expect(migration).toContain("select_creative_editor_version");
  });
});

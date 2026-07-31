import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  new URL(
    "../../supabase/migrations/202607310001_fix_business_research_tenant_triggers.sql",
    import.meta.url,
  ),
  "utf8",
);

describe("business research tenant trigger repair", () => {
  it("uses a source-specific trigger function for source-only fields", () => {
    expect(migration).toContain("business_source_record_tenant_check");
    expect(migration).toContain("new.discovered_by_run_id");
    expect(migration).toContain(
      "execute function public.business_source_record_tenant_check()",
    );
  });

  it("keeps the research-run trigger independent of source fields", () => {
    const runFunction = migration.slice(
      migration.indexOf("business_research_run_tenant_check"),
      migration.indexOf("business_source_record_tenant_check"),
    );
    expect(runFunction).not.toContain("discovered_by_run_id");
  });
});

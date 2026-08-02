import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/202608010003_creative_source_selections.sql",
  "utf8",
);
const persistence = readFileSync(
  "lib/creatives/sources/persistence.ts",
  "utf8",
);
const readModel = readFileSync(
  "lib/creatives/sources/admin-read-model.ts",
  "utf8",
);
const generation = readFileSync("lib/creatives/generation-service.ts", "utf8");

describe("creative source audit persistence", () => {
  it("creates tenant-protected source selection records and lookup indexes", () => {
    expect(migration).toContain(
      "create table public.creative_source_selections",
    );
    for (const field of [
      "creative_strategy_id",
      "requested_creative_format",
      "resolved_creative_format",
      "candidate_score",
      "score_breakdown",
      "selection_reason",
      "rejection_reason",
      "fallback_applied",
      "provider_model",
      "slideshow_slide_id",
    ])
      expect(migration).toContain(field);
    expect(migration).toContain("creative_source_selection_tenant_check");
    expect(migration).toContain(
      "alter table public.creative_source_selections enable row level security",
    );
    expect(migration).toContain("creative_source_selections_selected_idx");
  });

  it("retains bounded alternatives and important policy rejections", () => {
    expect(persistence).toContain("CREATIVE_SOURCE_AUDIT_CANDIDATE_LIMIT");
    expect(persistence).toContain("auditCandidateLimit()");
    expect(persistence).toContain("importantRejectionReasons");
    expect(persistence).toContain('"evidence_requirement_not_met"');
    expect(persistence).toContain('"policy_rejected"');
    expect(persistence).toContain("scoreCreativeSource(candidate)");
  });

  it("persists provider provenance from the main production path", () => {
    expect(generation).toContain("persistCreativeSourceResolution({");
    expect(generation).toContain("provider: imageProvider");
    expect(generation).toContain("providerModel: imageModel");
    expect(generation).toContain("isCreativeSourceAuditEnabled()");
  });

  it("records an early AI fallback instead of leaving it outside the audit trail", () => {
    expect(generation).toContain("earlyFallbackResolution");
    expect(generation).toContain("no_eligible_relevant_approved_asset");
    expect(generation).toContain("rejectedAssetReasonCodes");
    expect(generation).toContain(
      'fallbackReason: "preferred_asset_unavailable"',
    );
  });

  it("provides an admin-oriented grouped diagnostic read model", () => {
    expect(readModel).toContain("getCreativeSourceDiagnostics");
    expect(readModel).toContain('from("creative_source_selections")');
    expect(readModel).toContain("alternatives:");
    expect(readModel).toContain("fallbackApplied");
  });
});

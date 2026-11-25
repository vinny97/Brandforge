import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/202608010005_creative_history.sql",
  "utf8",
);
const history = readFileSync("lib/creatives/history.ts", "utf8");
const planner = readFileSync("lib/content/autopilot-planner.ts", "utf8");
const generation = readFileSync("lib/creatives/generation-service.ts", "utf8");

describe("creative history and plan-level variety production wiring", () => {
  it("stores cross-pipeline variety dimensions with tenant protection", () => {
    expect(migration).toContain("create table public.creative_history");
    expect(migration).toContain("platform_output_format text not null");
    expect(migration).toContain("slide_source_mix jsonb");
    expect(migration).toContain("creative_history_tenant_guard");
    expect(migration).toContain("enable row level security");
    expect(history).toContain(".upsert(");
    expect(history).toContain('{ onConflict: "post_id" }');
  });

  it("assigns the whole plan before generating its individual posts", () => {
    expect(planner).toContain("assignPlanVariety({");
    expect(planner).toContain("validateCreativeMix(varietyAssignments)");
    expect(planner).toContain("Creative variety assignment: format=");
    expect(planner.indexOf("assignPlanVariety({")).toBeLessThan(
      planner.indexOf("for (let index = 0; index < missing; index += 1)"),
    );
  });

  it("enforces the assigned strategy and records the finished post", () => {
    expect(generation).toContain("creativeVarietyAssignmentFromInstructions");
    expect(generation).toContain(
      "The weekly plan assigned ${varietyAssignment.creativeFormat}",
    );
    expect(generation).toContain("await persistCreativeHistory({");
    expect(generation).toContain("postId: socialPostId");
    expect(generation).toContain(
      '.select("source_image_asset_id,generation_metadata")',
    );
    expect(generation).toContain("productionRecentTemplateIds");
    expect(generation).toContain(".concat(productionRecentTemplateIds)");
  });
});

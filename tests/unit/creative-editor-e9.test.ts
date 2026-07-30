import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import {
  creativeEditorEventSchema,
  creativeEditorEventTypes,
} from "@/lib/creative-editor/observability";

describe("E9 editor testing and rollout controls", () => {
  it("allows only privacy-safe editor telemetry fields", () => {
    expect(creativeEditorEventTypes).toContain("creative_editor_opened");
    expect(creativeEditorEventTypes).toContain("localized_edit_failed");
    expect(
      creativeEditorEventSchema.safeParse({
        eventType: "creative_layer_selected",
        workspaceId: "90000000-0000-4000-8000-000000000001",
        metadata: { layerRole: "HEADLINE", durationMs: 20 },
      }).success,
    ).toBe(true);
    expect(
      creativeEditorEventSchema.safeParse({
        eventType: "creative_layer_selected",
        workspaceId: "90000000-0000-4000-8000-000000000001",
        metadata: { prompt: "private instruction" },
      }).success,
    ).toBe(false);
    expect(
      creativeEditorEventSchema.safeParse({
        eventType: "creative_editor_opened",
        workspaceId: "90000000-0000-4000-8000-000000000001",
        documentId: "90000000-0000-4000-8000-000000000002",
        metadata: {},
      }).success,
    ).toBe(false);
  });

  it("creates durable internal test runs and explicit qualification states", () => {
    const migration = readFileSync(
      path.join(
        process.cwd(),
        "supabase/migrations/202607300017_creative_editor_testing_rollout.sql",
      ),
      "utf8",
    );
    expect(migration).toContain("creative_editor_template_qualifications");
    expect(migration).toContain("NOT_STARTED");
    expect(migration).toContain("creative_editor_test_runs");
    expect(migration).toContain("creative_editor_events");
    const hardening = readFileSync(
      path.join(
        process.cwd(),
        "supabase/migrations/202607300018_creative_editor_tenant_hardening.sql",
      ),
      "utf8",
    );
    expect(hardening).toContain("creative_editor_test_run_version_mismatch");
  });

  it("keeps testing and qualification restricted to internal workspaces", () => {
    const actions = readFileSync("app/actions/internal-testing.ts", "utf8");
    const page = readFileSync(
      "app/admin/testing/[testWorkspaceId]/editor/page.tsx",
      "utf8",
    );
    expect(actions).toContain("requireInternalTestWorkspaceAccess");
    expect(actions).toContain("updateCreativeEditorTemplateQualification");
    expect(page).toContain("Creative Editor testing");
    expect(page).toContain("Record outcome");
  });

  it("preserves independent rollback flags and the existing inspector", () => {
    const flags = readFileSync("lib/config/features.ts", "utf8");
    const projectPage = readFileSync(
      "app/app/projects/[projectId]/page.tsx",
      "utf8",
    );
    expect(flags).toContain("isCreativeEditorEnabled");
    expect(flags).toContain("isCreativeEditorAiChatEnabled");
    expect(flags).toContain("isCreativeEditorLocalizedImageEditEnabled");
    expect(projectPage).toContain("ProjectInspector");
  });
});

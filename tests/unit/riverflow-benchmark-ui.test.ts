import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const action = readFileSync("app/actions/riverflow-benchmark.ts", "utf8");
const page = readFileSync(
  "app/admin/testing/[testWorkspaceId]/riverflow/page.tsx",
  "utf8",
);
const form = readFileSync(
  "components/internal-testing/riverflow-benchmark-form.tsx",
  "utf8",
);
const workspacePage = readFileSync(
  "app/admin/testing/[testWorkspaceId]/page.tsx",
  "utf8",
);
const reviewAction = readFileSync("app/actions/internal-testing.ts", "utf8");
const migration = readFileSync(
  "supabase/migrations/202607290003_riverflow_benchmark_ui.sql",
  "utf8",
);

describe("Riverflow Admin Testing Centre benchmark surface", () => {
  it("requires an approved admin and writable registered test workspace", () => {
    expect(action).toContain("await requireUser()");
    expect(action).toContain("requireInternalTestWorkspaceAccess(");
    expect(action).toContain("{ write: true }");
    expect(action).toContain('testWorkspace.status !== "ACTIVE"');
    expect(action).toContain('session.session_type !== "RIVERFLOW_BENCHMARK"');
  });

  it("keeps session, workspace, brand and generation reads tenant-scoped", () => {
    expect(action).toContain(
      '.eq("internal_test_workspace_id", input.internalTestWorkspaceId)',
    );
    expect(
      action.match(/\.eq\("internal_test_session_id", input\.sessionId\)/g)
        ?.length,
    ).toBeGreaterThanOrEqual(2);
    expect(action).toContain(
      "session.workspace_id !== testWorkspace.workspace_id",
    );
    expect(action).toContain("session.brand_id !== testWorkspace.brand_id");
    expect(action).toContain('.eq("workspace_id", input.workspaceId)');
    expect(action).toContain('.eq("brand_id", input.brandId)');
    expect(page).toContain(
      '.eq("internal_test_workspace_id", testWorkspaceId)',
    );
    expect(page).toContain('.eq("workspace_id", testWorkspace.workspace_id)');
    expect(page).toContain('.eq("brand_id", testWorkspace.brand_id)');
  });

  it("uses the four-model Riverflow allowlist and runtime capabilities", () => {
    expect(action).toContain("requireRiverflowModel(");
    expect(page).toContain("RIVERFLOW_MODELS.map");
    expect(page).toContain("provider.getCapabilities(model)");
    expect(form).toContain("selectedCapability.resolutions");
    expect(form).toContain("selectedCapability.aspectRatios");
    expect(form).toContain("Generate one candidate");
  });

  it("only accepts approved ready-to-use same-brand references", () => {
    expect(action).toContain('asset.approval_status !== "APPROVED"');
    expect(action).toContain('asset.eligibility_status !== "READY_TO_USE"');
    expect(action).toContain("asset.do_not_use");
    expect(action).toContain("REFERENCE_ASSET_CROSS_TENANT");
    expect(action).toContain("AI_IMAGE_REFERENCE_ROLES");
    expect(page).toContain('.eq("approval_status", "APPROVED")');
    expect(page).toContain('.eq("eligibility_status", "READY_TO_USE")');
    expect(page).toContain('.eq("do_not_use", false)');
  });

  it("supports all approved reference roles in the selector", () => {
    for (const role of [
      "AUTHENTIC_PRODUCT",
      "LOGO",
      "SCREENSHOT",
      "LIFESTYLE_IMAGE",
      "BRAND_REFERENCE",
      "SUPPORTING_IMAGE",
    ]) {
      expect(form).toContain(role);
    }
  });

  it("creates one persistent attempt and submits one Riverflow candidate", () => {
    expect(action).toContain('.from("internal_test_attempts")');
    expect(action).toContain('renderer_version: "riverflow-benchmark-f4"');
    expect(action).toContain("riverflow_request_token");
    expect(action).toContain("createRiverflowGeneration(");
    expect(action).toContain("candidateCount: 1");
    expect(action).toContain("candidateIndex: 0");
    expect(migration).toContain("internal_test_attempts_riverflow_token_idx");
  });

  it("shows live queue, job, completion and failure state", () => {
    expect(page).toContain("activeGenerationStatuses");
    expect(page).toContain("<GenerationRefresh");
    expect(page).toContain("generation.jobStatus");
    expect(page).toContain("generation.failureCode");
    expect(page).toContain("generation.safeFailureMessage");
    expect(page).toContain("generation.warnings");
  });

  it("uses short-lived, non-persisted signed previews", () => {
    expect(page).toContain("createSignedUrl(asset.storage_path, 300)");
    expect(
      page.match(/createSignedUrl\(asset\.storage_path, 300\)/g),
    ).toHaveLength(2);
    expect(page).toContain("previewUrl:");
    expect(migration).not.toContain("signed_url");
    expect(action).not.toContain("signedUrl");
  });

  it("displays model, resolution, duration, cost and references", () => {
    expect(page).toContain("modelLabels[generation.model");
    expect(page).toContain("generation.resolution");
    expect(page).toContain("durationLabel(");
    expect(page).toContain("Actual provider cost");
    expect(page).toContain("actual_provider_cost");
    expect(page).toContain("References used");
  });

  it("persists outcomes and notes and offers side-by-side comparison", () => {
    expect(page).toContain(
      "updateInternalAttemptReview.bind(null, attempt.id)",
    );
    for (const outcome of ["PREFERRED", "USABLE", "NEEDS_WORK", "UNUSABLE"]) {
      expect(page).toContain(outcome);
    }
    expect(reviewAction).toContain("internal_outcome:");
    expect(reviewAction).toContain("internal_notes:");
    expect(page).toContain("query.compare");
    expect(page).toContain('name="compare"');
    expect(page).toContain("Side-by-side comparison");
    expect(page).toContain("grid-cols-2");
  });

  it("adds the benchmark to each existing test workspace", () => {
    expect(workspacePage).toContain("Riverflow benchmark");
    expect(workspacePage).toContain(
      "`/app/testing/${testWorkspaceId}/riverflow`",
    );
    expect(workspacePage).toContain(
      'session.session_type === "RIVERFLOW_BENCHMARK"',
    );
  });

  it("does not debit customer credits or create publishing records", () => {
    expect(action).toContain("simulated_credit_estimate: 0");
    for (const forbidden of [
      "debitCredit",
      "consumeCredit",
      '.from("posts")',
      '.from("campaigns")',
      '.from("calendar',
      '.from("publishing',
      "publishPost",
    ]) {
      expect(action).not.toContain(forbidden);
    }
    expect(form).toContain("publishing");
    expect(form).toContain("no customer credits");
  });

  it("does not log raw prompts, provider responses, keys or signed URLs", () => {
    expect(action).not.toMatch(/console\.(log|error|warn)/);
    expect(action).not.toContain("OPENROUTER_API_KEY");
    expect(action).not.toContain("rawProvider");
    expect(action).not.toContain("signedUrl");
  });
});

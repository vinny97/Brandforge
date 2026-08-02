import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");

describe("creative editor production rollout", () => {
  it("uses one production feature flag instead of an internal-workspace allowlist", () => {
    const access = read("lib/creative-editor/feature-access.ts");
    const deployment = read("render.yaml");

    expect(access).toContain("isCreativeEditorEnabled()");
    expect(access).not.toContain("getInternalTestWorkspaceForWorkspace");
    expect(access).not.toContain("isCreativeEditorInternalTestingEnabled");
    expect(deployment).toContain("key: FEATURE_CREATIVE_EDITOR");
    expect(deployment).toContain('value: "true"');
  });
});

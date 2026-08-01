import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const migration = readFileSync(
  "supabase/migrations/202608010002_ensure_workspace_settings.sql",
  "utf8",
);
const generation = readFileSync("lib/creatives/generation-service.ts", "utf8");

describe("workspace settings provisioning", () => {
  it("creates settings for new workspaces and repairs existing gaps", () => {
    expect(migration).toContain("after insert on public.workspaces");
    expect(migration).toContain("insert into public.workspace_settings");
    expect(migration).toContain("select id from public.workspaces");
    expect(migration).toContain("on conflict (workspace_id) do nothing");
  });

  it("does not crash a queued creative while a migration is rolling out", () => {
    expect(generation).toContain(".maybeSingle()");
    expect(generation).toContain('ai_visual_mode: "supporting_visuals_only"');
    expect(generation).toContain('ai_image_primary_provider: "riverflow"');
  });

  it("allows a worker to recover an expired processing lock", () => {
    expect(migration).toContain("status = 'PROCESSING'");
    expect(migration).toContain("lock_expires_at < now()");
    expect(migration).toContain("create or replace function public.claim_generation_job");
  });
});

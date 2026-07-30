import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const service = readFileSync("lib/quick-create/planning-service.ts", "utf8");
const migration = readFileSync(
  "supabase/migrations/202607290012_quick_create_proposals.sql",
  "utf8",
);
const action = readFileSync("app/actions/quick-create.ts", "utf8");
const dialog = readFileSync(
  "components/quick-create/quick-create-dialog.tsx",
  "utf8",
);

describe("Quick Create Q3 planning", () => {
  it("uses real brand intelligence, asset policy and qualified templates", () => {
    expect(service).toContain("createCreativeProviders()");
    expect(service).toContain("new BrandService");
    expect(service).toContain("new AssetSelectionService()");
    expect(service).toContain("qualifyTemplateDefinitions");
    expect(service).toContain("selectTemplate");
  });

  it("does not reserve or finalize generation credits during planning", () => {
    expect(service).toContain('creditCost("SINGLE_IMAGE_POST")');
    expect(service).not.toContain("reserveCredits");
    expect(service).not.toContain("finalizeCredits");
    expect(service).not.toContain("reverseCredits");
  });

  it("persists workspace-scoped proposals with RLS and a short expiry", () => {
    expect(migration).toContain("create table public.quick_create_proposals");
    expect(migration).toContain("workspace_id uuid not null");
    expect(migration).toContain("creative_brief jsonb not null");
    expect(migration).toContain("interval '24 hours'");
    expect(migration).toContain(
      "alter table public.quick_create_proposals enable row level security",
    );
    expect(migration).toContain("quick_create_proposals_write_editor");
  });

  it("validates the active workspace before creating a proposal", () => {
    expect(action).toContain("isQuickCreateProposalEnabled");
    expect(action).toContain("membership.workspace_id !== input.workspaceId");
    expect(action).toContain("createQuickCreateProposal");
  });

  it("shows real planning, proposal and credit states without provider details", () => {
    expect(dialog).toContain("Understanding your goal");
    expect(dialog).toContain("BrandForge recommends");
    expect(dialog).toContain("estimatedCredits");
    expect(dialog).toContain("No generation credits are being used yet.");
    expect(dialog).not.toContain("OpenAI");
    expect(dialog).not.toContain("Riverflow");
  });
});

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
const provider = readFileSync(
  "components/quick-create/quick-create-provider.tsx",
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

  it("creates in one action and provides platform-accurate preview mockups", () => {
    expect(dialog).toContain("InstagramPostMockup");
    expect(dialog).toContain("FacebookPostMockup");
    expect(dialog).toContain("TikTokPostMockup");
    expect(dialog).toContain("TwitterPostMockup");
    expect(dialog).toContain("Preview on");
    expect(dialog).toContain("Mockup only");
    expect(dialog).toContain("Creating your post…");
    expect(dialog).toContain("Generate post");
    expect(dialog).toContain("Compare 3 concepts");
    expect(dialog).toContain("BrandForge recommends");
    expect(dialog).toContain("estimatedCredits");
    expect(dialog).toContain("ConceptPreviewCards");
    expect(dialog).not.toContain("Understanding your goal");
    expect(dialog).not.toContain("No generation credits are being used yet.");
    expect(dialog).not.toContain("OpenAI");
    expect(dialog).not.toContain("Riverflow");

    const createPost = provider.indexOf("const createPost = useCallback");
    const plan = provider.indexOf("planQuickCreate({", createPost);
    const generate = provider.indexOf(
      "confirmQuickCreateGeneration(proposal.id)",
      createPost,
    );
    const compareThree = provider.indexOf("compareThreeConcepts", createPost);
    expect(createPost).toBeGreaterThan(-1);
    expect(plan).toBeGreaterThan(createPost);
    expect(generate).toBeGreaterThan(plan);
    expect(compareThree).toBeGreaterThan(createPost);
  });
});

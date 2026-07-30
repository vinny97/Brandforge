import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import {
  createCreativeEditorLaunchHref,
  creativeEditorLaunchContextSchema,
  safeCreativeEditorReturnPath,
} from "@/lib/creative-editor/launch-context";

function source(path: string) {
  return readFileSync(path, "utf8");
}

describe("E8 editor product integration", () => {
  const ids = {
    project: "80000000-0000-4000-8000-000000000001",
    version: "80000000-0000-4000-8000-000000000002",
    post: "80000000-0000-4000-8000-000000000003",
    item: "80000000-0000-4000-8000-000000000004",
  };

  it("builds a bounded launch context and refuses unsafe return paths", () => {
    const context = {
      source: "CALENDAR" as const,
      projectId: ids.project,
      creativeVersionId: ids.version,
      postId: ids.post,
      returnPath: "/app/calendar?month=2026-07",
    };
    expect(creativeEditorLaunchContextSchema.safeParse(context).success).toBe(
      true,
    );
    expect(createCreativeEditorLaunchHref(context)).toContain(
      "source=CALENDAR",
    );
    expect(
      safeCreativeEditorReturnPath(
        "https://outside.example",
        "/app/projects/x",
      ),
    ).toBe("/app/projects/x");
    expect(
      creativeEditorLaunchContextSchema.safeParse({
        ...context,
        source: "CAMPAIGN",
        postId: undefined,
      }).success,
    ).toBe(false);
  });

  it("uses the same editor from product entry points", () => {
    for (const path of [
      "components/quick-create/quick-create-dialog.tsx",
      "app/app/projects/[projectId]/page.tsx",
      "app/app/calendar/page.tsx",
      "app/app/library/page.tsx",
      "app/app/campaigns/[campaignId]/page.tsx",
    ])
      expect(source(path)).toContain("createCreativeEditorLaunchHref");
  });

  it("validates post and Campaign ownership server-side before launch", () => {
    const page = source("app/app/projects/[projectId]/editor/page.tsx");
    expect(page).toContain('from("social_posts")');
    expect(page).toContain('from("campaign_items")');
    expect(page).toContain('eq("workspace_id", result.payload.workspaceId)');
  });

  it("keeps scheduled posts pinned until explicit replacement and invalidates approval", () => {
    const selection = source(
      "supabase/migrations/202607290015_creative_editor_immutable_save.sql",
    );
    expect(selection).toContain("p_action <> 'REPLACE_POST'");
    expect(selection).toContain("set version_id = p_version_id");
    expect(selection).toContain("'NEEDS_APPROVAL'::public.social_post_status");
    expect(selection).toContain("campaign_execution_slots");
  });

  it("requires an explicit confirmation before replacing a post version", () => {
    const shell = source(
      "components/creative-editor/creative-editor-shell.tsx",
    );
    expect(shell).toContain("window.confirm(");
    expect(shell).toContain('action: launchContext?.postId ? "REPLACE_POST"');
    expect(shell).toContain("Scheduled post still uses Version");
  });
});

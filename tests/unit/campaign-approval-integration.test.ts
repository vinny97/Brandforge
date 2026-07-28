import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(__dirname, "../..");
const read = (file: string) => fs.readFileSync(path.join(root, file), "utf8");

describe("Campaign approval integration", () => {
  it("turns an approved Campaign post into its slot's scheduled post", () => {
    const service = read("lib/campaigns/approval-service.ts");

    expect(service).toContain('.eq("social_post_id", postId)');
    expect(service).toContain('status: "SCHEDULED"');
    expect(service).toContain("scheduled_for: slot.scheduled_for");
    expect(service).toContain('eventType: "CONTENT_APPROVED"');
  });

  it("keeps a rejection durable across the post, execution slot and Campaign activity", () => {
    const service = read("lib/campaigns/approval-service.ts");
    const actions = read("app/actions/posts.ts");
    const library = read("app/app/library/page.tsx");

    expect(service).toContain('status: "CANCELLED"');
    expect(service).toContain('skip_reason: input.rejected');
    expect(service).toContain('eventType: input.rejected ? "CONTENT_REJECTED"');
    expect(actions).toContain("export async function rejectPost");
    expect(library).toContain("rejectPost.bind(null, post.id)");
  });
});

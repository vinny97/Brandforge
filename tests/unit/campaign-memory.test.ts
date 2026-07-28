import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  campaignMemoryFingerprint,
  reviewMemoryProjection,
} from "@/lib/campaigns/memory-contract";

const migration = readFileSync(
  new URL(
    "../../supabase/migrations/202607280009_campaign_memory.sql",
    import.meta.url,
  ),
  "utf8",
);
const service = readFileSync(
  new URL("../../lib/campaigns/memory.ts", import.meta.url),
  "utf8",
);

describe("Campaign memory", () => {
  it("keeps one compact, channel-scoped review signal per outcome", () => {
    expect(
      campaignMemoryFingerprint({
        memoryType: "REVIEW_APPROVAL",
        campaignChannelId: "channel-1",
      }),
    ).toBe("review_approval:channel-1");
    expect(
      reviewMemoryProjection({
        outcome: "REJECTED",
        campaignChannelId: "channel-1",
        socialPostId: "post-1",
        executionSlotId: "slot-1",
        scheduledFor: "2026-08-01T10:00:00.000Z",
      }),
    ).toMatchObject({
      memoryType: "REVIEW_REJECTION",
      fingerprint: "review_rejection:channel-1",
      value: { outcome: "REJECTED" },
    });
  });

  it("uses an additive, scoped, expiring projection table", () => {
    expect(migration).toContain("create table if not exists public.campaign_memory");
    expect(migration).toContain("unique (campaign_id, memory_type, fingerprint)");
    expect(migration).toContain("source_activity_event_id");
    expect(migration).toContain("campaign_memory_select_member");
    expect(service).toContain('onConflict: "campaign_id,memory_type,fingerprint"');
    expect(service).toContain("expires_at");
  });
});

import { describe, expect, it } from "vitest";
import type { WorkspacePost } from "@/lib/content/post-query";
import {
  heroPriority,
  nextAutopilotSlot,
  relativeDayLabel,
  timelineDateKeys,
  timelineStatus,
  type MissionSettings,
} from "@/lib/dashboard/mission-control";

const post = (status: WorkspacePost["status"]) => ({ status }) as WorkspacePost;

describe("Mission Control priority", () => {
  it("always puts approvals ahead of every other dashboard concern", () => {
    expect(
      heroPriority({
        approvals: 2,
        hasConnectedSocialAccount: false,
        hasScheduledPost: false,
        hasContent: false,
      }),
    ).toBe("approval");
  });

  it("falls through to connection, schedule, queue, then healthy", () => {
    expect(
      heroPriority({
        approvals: 0,
        hasConnectedSocialAccount: false,
        hasScheduledPost: true,
        hasContent: true,
      }),
    ).toBe("connection");
    expect(
      heroPriority({
        approvals: 0,
        hasConnectedSocialAccount: true,
        hasScheduledPost: false,
        hasContent: true,
      }),
    ).toBe("schedule");
    expect(
      heroPriority({
        approvals: 0,
        hasConnectedSocialAccount: true,
        hasScheduledPost: true,
        hasContent: false,
      }),
    ).toBe("queue");
    expect(
      heroPriority({
        approvals: 0,
        hasConnectedSocialAccount: true,
        hasScheduledPost: true,
        hasContent: true,
      }),
    ).toBe("healthy");
  });
});

describe("Mission Control timeline", () => {
  it("uses a single highest-priority status for each day", () => {
    expect(timelineStatus([post("NEEDS_APPROVAL"), post("SCHEDULED")])).toBe(
      "scheduled",
    );
    expect(timelineStatus([post("PUBLISHED"), post("SCHEDULED")])).toBe(
      "published",
    );
    expect(timelineStatus([])).toBe("empty");
  });

  it("creates a seven-day local timeline and formats dates in the workspace timezone", () => {
    const days = timelineDateKeys("Europe/London");
    expect(days).toHaveLength(7);
    expect(new Date(`${days[6]}T12:00:00Z`).getTime()).toBe(
      new Date(`${days[0]}T12:00:00Z`).getTime() + 6 * 24 * 60 * 60 * 1000,
    );
    expect(relativeDayLabel("2026-07-27T12:00:00Z", "Europe/London")).toContain(
      "27",
    );
  });
});

describe("Mission Control Autopilot", () => {
  it("does not claim a next generation while Autopilot is disabled", () => {
    const settings: MissionSettings = {
      autopilot_enabled: false,
      approval_required: true,
      posts_per_week: 3,
      schedule_days: [1, 3, 5],
      default_post_time: "09:00",
      timezone: "Europe/London",
    };
    expect(nextAutopilotSlot(settings, [])).toBeNull();
  });
});

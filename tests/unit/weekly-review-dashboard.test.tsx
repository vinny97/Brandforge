// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { WeeklyReviewSummary } from "@/components/mission-control/weekly-review-summary";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

vi.mock("@/lib/supabase/admin", () => ({ createSupabaseAdminClient: vi.fn() }));

async function dashboard(dates: string[]) {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-20T09:00:00Z")); // Sunday in London
  const slots = dates.map((scheduled_for) => ({
    scheduled_for,
    status: "NEEDS_APPROVAL",
    social_post_id: "post",
    brand_id: "brand",
  }));
  const query = {
    select: () => query,
    eq: () => query,
    or: () => query,
    neq: () => query,
    single: async () => ({ data: { default_timezone: "Europe/London" } }),
    order: async () => ({ data: slots }),
  };
  vi.mocked(createSupabaseAdminClient).mockReturnValue({
    from: () => query,
  } as unknown as ReturnType<typeof createSupabaseAdminClient>);
  render(await WeeklyReviewSummary({ workspaceId: "workspace" }));
}
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});
it("keeps an overdue post accessible without declaring the upcoming week ready", async () => {
  await dashboard(["2026-12-19T12:00:00Z"]);
  expect(screen.queryByText("Your week is ready")).toBeNull();
  expect(
    screen
      .getByRole("link", { name: /Review earlier posts/ })
      .getAttribute("href"),
  ).toBe("/app/weekly-review");
});
it("counts only upcoming posts in the ready total when the queue also contains overdue posts", async () => {
  await dashboard(["2026-12-19T12:00:00Z", "2026-12-21T12:00:00Z"]);
  expect(screen.getByText("Your week is ready")).toBeTruthy();
  expect(
    screen.getByText("1 post ready to review · 1 earlier post awaiting review"),
  ).toBeTruthy();
});

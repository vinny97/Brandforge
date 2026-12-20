// @vitest-environment jsdom
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, it, expect, vi } from "vitest";
import { ReviewDeck } from "@/app/app/weekly-review/review-deck";
import { reviewSlot } from "@/app/actions/weekly-review";
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh() {} }) }));
vi.mock("@/app/actions/weekly-review", () => ({
  reviewSlot: vi.fn(async () => null),
}));
const card = {
  id: "slot",
  post: "post",
  channel: "channel",
  format: "image",
  version: "shown-version",
  updated: "stamp",
  shown: "2099-01-01T12:00:00Z",
  status: "NEEDS_APPROVAL",
  caption: "Coffee today",
  tags: "#coffee",
  asset: "/photo.jpg",
  video: false,
  project: "project",
  brand: "Cafe",
  provider: "Instagram",
  campaign: "Breakfast",
  reason: "Morning coffee",
};
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
function swipe(dx: number, dy: number) {
  const image = screen.getByRole("img");
  fireEvent.touchStart(image, { touches: [{ clientX: 200, clientY: 100 }] });
  fireEvent.touchEnd(image, {
    changedTouches: [{ clientX: 200 + dx, clientY: 100 + dy }],
  });
}
describe("weekly review gestures", () => {
  it("ignores scrolling and approves the displayed revision on a horizontal right swipe", async () => {
    render(<ReviewDeck cards={[card]} zone="UTC" editable />);
    swipe(100, 150);
    expect(reviewSlot).not.toHaveBeenCalled();
    swipe(120, 5);
    await waitFor(() =>
      expect(reviewSlot).toHaveBeenCalledWith(
        expect.objectContaining({
          action: "approve",
          version: card.version,
          time: card.shown,
        }),
      ),
    );
  });
  it("requires a priced selection after a left swipe before requesting generation", async () => {
    render(<ReviewDeck cards={[card]} zone="UTC" editable />);
    swipe(-120, 10);
    expect(reviewSlot).not.toHaveBeenCalled();
    fireEvent.click(
      screen.getByRole("button", { name: /Generate replacement · 2 credits/ }),
    );
    await waitFor(() =>
      expect(reviewSlot).toHaveBeenCalledWith(
        expect.objectContaining({ action: "swap" }),
      ),
    );
  });
});

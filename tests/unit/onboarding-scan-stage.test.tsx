// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  DiscoveryList,
  type DiscoveryItem,
} from "@/components/onboarding/discovery-list";

const items: DiscoveryItem[] = [
  { id: "business", label: "Business identified", detail: "Cafe", status: "done" },
  { id: "style", label: "Brand style detected", status: "active" },
  { id: "offerings", label: "What you sell", status: "pending" },
  { id: "images", label: "Looking for useful images", status: "pending" },
];

afterEach(cleanup);

describe("onboarding discovery stage", () => {
  it("shows only the current step instead of the whole checklist", () => {
    render(<DiscoveryList items={items} />);
    expect(screen.getByText("Brand style detected")).toBeTruthy();
    expect(screen.queryByText("Business identified")).toBeNull();
    expect(screen.queryByText("What you sell")).toBeNull();
    expect(screen.getByText(/Step 2 of 4/)).toBeTruthy();
  });

  it("keeps one focused card when every step is done", () => {
    render(
      <DiscoveryList
        items={items.map((item) => ({ ...item, status: "done" }))}
      />,
    );
    expect(screen.getByText("Looking for useful images")).toBeTruthy();
    expect(screen.queryByText("Business identified")).toBeNull();
    expect(screen.getByText(/4 found/)).toBeTruthy();
  });
});

// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import {
  DiscoveryList,
  type DiscoveryItem,
} from "@/components/onboarding/discovery-list";

const items: DiscoveryItem[] = [
  { id: "style", label: "Brand style detected", status: "active" },
  { id: "business", label: "Business identified", detail: "Cafe", status: "pending" },
  { id: "offerings", label: "What you sell", status: "pending" },
  { id: "images", label: "Looking for useful images", status: "pending" },
];

afterEach(cleanup);

describe("onboarding discovery stage", () => {
  it("shows only the current full-screen chapter with zero step counters", () => {
    render(<DiscoveryList items={items} />);
    expect(screen.getByText("Finding your brand style…")).toBeTruthy();
    expect(screen.queryByText(/Step \d of 4/)).toBeNull();
    expect(screen.queryByText("Getting to know your business…")).toBeNull();
  });

  it("reveals the real brand style swatches once found", () => {
    render(
      <DiscoveryList
        items={items.map((item) =>
          item.id === "style" ? { ...item, status: "done" } : item,
        )}
        editorialData={{
          colours: ["#18181B", "#EA5837"],
        }}
      />,
    );
    expect(screen.getByText("Brand style found")).toBeTruthy();
    expect(screen.getByText("#18181B")).toBeTruthy();
    expect(screen.getByText("#EA5837")).toBeTruthy();
  });

  it("keeps one focused moment when every chapter is done", () => {
    render(
      <DiscoveryList
        items={items.map((item) => ({ ...item, status: "done" }))}
        editorialData={{ imageCount: 12 }}
      />,
    );
    expect(screen.getByText("12 photos ready for your posts")).toBeTruthy();
    expect(screen.queryByText("Brand style found")).toBeNull();
  });
});

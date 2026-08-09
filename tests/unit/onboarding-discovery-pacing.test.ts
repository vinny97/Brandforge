import { describe, expect, it } from "vitest";
import { paceDiscoveries } from "@/components/onboarding/fast-scan-progress";
import type { DiscoveryItem } from "@/components/onboarding/discovery-list";

const completedDiscoveries: DiscoveryItem[] = [
  {
    id: "business",
    label: "Business identified",
    detail: "Sweet Affaire",
    status: "done",
  },
  {
    id: "style",
    label: "Brand style detected",
    detail: "Colours and look captured",
    status: "done",
  },
  { id: "offerings", label: "What you sell", detail: "Cakes", status: "done" },
  {
    id: "images",
    label: "2 useful images found",
    detail: "Ready for your photo step",
    status: "done",
  },
];

describe("onboarding discovery pacing", () => {
  it("reveals backend discoveries one at a time", () => {
    expect(paceDiscoveries(completedDiscoveries, 0)).toMatchObject([
      { id: "business", status: "active" },
      { id: "style", status: "pending", detail: undefined },
      { id: "offerings", status: "pending", detail: undefined },
      { id: "images", status: "pending", detail: undefined },
    ]);

    expect(paceDiscoveries(completedDiscoveries, 1)).toMatchObject([
      { id: "business", status: "done" },
      { id: "style", status: "active" },
      { id: "offerings", status: "pending", detail: undefined },
      { id: "images", status: "pending", detail: undefined },
    ]);
  });
});

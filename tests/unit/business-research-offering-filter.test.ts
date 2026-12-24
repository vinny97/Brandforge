import { describe, expect, it } from "vitest";
import {
  deterministicBusinessDescription,
  meaningfulOfferingCandidates,
} from "@/lib/business-research/synthesis";

describe("business-research offering & description filter", () => {
  it("strips review headings, awards headings, and table-booking CTAs from offerings", () => {
    const raw = [
      "Dining",
      "Flame-grilled Lamb Skewers",
      "Mixed Mezze Platter",
      "Recognition Awards",
      "Reserve Your Table Today",
      "Signature Dessert",
      "Takeaway",
      "What Our Customers Say",
    ];

    const filtered = meaningfulOfferingCandidates(raw);

    expect(filtered).toEqual([
      "Dining",
      "Flame-grilled Lamb Skewers",
      "Mixed Mezze Platter",
      "Signature Dessert",
      "Takeaway",
    ]);
    expect(filtered).not.toContain("Recognition Awards");
    expect(filtered).not.toContain("Reserve Your Table Today");
    expect(filtered).not.toContain("What Our Customers Say");
  });

  it("writes a natural city name and only real offerings in deterministicBusinessDescription", () => {
    const desc = deterministicBusinessDescription({
      name: "Grand Sultan",
      category: "Restaurant",
      location:
        "12th Street, 15 Savoy Crescent, Theatre District, Milton Keynes MK9 3PU",
      products: [
        "Recognition Awards",
        "What Our Customers Say",
        "Reserve Your Table Today",
        "Flame-grilled Lamb Skewers",
        "Mixed Mezze Platter",
      ],
      services: [],
    });

    expect(desc).toBe(
      "Grand Sultan is a restaurant in Milton Keynes, known for flame-grilled lamb skewers and mixed mezze platter.",
    );
  });

  it("strips Wix placeholder products, markdown link fragments, and All Products nav labels", () => {
    const raw = [
      "All Products",
      "I'm a product",
      "Live Music",
      "Quiz",
      "Winter Garden",
      "i-m-a-product-1) [I'm a product\\ \\ Price£20",
      "i-m-a-product-2) [I'm a product\\ \\ Price£10",
    ];
    expect(meaningfulOfferingCandidates(raw)).toEqual([
      "Live Music",
      "Quiz",
      "Winter Garden",
    ]);
  });
});

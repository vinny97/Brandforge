import { describe, expect, it } from "vitest";

import {
  categoryForPatternFamily,
  PATTERN_VARIATION_ANGLES,
  variationInstruction,
} from "@/lib/creative-intelligence/pattern-templates";

describe("pattern template mapping", () => {
  it("maps pattern families to template categories", () => {
    expect(categoryForPatternFamily("NUMBERED_EDUCATIONAL")).toBe("LIST");
    expect(categoryForPatternFamily("TESTIMONIAL_PROOF")).toBe("TESTIMONIAL");
    expect(categoryForPatternFamily("OFFER_ANNOUNCEMENT")).toBe("OFFER");
    expect(categoryForPatternFamily(null)).toBe("EDUCATIONAL_TIP");
  });

  it("provides three distinct variation angles", () => {
    expect(PATTERN_VARIATION_ANGLES).toHaveLength(3);
    expect(variationInstruction("education")).toMatch(/education/i);
    expect(variationInstruction("problem_solution")).toMatch(/problem/i);
    expect(variationInstruction("proof_or_offer")).toMatch(/proof|offer/i);
  });
});

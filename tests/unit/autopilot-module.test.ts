import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

function source(path: string) {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

describe("Autopilot workspace module", () => {
  it("places Autopilot second and Calendar third in navigation", () => {
    const product = source("../../lib/config/product.ts");
    const home = product.indexOf('label: "Home"');
    const autopilot = product.indexOf('label: "Autopilot"');
    const calendar = product.indexOf('label: "Calendar"');

    expect(home).toBeGreaterThan(-1);
    expect(autopilot).toBeGreaterThan(home);
    expect(calendar).toBeGreaterThan(autopilot);
    expect(product).not.toContain('label: "Create"');
  });

  it("keeps manual creation available and routes Autopilot to its control center", () => {
    const shell = source("../../components/brandforge/app-shell.tsx");
    const autopilot = source("../../app/app/autopilot/page.tsx");

    expect(shell).toContain('"/app/create"');
    expect(shell).toContain("Create post");
    expect(autopilot).toContain("Turn on Autopilot");
    expect(autopilot).toContain("Edit Weekly Plan");
  });

  it("uses persisted brand plans, activity and platform variants", () => {
    const autopilot = source("../../app/app/autopilot/page.tsx");
    const planner = source("../../lib/content/autopilot-planner.ts");
    const setup = source("../../app/app/autopilot/setup/page.tsx");
    const migration = source(
      "../../supabase/migrations/202607270003_autopilot_plans.sql",
    );

    expect(setup).toContain("Step {step} of 5");
    expect(setup).toContain("Review your Weekly Plan");
    expect(autopilot).toContain("Activity");
    expect(planner).toContain("createContentSet");
    expect(planner).toContain("AUTOPILOT_VARIANT");
    expect(migration).toContain("autopilot_plans");
    expect(migration).toContain("autopilot_content_variants");
  });
});

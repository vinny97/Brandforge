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

  it("keeps manual creation available from Create post actions", () => {
    const shell = source("../../components/brandforge/app-shell.tsx");
    const autopilot = source("../../app/app/autopilot/page.tsx");

    expect(shell).toContain('"/app/create"');
    expect(shell).toContain("Create post");
    expect(autopilot).toContain('href="/app/create"');
  });

  it("shows automation cards, posts, workflow metrics and four channels", () => {
    const autopilot = source("../../app/app/autopilot/page.tsx");

    expect(autopilot).toContain("Automation overview");
    expect(autopilot).toContain("Created posts");
    expect(autopilot).toContain("Engagement analytics");
    for (const icon of ["SiInstagram", "SiTiktok", "SiX", "SiYoutube"]) {
      expect(autopilot).toContain(icon);
    }
  });
});

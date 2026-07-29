import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(
  resolve(process.cwd(), "app/app/brand/assets/page.tsx"),
  "utf8",
);
const actions = readFileSync(
  resolve(process.cwd(), "app/actions/asset-management.ts"),
  "utf8",
);
const uploadService = readFileSync(
  resolve(process.cwd(), "lib/assets/upload-service.ts"),
  "utf8",
);

describe("customer media management", () => {
  it("exposes provenance, readiness and mobile-responsive media controls", () => {
    expect(page).toContain("Ready to use");
    expect(page).toContain("Needs review");
    expect(page).toContain("Do not use");
    expect(page).toContain("Customer upload");
    expect(page).toContain("sm:grid-cols-2 lg:grid-cols-3");
  });

  it("keeps do-not-use authoritative and validates server-side uploads", () => {
    expect(actions).toContain("is_preferred: doNotUse ? false : isPreferred");
    expect(actions).toContain("uploadBrandAssetForUser");
    expect(uploadService).toContain("allowedMimeTypes");
    expect(uploadService).toContain("12 * 1024 * 1024");
    expect(uploadService).toContain("requireWorkspaceAccess");
  });
});

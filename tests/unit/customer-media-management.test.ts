import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const page = readFileSync(
  resolve(process.cwd(), "app/app/brand/assets/page.tsx"),
  "utf8",
);
const library = readFileSync(
  resolve(process.cwd(), "components/brand/brand-image-library.tsx"),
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
    expect(page).toContain("BrandImageLibrary");
    expect(library).toContain("Ready to use");
    expect(library).toContain("Needs review");
    expect(library).toContain("Do not use");
    expect(library).toContain("Customer upload");
    expect(library).toContain("sm:flex-row");
  });

  it("keeps do-not-use authoritative and validates server-side uploads", () => {
    expect(actions).toContain("is_preferred: doNotUse ? false : isPreferred");
    expect(actions).toContain("uploadBrandAssetForUser");
    expect(uploadService).toContain("allowedMimeTypes");
    expect(uploadService).toContain("12 * 1024 * 1024");
    expect(uploadService).toContain("requireWorkspaceAccess");
  });
});

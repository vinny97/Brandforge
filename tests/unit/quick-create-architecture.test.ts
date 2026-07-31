import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const shell = readFileSync("components/brandforge/app-shell.tsx", "utf8");
const provider = readFileSync(
  "components/quick-create/quick-create-provider.tsx",
  "utf8",
);
const dialog = readFileSync(
  "components/quick-create/quick-create-dialog.tsx",
  "utf8",
);
const mediaTray = readFileSync(
  "components/quick-create/quick-create-media-tray.tsx",
  "utf8",
);
const mediaAction = readFileSync("app/actions/quick-create.ts", "utf8");
const assetAction = readFileSync("app/actions/asset-management.ts", "utf8");
const uploadRoute = readFileSync(
  "app/api/quick-create/assets/route.ts",
  "utf8",
);
const exampleEnvironment = readFileSync(".env.example", "utf8");

describe("Quick Create Q1/Q2 architecture", () => {
  it("mounts one global provider and keeps the legacy create fallback", () => {
    expect(shell).toContain("<QuickCreateProvider");
    expect(shell).toContain("<QuickCreateTrigger");
    expect(shell).toContain('href={hasConfirmedBrand ? "/app/create"');
    expect(provider).not.toContain("createCreative");
  });

  it("uses accessible dialog behavior and an in-dialog media tray", () => {
    expect(dialog).toContain('role="dialog"');
    expect(dialog).toContain('aria-modal="true"');
    expect(dialog).toContain('event.key === "Escape"');
    expect(dialog).toContain("focusableSelector");
    expect(dialog).toContain("<QuickCreateMediaTray");
  });

  it("loads only policy-selected assets and reuses the shared upload service", () => {
    expect(mediaAction).toContain("new AssetSelectionService()");
    expect(mediaAction).toContain('.eq("workspace_id", parsed.workspaceId)');
    expect(mediaAction).toContain('.eq("brand_id", brand.id)');
    expect(assetAction).toContain("uploadBrandAssetForUser");
    expect(uploadRoute).toContain("uploadBrandAssetForUser");
  });

  it("supports real upload progress, cancellation and retry", () => {
    expect(mediaTray).toContain("XMLHttpRequest");
    expect(mediaTray).toContain('request.upload.addEventListener("progress"');
    expect(mediaTray).toContain(".abort()");
    expect(mediaTray).toContain("Retry upload");
  });

  it("enables the customer rollout by default while retaining feature switches", () => {
    expect(exampleEnvironment).toContain("FEATURE_QUICK_CREATE_MODAL=true");
    expect(exampleEnvironment).toContain(
      "FEATURE_QUICK_CREATE_INLINE_MEDIA=true",
    );
  });
});

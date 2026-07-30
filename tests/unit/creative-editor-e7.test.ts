import { readFileSync } from "node:fs";
import path from "node:path";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { CREDIT_COSTS } from "@/lib/billing/credit-costs";
import { runMaskedEditBenchmark } from "@/lib/localized-image-edit/benchmark";
import {
  compositeLocalizedEdit,
  validateLocalizedEditMask,
} from "@/lib/localized-image-edit/mask";
import {
  BenchmarkMaskedImageEditProvider,
  createMaskedImageEditProvider,
} from "@/lib/localized-image-edit/providers";
import { classifyLocalizedImageEditSafety } from "@/lib/localized-image-edit/safety";
import { localizedEditIdempotencyKey } from "@/lib/localized-image-edit/service";

async function fixture() {
  const source = await sharp({
    create: { width: 32, height: 24, channels: 3, background: "#21456b" },
  })
    .png()
    .toBuffer();
  const mask = await sharp({
    create: {
      width: 32,
      height: 24,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      {
        input: await sharp({
          create: {
            width: 10,
            height: 10,
            channels: 4,
            background: { r: 255, g: 255, b: 255, alpha: 1 },
          },
        })
          .png()
          .toBuffer(),
        left: 6,
        top: 5,
      },
    ])
    .png()
    .toBuffer();
  return { source, mask };
}

describe("E7 localized masked image edits", () => {
  it("normalizes only a dimension-matched non-empty PNG mask", async () => {
    const { mask } = await fixture();
    await expect(
      validateLocalizedEditMask({ mask, sourceWidth: 32, sourceHeight: 24 }),
    ).resolves.toMatchObject({ width: 32, height: 24 });
    await expect(
      validateLocalizedEditMask({ mask, sourceWidth: 31, sourceHeight: 24 }),
    ).rejects.toMatchObject({ code: "LOCALIZED_EDIT_SOURCE_MISMATCH" });
  });

  it("keeps the original pixels outside the mask in the controlled composite", async () => {
    const { source, mask } = await fixture();
    const edited = await sharp({
      create: { width: 32, height: 24, channels: 3, background: "#ef5336" },
    })
      .png()
      .toBuffer();
    const result = await compositeLocalizedEdit({
      original: source,
      edited,
      mask,
      width: 32,
      height: 24,
    });
    expect(result.outsideDifferencePixels).toBe(0);
  });

  it("blocks fabricated business evidence and flags people for review", () => {
    expect(
      classifyLocalizedImageEditSafety("Add a five-star customer review badge")
        .outcome,
    ).toBe("BLOCKED_BUSINESS_EVIDENCE");
    expect(
      classifyLocalizedImageEditSafety("Smooth the person’s skin").outcome,
    ).toBe("REQUIRES_REVIEW");
  });

  it("keeps the live provider gated until the benchmark is approved", async () => {
    const capabilities =
      await createMaskedImageEditProvider().getCapabilities();
    expect(capabilities.supportsMask).toBe(true);
    expect(capabilities.approvedForCustomerUse).toBe(false);
    expect(capabilities.preservesDimensions).toBe(false);
  });

  it("records benchmark blockers rather than treating a mock as customer ready", async () => {
    const { source, mask } = await fixture();
    const result = await runMaskedEditBenchmark({
      provider: new BenchmarkMaskedImageEditProvider(),
      source,
      mask,
      instruction: "Remove the reflection.",
      modelAlias: "benchmark-deterministic-v1",
    });
    expect(result.passed).toBe(false);
    expect(result.blockers).toContain(
      "Internal benchmark approval is still required.",
    );
  });

  it("uses a stable idempotency key and the dedicated credit action", () => {
    const input = {
      projectId: "project",
      sourceChecksum: "source",
      maskChecksum: "mask",
      instruction: "Remove glare",
    };
    expect(localizedEditIdempotencyKey(input)).toBe(
      localizedEditIdempotencyKey(input),
    );
    expect(CREDIT_COSTS.LOCALIZED_IMAGE_EDIT).toBe(2);
  });

  it("adds durable E7 job records with private-mask storage types", () => {
    const migration = readFileSync(
      path.join(
        process.cwd(),
        "supabase/migrations/202607290016_localized_image_edits.sql",
      ),
      "utf8",
    );
    expect(migration).toContain("localized_image_edit_jobs");
    expect(migration).toContain("LOCALIZED_EDIT_MASK");
  });
});

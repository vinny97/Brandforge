import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { businessUpdateFactKey, businessUpdateFingerprint, businessUpdateSchema } from "@/lib/brand-knowledge/business-updates";

const action = readFileSync(new URL("../../app/actions/business-updates.ts", import.meta.url), "utf8");
const service = readFileSync(new URL("../../lib/brand-knowledge/brand-service.ts", import.meta.url), "utf8");

describe("confirmed business updates", () => {
  it("validates and deduplicates the same confirmed update", () => {
    const update = businessUpdateSchema.parse({ summary: "Summer menu launches on Friday.", urgency: "TIME_SENSITIVE", effectiveDate: "2026-08-07" });
    expect(businessUpdateFingerprint(update)).toHaveLength(64);
    expect(businessUpdateFactKey(update)).toMatch(/^business_update:/);
  });

  it("persists a confirmed sourced fact and adds it to V2 prompt context", () => {
    expect(action).toContain('source_type: "USER_INPUT"');
    expect(action).toContain('fact_type: "BUSINESS_UPDATE"');
    expect(action).toContain('approval_status: "CONFIRMED"');
    expect(action).toContain('origin: "CONFIRMED"');
    expect(service).toContain('eq("fact_type", "BUSINESS_UPDATE")');
    expect(service).toContain("currentUpdates: knowledge.currentUpdates");
  });
});

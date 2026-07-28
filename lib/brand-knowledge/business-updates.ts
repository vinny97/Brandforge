import { createHash } from "node:crypto";
import { z } from "zod";

export const businessUpdateSchema = z.object({
  summary: z.string().trim().min(5).max(1_000),
  urgency: z.enum(["NORMAL", "TIME_SENSITIVE"]).default("NORMAL"),
  effectiveDate: z.string().date().nullable().default(null),
});
export type BusinessUpdate = z.infer<typeof businessUpdateSchema>;

export function businessUpdateFingerprint(update: BusinessUpdate) {
  return createHash("sha256")
    .update(JSON.stringify({ summary: update.summary.toLowerCase(), urgency: update.urgency, effectiveDate: update.effectiveDate }))
    .digest("hex");
}

export function businessUpdateFactKey(update: BusinessUpdate) {
  return `business_update:${businessUpdateFingerprint(update)}`;
}

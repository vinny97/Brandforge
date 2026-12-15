import { describe, expect, it } from "vitest";
import { aggregateAiMediaUsage } from "@/lib/ai-media/analytics-service";
import type { AiMediaGenerationRecord } from "@/lib/ai-media/cost-tracker";
import { CREDIT_COSTS } from "@/lib/billing/credit-costs";

function makeRecord(
  overrides: Partial<AiMediaGenerationRecord>,
): AiMediaGenerationRecord {
  return {
    id: overrides.id ?? "gen-1",
    workspace_id: overrides.workspace_id ?? "ws-1",
    brand_id: "brand-1",
    user_id: overrides.user_id ?? "user-1",
    generation_type: overrides.generation_type ?? "IMAGE_GENERATION",
    provider: overrides.provider ?? "qwen-cloud",
    model_key: overrides.model_key ?? "qwen-image-3",
    provider_model_id: overrides.provider_model_id ?? "qwen-image-3",
    requested_provider: overrides.requested_provider ?? "qwen-cloud",
    fallback_used: overrides.fallback_used ?? false,
    fallback_reason: null,
    status: overrides.status ?? "SUCCEEDED",
    progress_percent: 100,
    prompt: "test prompt",
    optimized_prompt: null,
    aspect_ratio: "1:1",
    quality: "standard",
    resolution: "1024x1024",
    width: 1024,
    height: 1024,
    duration_seconds: null,
    retry_count: overrides.retry_count ?? 0,
    provider_request_id: null,
    provider_job_id: null,
    source_asset_id: null,
    output_asset_id: null,
    actual_provider_cost_usd: overrides.actual_provider_cost_usd ?? 0.025,
    estimated_provider_cost_usd: 0.025,
    cost_currency: "USD",
    cost_is_final: true,
    credits_charged: overrides.credits_charged ?? 2,
    credits_refunded: overrides.credits_refunded ?? 0,
    credit_reservation_key: null,
    idempotency_key: null,
    latency_ms: 1200,
    error_code: null,
    error_message: null,
    metadata: {},
    created_at: overrides.created_at ?? "2026-12-10T10:00:00.000Z",
    updated_at: "2026-12-10T10:00:00.000Z",
    completed_at: "2026-12-10T10:00:02.000Z",
  };
}

describe("Phase 4: AI Usage Analytics, Cost Comparison & Credits", () => {
  it("aggregates images, edits, videos, provider/model spend, top customers, failures, and monthly trends", () => {
    const records: AiMediaGenerationRecord[] = [
      makeRecord({
        id: "g1",
        user_id: "cust-A",
        generation_type: "IMAGE_GENERATION",
        provider: "qwen-cloud",
        model_key: "qwen-image-3",
        actual_provider_cost_usd: 0.025,
        credits_charged: 2,
        created_at: "2026-11-15T12:00:00.000Z",
      }),
      makeRecord({
        id: "g2",
        user_id: "cust-A",
        generation_type: "IMAGE_EDIT",
        provider: "runpod",
        model_key: "seedream-4.0-edit",
        actual_provider_cost_usd: 0.032,
        credits_charged: 3,
        created_at: "2026-12-01T12:00:00.000Z",
      }),
      makeRecord({
        id: "g3",
        user_id: "cust-B",
        generation_type: "VIDEO_I2V",
        provider: "google-veo",
        model_key: "veo-3.1-fast",
        actual_provider_cost_usd: 0.6,
        credits_charged: 12,
        created_at: "2026-12-05T12:00:00.000Z",
      }),
      makeRecord({
        id: "g4",
        user_id: "cust-A",
        generation_type: "IMAGE_GENERATION",
        provider: "openrouter",
        model_key: "qwen-image-2.1-turbo",
        status: "FAILED",
        retry_count: 2,
        actual_provider_cost_usd: 0,
        credits_charged: 1,
        credits_refunded: 1,
        created_at: "2026-12-06T12:00:00.000Z",
      }),
    ];

    const report = aggregateAiMediaUsage(records);

    expect(report.totals.totalImagesGenerated).toBe(2);
    expect(report.totals.totalImageEdits).toBe(1);
    expect(report.totals.totalVideosGenerated).toBe(1);
    expect(report.totals.failedGenerations).toBe(1);
    expect(report.totals.totalRetries).toBe(2);
    expect(report.totals.totalSpendingUsd).toBeCloseTo(0.657, 6);
    expect(report.totals.totalCreditsCharged).toBe(18);
    expect(report.totals.totalCreditsRefunded).toBe(1);
    expect(report.totals.netCreditsConsumed).toBe(17);

    // Most expensive customer is cust-B ($0.60) while highest volume is cust-A (3 runs)
    expect(report.mostExpensiveCustomers[0]?.customerId).toBe("cust-B");
    expect(report.highestVolumeCustomers[0]?.customerId).toBe("cust-A");

    // Monthly trends sorted chronologically
    expect(report.monthlyTrends.map((m) => m.month)).toEqual([
      "2026-11",
      "2026-12",
    ]);
    expect(report.monthlyTrends[1]?.videosGenerated).toBe(1);

    // Provider spending sorted descending
    expect(report.spendingByProvider[0]?.provider).toBe("google-veo");
  });

  it("differentiates credit costs across image generation, editing, and video models", () => {
    expect(CREDIT_COSTS.AI_MEDIA_IMAGE_TURBO).toBeLessThan(
      CREDIT_COSTS.AI_MEDIA_IMAGE_STANDARD,
    );
    expect(CREDIT_COSTS.AI_MEDIA_IMAGE_STANDARD).toBeLessThan(
      CREDIT_COSTS.AI_MEDIA_IMAGE_PREMIUM,
    );
    expect(CREDIT_COSTS.AI_MEDIA_EDIT_AFFORDABLE).toBeLessThan(
      CREDIT_COSTS.AI_MEDIA_EDIT_ADVANCED,
    );
    expect(CREDIT_COSTS.AI_MEDIA_VIDEO_LITE).toBeLessThan(
      CREDIT_COSTS.AI_MEDIA_VIDEO_STANDARD,
    );
  });
});

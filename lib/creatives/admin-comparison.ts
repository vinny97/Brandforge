import type { CreativeStrategy } from "./strategy/types";
export type CreativeGenerationComparison = {
  strategy: Pick<
    CreativeStrategy,
    "creativeFormat" | "contentGoal" | "confidence"
  >;
  sourceType?: string;
  provider?: string;
  model?: string;
  latencyMs?: number;
  estimatedCostMinor?: number;
  failureCode?: string;
  outputAssetId?: string;
};
export function comparisonStatus(value: CreativeGenerationComparison) {
  if (value.failureCode) return "FAILED" as const;
  if (!value.outputAssetId) return "PENDING" as const;
  return "READY" as const;
}
export function toComparisonRows(values: CreativeGenerationComparison[]) {
  return values.map((value) => ({
    status: comparisonStatus(value),
    format: value.strategy.creativeFormat,
    provider: value.provider ?? "none",
    latencyMs: value.latencyMs ?? null,
    costMinor: value.estimatedCostMinor ?? null,
    failureCode: value.failureCode ?? null,
  }));
}

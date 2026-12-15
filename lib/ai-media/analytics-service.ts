import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type { AiMediaGenerationRecord } from "./cost-tracker";

export type AiUsageFilter = {
  customerId?: string;
  workspaceId?: string;
  provider?: string;
  modelKey?: string;
  fromDate?: string;
  toDate?: string;
};

export type ProviderSpendRow = {
  provider: string;
  generations: number;
  succeeded: number;
  failed: number;
  totalCostUsd: number;
  avgCostPerSuccessUsd: number;
};

export type ModelSpendRow = {
  modelKey: string;
  provider: string;
  generations: number;
  succeeded: number;
  failed: number;
  totalCostUsd: number;
  avgCostPerSuccessUsd: number;
};

export type CustomerUsageRow = {
  customerId: string;
  workspaceId: string;
  totalGenerations: number;
  imagesGenerated: number;
  imageEdits: number;
  videosGenerated: number;
  failedGenerations: number;
  totalCostUsd: number;
  netCreditsConsumed: number;
};

export type MonthlyTrendRow = {
  month: string;
  totalGenerations: number;
  imagesGenerated: number;
  imageEdits: number;
  videosGenerated: number;
  failedGenerations: number;
  totalCostUsd: number;
  netCreditsConsumed: number;
};

export type AiUsageAnalyticsReport = {
  totals: {
    totalGenerations: number;
    totalImagesGenerated: number;
    totalImageEdits: number;
    totalVideosGenerated: number;
    succeededGenerations: number;
    failedGenerations: number;
    totalRetries: number;
    totalSpendingUsd: number;
    averageCostPerGenerationUsd: number;
    totalCreditsCharged: number;
    totalCreditsRefunded: number;
    netCreditsConsumed: number;
  };
  spendingByProvider: ProviderSpendRow[];
  spendingByModel: ModelSpendRow[];
  mostExpensiveCustomers: CustomerUsageRow[];
  highestVolumeCustomers: CustomerUsageRow[];
  monthlyTrends: MonthlyTrendRow[];
  recentGenerations: AiMediaGenerationRecord[];
};

export function aggregateAiMediaUsage(
  rows: AiMediaGenerationRecord[],
): AiUsageAnalyticsReport {
  let totalImagesGenerated = 0;
  let totalImageEdits = 0;
  let totalVideosGenerated = 0;
  let succeededGenerations = 0;
  let failedGenerations = 0;
  let totalRetries = 0;
  let totalSpendingUsd = 0;
  let totalCreditsCharged = 0;
  let totalCreditsRefunded = 0;

  const providerMap = new Map<string, ProviderSpendRow>();
  const modelMap = new Map<string, ModelSpendRow>();
  const customerMap = new Map<string, CustomerUsageRow>();
  const monthMap = new Map<string, MonthlyTrendRow>();

  for (const row of rows) {
    const cost = Number(row.actual_provider_cost_usd ?? 0) || 0;
    const charged = Number(row.credits_charged ?? 0) || 0;
    const refunded = Number(row.credits_refunded ?? 0) || 0;
    const netCredits = Math.max(0, charged - refunded);
    const isSucceeded = row.status === "SUCCEEDED";
    const isFailed = row.status === "FAILED";

    if (row.generation_type === "IMAGE_GENERATION") totalImagesGenerated += 1;
    else if (row.generation_type === "IMAGE_EDIT") totalImageEdits += 1;
    else totalVideosGenerated += 1;

    if (isSucceeded) succeededGenerations += 1;
    if (isFailed) failedGenerations += 1;
    totalRetries += Number(row.retry_count ?? 0) || 0;
    totalSpendingUsd += cost;
    totalCreditsCharged += charged;
    totalCreditsRefunded += refunded;

    // Provider aggregation
    const pRow = providerMap.get(row.provider) ?? {
      provider: row.provider,
      generations: 0,
      succeeded: 0,
      failed: 0,
      totalCostUsd: 0,
      avgCostPerSuccessUsd: 0,
    };
    pRow.generations += 1;
    if (isSucceeded) pRow.succeeded += 1;
    if (isFailed) pRow.failed += 1;
    pRow.totalCostUsd += cost;
    providerMap.set(row.provider, pRow);

    // Model aggregation (keyed by provider + model)
    const mKey = `${row.provider}::${row.model_key}`;
    const mRow = modelMap.get(mKey) ?? {
      modelKey: row.model_key,
      provider: row.provider,
      generations: 0,
      succeeded: 0,
      failed: 0,
      totalCostUsd: 0,
      avgCostPerSuccessUsd: 0,
    };
    mRow.generations += 1;
    if (isSucceeded) mRow.succeeded += 1;
    if (isFailed) mRow.failed += 1;
    mRow.totalCostUsd += cost;
    modelMap.set(mKey, mRow);

    // Customer aggregation
    const cKey = `${row.workspace_id}::${row.user_id}`;
    const cRow = customerMap.get(cKey) ?? {
      customerId: row.user_id,
      workspaceId: row.workspace_id,
      totalGenerations: 0,
      imagesGenerated: 0,
      imageEdits: 0,
      videosGenerated: 0,
      failedGenerations: 0,
      totalCostUsd: 0,
      netCreditsConsumed: 0,
    };
    cRow.totalGenerations += 1;
    if (row.generation_type === "IMAGE_GENERATION") cRow.imagesGenerated += 1;
    else if (row.generation_type === "IMAGE_EDIT") cRow.imageEdits += 1;
    else cRow.videosGenerated += 1;
    if (isFailed) cRow.failedGenerations += 1;
    cRow.totalCostUsd += cost;
    cRow.netCreditsConsumed += netCredits;
    customerMap.set(cKey, cRow);

    // Monthly trend aggregation (YYYY-MM)
    const month = (row.created_at || "").slice(0, 7) || "unknown";
    const tRow = monthMap.get(month) ?? {
      month,
      totalGenerations: 0,
      imagesGenerated: 0,
      imageEdits: 0,
      videosGenerated: 0,
      failedGenerations: 0,
      totalCostUsd: 0,
      netCreditsConsumed: 0,
    };
    tRow.totalGenerations += 1;
    if (row.generation_type === "IMAGE_GENERATION") tRow.imagesGenerated += 1;
    else if (row.generation_type === "IMAGE_EDIT") tRow.imageEdits += 1;
    else tRow.videosGenerated += 1;
    if (isFailed) tRow.failedGenerations += 1;
    tRow.totalCostUsd += cost;
    tRow.netCreditsConsumed += netCredits;
    monthMap.set(month, tRow);
  }

  const spendingByProvider = Array.from(providerMap.values())
    .map((item) => ({
      ...item,
      totalCostUsd: roundUsd(item.totalCostUsd),
      avgCostPerSuccessUsd:
        item.succeeded > 0 ? roundUsd(item.totalCostUsd / item.succeeded) : 0,
    }))
    .sort((a, b) => b.totalCostUsd - a.totalCostUsd);

  const spendingByModel = Array.from(modelMap.values())
    .map((item) => ({
      ...item,
      totalCostUsd: roundUsd(item.totalCostUsd),
      avgCostPerSuccessUsd:
        item.succeeded > 0 ? roundUsd(item.totalCostUsd / item.succeeded) : 0,
    }))
    .sort((a, b) => b.totalCostUsd - a.totalCostUsd);

  const customers = Array.from(customerMap.values()).map((c) => ({
    ...c,
    totalCostUsd: roundUsd(c.totalCostUsd),
  }));

  const mostExpensiveCustomers = [...customers]
    .sort((a, b) => b.totalCostUsd - a.totalCostUsd)
    .slice(0, 15);

  const highestVolumeCustomers = [...customers]
    .sort((a, b) => b.totalGenerations - a.totalGenerations)
    .slice(0, 15);

  const monthlyTrends = Array.from(monthMap.values())
    .map((t) => ({
      ...t,
      totalCostUsd: roundUsd(t.totalCostUsd),
    }))
    .sort((a, b) => a.month.localeCompare(b.month));

  return {
    totals: {
      totalGenerations: rows.length,
      totalImagesGenerated,
      totalImageEdits,
      totalVideosGenerated,
      succeededGenerations,
      failedGenerations,
      totalRetries,
      totalSpendingUsd: roundUsd(totalSpendingUsd),
      averageCostPerGenerationUsd:
        rows.length > 0 ? roundUsd(totalSpendingUsd / rows.length) : 0,
      totalCreditsCharged,
      totalCreditsRefunded,
      netCreditsConsumed: Math.max(
        0,
        totalCreditsCharged - totalCreditsRefunded,
      ),
    },
    spendingByProvider,
    spendingByModel,
    mostExpensiveCustomers,
    highestVolumeCustomers,
    monthlyTrends,
    recentGenerations: rows.slice(0, 50),
  };
}

function roundUsd(value: number) {
  return Math.round(value * 1_000_000) / 1_000_000;
}

export async function getAdminAiUsageAnalytics(
  filter: AiUsageFilter = {},
): Promise<AiUsageAnalyticsReport> {
  const admin = createSupabaseAdminClient();
  let query = admin
    .from("ai_media_generations")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(5000);

  if (filter.customerId?.trim()) {
    query = query.eq("user_id", filter.customerId.trim());
  }
  if (filter.workspaceId?.trim()) {
    query = query.eq("workspace_id", filter.workspaceId.trim());
  }
  if (filter.provider?.trim()) {
    query = query.eq("provider", filter.provider.trim());
  }
  if (filter.modelKey?.trim()) {
    query = query.eq("model_key", filter.modelKey.trim());
  }
  if (filter.fromDate?.trim()) {
    query = query.gte("created_at", `${filter.fromDate.trim()}T00:00:00.000Z`);
  }
  if (filter.toDate?.trim()) {
    query = query.lte("created_at", `${filter.toDate.trim()}T23:59:59.999Z`);
  }

  const { data, error } = await query;
  if (error) throw error;

  return aggregateAiMediaUsage((data ?? []) as AiMediaGenerationRecord[]);
}

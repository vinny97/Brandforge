import { requireInternalAdmin } from "@/lib/brandforge/page-context";
import { getAdminAiUsageAnalytics } from "@/lib/ai-media/analytics-service";
import {
  AI_MEDIA_PROVIDERS,
  IMAGE_EDIT_MODEL_KEYS,
  IMAGE_GENERATION_MODEL_KEYS,
  VIDEO_GENERATION_MODEL_KEYS,
} from "@/lib/ai-media/types";

function formatUsd(value: number) {
  return `$${value.toFixed(4)}`;
}

export default async function InternalAiUsagePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireInternalAdmin();
  const params = await searchParams;
  const pick = (key: string) => {
    const val = params[key];
    return typeof val === "string" && val.trim() ? val.trim() : undefined;
  };

  const filter = {
    customerId: pick("customerId"),
    provider: pick("provider"),
    modelKey: pick("modelKey"),
    fromDate: pick("fromDate"),
    toDate: pick("toDate"),
  };

  const report = await getAdminAiUsageAnalytics(filter);
  const allModels = [
    ...IMAGE_GENERATION_MODEL_KEYS,
    ...IMAGE_EDIT_MODEL_KEYS,
    ...VIDEO_GENERATION_MODEL_KEYS,
  ];

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-semibold">AI Usage & Cost Dashboard</h1>
        <p className="mt-1 text-sm text-white/60">
          Track image generation, image editing, and video generation volume,
          actual provider infrastructure spend (USD), and customer credit
          consumption.
        </p>
      </div>

      {/* Filters */}
      <form
        method="GET"
        className="grid gap-3 rounded-2xl border border-white/10 bg-white/5 p-4 md:grid-cols-6"
      >
        <input
          name="customerId"
          defaultValue={filter.customerId ?? ""}
          placeholder="Customer UUID"
          className="rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white placeholder:text-white/40"
        />
        <select
          name="provider"
          defaultValue={filter.provider ?? ""}
          className="rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
        >
          <option value="">All providers</option>
          {AI_MEDIA_PROVIDERS.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>
        <select
          name="modelKey"
          defaultValue={filter.modelKey ?? ""}
          className="rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
        >
          <option value="">All models</option>
          {allModels.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        <input
          type="date"
          name="fromDate"
          defaultValue={filter.fromDate ?? ""}
          className="rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
        />
        <input
          type="date"
          name="toDate"
          defaultValue={filter.toDate ?? ""}
          className="rounded-lg border border-white/15 bg-black/40 px-3 py-2 text-xs text-white"
        />
        <button
          type="submit"
          className="rounded-lg bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-white/90"
        >
          Apply Filters
        </button>
      </form>

      {/* Summary KPIs */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Total Images Generated"
          value={String(report.totals.totalImagesGenerated)}
        />
        <KpiCard
          label="Total Image Edits"
          value={String(report.totals.totalImageEdits)}
        />
        <KpiCard
          label="Total Videos Generated"
          value={String(report.totals.totalVideosGenerated)}
        />
        <KpiCard
          label="Total AI Spending"
          value={formatUsd(report.totals.totalSpendingUsd)}
        />
        <KpiCard
          label="Avg Cost / Generation"
          value={formatUsd(report.totals.averageCostPerGenerationUsd)}
        />
        <KpiCard
          label="Failed Generations"
          value={`${report.totals.failedGenerations} (${report.totals.totalRetries} retries)`}
        />
        <KpiCard
          label="Net Credits Consumed"
          value={`${report.totals.netCreditsConsumed} (${report.totals.totalCreditsRefunded} refunded)`}
        />
        <KpiCard
          label="Total Requests"
          value={String(report.totals.totalGenerations)}
        />
      </section>

      {/* Spending by Provider & Model */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
          <h2 className="text-lg font-semibold">Spending by Provider</h2>
          <table className="mt-4 w-full text-left text-xs">
            <thead className="border-b border-white/10 text-white/60">
              <tr>
                <th className="py-2">Provider</th>
                <th className="py-2">Runs</th>
                <th className="py-2">Failed</th>
                <th className="py-2">Spend</th>
                <th className="py-2">Avg / Success</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {report.spendingByProvider.map((row) => (
                <tr key={row.provider}>
                  <td className="py-2 font-mono">{row.provider}</td>
                  <td className="py-2">{row.generations}</td>
                  <td className="py-2">{row.failed}</td>
                  <td className="py-2 font-mono">
                    {formatUsd(row.totalCostUsd)}
                  </td>
                  <td className="py-2 font-mono">
                    {formatUsd(row.avgCostPerSuccessUsd)}
                  </td>
                </tr>
              ))}
              {report.spendingByProvider.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-white/50">
                    No generations recorded yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
          <h2 className="text-lg font-semibold">Spending by Model</h2>
          <table className="mt-4 w-full text-left text-xs">
            <thead className="border-b border-white/10 text-white/60">
              <tr>
                <th className="py-2">Model</th>
                <th className="py-2">Provider</th>
                <th className="py-2">Runs</th>
                <th className="py-2">Spend</th>
                <th className="py-2">Avg / Success</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {report.spendingByModel.map((row) => (
                <tr key={`${row.provider}-${row.modelKey}`}>
                  <td className="py-2 font-mono">{row.modelKey}</td>
                  <td className="py-2 text-white/70">{row.provider}</td>
                  <td className="py-2">{row.generations}</td>
                  <td className="py-2 font-mono">
                    {formatUsd(row.totalCostUsd)}
                  </td>
                  <td className="py-2 font-mono">
                    {formatUsd(row.avgCostPerSuccessUsd)}
                  </td>
                </tr>
              ))}
              {report.spendingByModel.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-white/50">
                    No model usage recorded yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {/* Top Customers */}
      <section className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
          <h2 className="text-lg font-semibold">Most Expensive Customers</h2>
          <table className="mt-4 w-full text-left text-xs">
            <thead className="border-b border-white/10 text-white/60">
              <tr>
                <th className="py-2">Customer ID</th>
                <th className="py-2">Volume</th>
                <th className="py-2">Credits</th>
                <th className="py-2">Spend (USD)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {report.mostExpensiveCustomers.map((c) => (
                <tr key={`${c.workspaceId}-${c.customerId}`}>
                  <td className="py-2 font-mono text-[11px]">
                    {c.customerId.slice(0, 12)}…
                  </td>
                  <td className="py-2">{c.totalGenerations}</td>
                  <td className="py-2">{c.netCreditsConsumed}</td>
                  <td className="py-2 font-mono">{formatUsd(c.totalCostUsd)}</td>
                </tr>
              ))}
              {report.mostExpensiveCustomers.length === 0 ? (
                <tr>
                  <td colSpan={4} className="py-4 text-white/50">
                    No customer records yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-5">
          <h2 className="text-lg font-semibold">Highest-Volume Customers</h2>
          <table className="mt-4 w-full text-left text-xs">
            <thead className="border-b border-white/10 text-white/60">
              <tr>
                <th className="py-2">Customer ID</th>
                <th className="py-2">Images</th>
                <th className="py-2">Edits</th>
                <th className="py-2">Videos</th>
                <th className="py-2">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {report.highestVolumeCustomers.map((c) => (
                <tr key={`${c.workspaceId}-${c.customerId}`}>
                  <td className="py-2 font-mono text-[11px]">
                    {c.customerId.slice(0, 12)}…
                  </td>
                  <td className="py-2">{c.imagesGenerated}</td>
                  <td className="py-2">{c.imageEdits}</td>
                  <td className="py-2">{c.videosGenerated}</td>
                  <td className="py-2 font-semibold">{c.totalGenerations}</td>
                </tr>
              ))}
              {report.highestVolumeCustomers.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-white/50">
                    No customer records yet.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {/* Monthly Trends */}
      <section className="rounded-2xl border border-white/10 bg-white/5 p-5">
        <h2 className="text-lg font-semibold">Monthly Usage Trends</h2>
        <table className="mt-4 w-full text-left text-xs">
          <thead className="border-b border-white/10 text-white/60">
            <tr>
              <th className="py-2">Month</th>
              <th className="py-2">Images</th>
              <th className="py-2">Edits</th>
              <th className="py-2">Videos</th>
              <th className="py-2">Failed</th>
              <th className="py-2">Credits</th>
              <th className="py-2">Spend (USD)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {report.monthlyTrends.map((t) => (
              <tr key={t.month}>
                <td className="py-2 font-mono">{t.month}</td>
                <td className="py-2">{t.imagesGenerated}</td>
                <td className="py-2">{t.imageEdits}</td>
                <td className="py-2">{t.videosGenerated}</td>
                <td className="py-2">{t.failedGenerations}</td>
                <td className="py-2">{t.netCreditsConsumed}</td>
                <td className="py-2 font-mono">{formatUsd(t.totalCostUsd)}</td>
              </tr>
            ))}
            {report.monthlyTrends.length === 0 ? (
              <tr>
                <td colSpan={7} className="py-4 text-white/50">
                  No monthly trend data yet.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </section>
    </div>
  );
}

function KpiCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/5 p-4">
      <p className="text-xs text-white/60">{label}</p>
      <p className="mt-2 font-mono text-2xl font-semibold text-white">
        {value}
      </p>
    </div>
  );
}

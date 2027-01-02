import "server-only";
import { load } from "cheerio";
import { z } from "zod";
import { campaignSignals, type Signal } from "./core";

async function get(url: string, token?: string, body?: object) {
  const r = await fetch(url, {
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(8000),
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    method: body ? "POST" : "GET",
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw Error("Source unavailable");
  return r;
}
const day = (ago: number) =>
  new Date(Date.now() - 86400000 * ago).toISOString().slice(0, 10);
const signal = (source: string, title: string, detail: string): Signal => ({
  source,
  title,
  detail,
  brief:
    "Create an original post about " +
    title +
    ". Only use this topic if it fits the brand. Use verified product details.",
});
const configSchema = z.object({
  gaProperty: z.string().regex(/^\d+$/).optional(),
  searchSite: z.string().optional(),
  googleToken: z.string().optional(),
  posthogProject: z.string().regex(/^\d+$/).optional(),
  posthogKey: z.string().optional(),
  posthogRegion: z.enum(["eu", "us"]).default("eu"),
  redditToken: z.string().optional(),
  country: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .default("GB"),
  tiktok: z
    .array(
      z.object({
        title: z.string().max(140),
        observation: z.string().max(320),
      }),
    )
    .max(20)
    .default([]),
});
export async function collect(brand: string, topic: string) {
  const c = configSchema.parse(
    JSON.parse(process.env.BRAND_SIGNAL_CONFIG || "{}")[brand] ?? {},
  );
  const sources: Record<string, () => Promise<Signal[]>> = {};
  if (c.gaProperty && c.googleToken)
    sources["Google Analytics"] = async () => {
      const data = await (
        await get(
          "https://analyticsdata.googleapis.com/v1beta/properties/" +
            c.gaProperty +
            ":runReport",
          c.googleToken,
          {
            dateRanges: [{ startDate: day(28), endDate: day(1) }],
            dimensions: [{ name: "sessionCampaignName" }],
            metrics: [{ name: "sessions" }, { name: "keyEvents" }],
            limit: "100",
          },
        )
      ).json();
      return campaignSignals(
        (data.rows ?? []).map(
          (row: {
            dimensionValues: { value: string }[];
            metricValues: { value: string }[];
          }) => ({
            name: row.dimensionValues[0].value,
            sessions: Number(row.metricValues[0].value),
            events: Number(row.metricValues[1].value),
          }),
        ),
      );
    };
  if (c.searchSite && c.googleToken)
    sources["Search Console"] = async () => {
      const data = await (
        await get(
          "https://www.googleapis.com/webmasters/v3/sites/" +
            encodeURIComponent(c.searchSite!) +
            "/searchAnalytics/query",
          c.googleToken,
          {
            startDate: day(30),
            endDate: day(3),
            dimensions: ["query"],
            rowLimit: 100,
          },
        )
      ).json();
      return (data.rows ?? [])
        .filter(
          (r: { impressions: number; ctr: number }) =>
            r.impressions >= 100 && r.ctr < 0.03,
        )
        .slice(0, 3)
        .map((r: { keys: string[]; impressions: number; clicks: number }) =>
          signal(
            "Search Console",
            r.keys[0],
            r.impressions +
              " impressions, " +
              r.clicks +
              " clicks. Try answering this query directly.",
          ),
        );
    };
  if (c.posthogKey && c.posthogProject)
    sources.PostHog = async () => {
      const data = await (
        await get(
          "https://" +
            c.posthogRegion +
            ".posthog.com/api/projects/" +
            c.posthogProject +
            "/query/",
          c.posthogKey,
          {
            query: {
              kind: "HogQLQuery",
              query:
                "SELECT properties.utm_campaign, count() FROM events WHERE event = '$pageview' AND timestamp >= now() - INTERVAL 28 DAY AND notEmpty(properties.utm_campaign) GROUP BY properties.utm_campaign ORDER BY count() DESC LIMIT 3",
            },
          },
        )
      ).json();
      return data.results.map(([name, n]: [string, number]) =>
        signal(
          "PostHog",
          name,
          n + " tagged page views in 28 days. Compare a follow-up post.",
        ),
      );
    };
  if (c.tiktok.length)
    sources.TikTok = async () =>
      c.tiktok
        .filter((t) => t.title.toLowerCase().includes(topic.toLowerCase()))
        .slice(0, 3)
        .map((t) => signal("TikTok · curated", t.title, t.observation));
  if (topic) {
    sources["Google Trends"] = async () => {
      const xml = load(
        await (
          await get("https://trends.google.com/trending/rss?geo=" + c.country)
        ).text(),
        { xml: true },
      );
      if (!xml("channel").length) throw Error();
      return xml("item")
        .toArray()
        .map((item) => xml(item).find("title").text())
        .filter((t) => t.toLowerCase().includes(topic.toLowerCase()))
        .slice(0, 3)
        .map((t) =>
          signal(
            "Google Trends",
            t,
            "Trending now in " +
              c.country +
              ". Check relevance before drafting.",
          ),
        );
    };
    if (c.redditToken)
      sources.Reddit = async () => {
        const data = await (
          await get(
            "https://oauth.reddit.com/search?sort=top&t=month&limit=3&q=" +
              encodeURIComponent(topic),
            c.redditToken,
          )
        ).json();
        return data.data.children
          .map(
            (r: {
              data: { title: string; subreddit: string; over_18: boolean };
            }) => r.data,
          )
          .filter((p: { over_18: boolean }) => !p.over_18)
          .map((p: { title: string; subreddit: string }) =>
            signal(
              "Reddit",
              p.title,
              "Discussion in r/" +
                p.subreddit +
                ". Address the underlying question in your own words.",
            ),
          );
      };
  }
  return Promise.all(
    Object.entries(sources).map(async ([name, run]) => {
      try {
        return { name, items: await run(), failed: false };
      } catch {
        return { name, items: [], failed: true };
      }
    }),
  );
}

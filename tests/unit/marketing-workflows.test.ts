import { describe, it, expect, vi, afterEach } from "vitest";
import {
  campaignSignals,
  shortlist,
  trackedLink,
} from "@/lib/marketing-workflows/core";
import { collect } from "@/lib/marketing-workflows/sources";
import { mirrorAsset } from "@/lib/storage/r2";
vi.mock("@/lib/social/composio",()=>({searchReddit:async()=>{throw Error("Account unavailable")}}))
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
describe("Marketing workflows", () => {
  it("selects three distinct approved, unblocked ideas in rank order", () => {
    const rows = ["a", "a", "hidden", "pending", "b", "family", "c", "d"].map(
      (id) => ({
        id,
        status: id === "pending" ? "PROPOSED" : "APPROVED",
        family: id,
      }),
    );
    expect(
      shortlist(rows, {
        blockedPatternIds: ["hidden"],
        blockedFamilies: ["family"],
      }).map((r) => r.id),
    ).toEqual(["a", "b", "c"]);
  });
  it("preserves unrelated parameters and fragments while replacing existing tags", () => {
    const u = new URL(
      trackedLink(
        "https://example.com/?utm_source=old&product=1#buy",
        "INSTAGRAM",
        "Joe & Co",
        "post",
      ),
    );
    expect(u.searchParams.getAll("utm_source")).toEqual(["instagram"]);
    expect(u.searchParams.get("utm_campaign")).toBe("Joe & Co");
    expect(u.searchParams.get("product")).toBe("1");
    expect(u.hash).toBe("#buy");
    expect(() => trackedLink("javascript:alert(1)", "a", "b", "c")).toThrow();
  });
  it("skips low-sample campaigns and ranks by key events per session", () => {
    expect(
      campaignSignals([
        { name: "a", sessions: 30, events: 3 },
        { name: "b", sessions: 2, events: 2 },
        { name: "c", sessions: 60, events: 10 },
      ]).map((r) => r.title),
    ).toEqual(["c", "a"]);
  });
  it("uses only the selected brand's settings", async () => {
    vi.stubEnv(
      "BRAND_SIGNAL_CONFIG",
      JSON.stringify({
        a: { tiktok: [{ title: "Test", observation: "Hook" }] },
      }),
    );
    expect(await collect("b", "")).toEqual([]);
    expect((await collect("a", ""))[0].items[0].title).toBe("Test");
  });
  it("isolates an unavailable source from the remaining results", async () => {
    vi.stubEnv(
      "BRAND_SIGNAL_CONFIG",
      JSON.stringify({
        a: {
          googleToken: "test",
          gaProperty: "123",
          searchSite: "sc-domain:example.com",
          posthogKey: "key",
          posthogProject: "123",
          redditComposioAccount: "test",
        },
      }),
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (url.includes("analyticsdata"))
          return Response.json({
            rows: [
              {
                dimensionValues: [{ value: "Launch" }],
                metricValues: [{ value: "50" }, { value: "7" }],
              },
            ],
          });
        if (url.includes("webmasters"))
          return Response.json({
            rows: [
              { keys: ["coffee"], impressions: 200, ctr: 0.01, clicks: 2 },
            ],
          });
        if (url.includes("posthog"))
          return Response.json({ results: [["Launch", 40]] });
        if (url.includes("trends"))
          return new Response(
            "<rss><channel><item><title>Coffee prices</title></item></channel></rss>",
          );
        return new Response(null, { status: 403 });
      }),
    );
    const reports = await collect("a", "coffee");
    expect(reports.filter((r) => r.failed).map((r) => r.name)).toEqual([
      "Reddit",
    ]);
    expect(reports.flatMap((r) => r.items.map((i) => i.title))).toEqual([
      "Launch",
      "coffee",
      "Launch",
      "Coffee prices",
    ]);
  });
  it("does not send customer uploads to the R2 mirror", async () => {
    vi.stubEnv("R2_MIRROR_BUCKET", "test");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await mirrorAsset("workspaces/abc/brands/def/uploads/img.png");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

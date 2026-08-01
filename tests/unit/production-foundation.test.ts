import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const foundation = readFileSync(
  new URL(
    "../../supabase/migrations/202607220001_brandforge_foundation.sql",
    import.meta.url,
  ),
  "utf8",
);
const expansion = readFileSync(
  new URL(
    "../../supabase/migrations/202607230001_production_expansion.sql",
    import.meta.url,
  ),
  "utf8",
);
const render = readFileSync(
  new URL("../../render.yaml", import.meta.url),
  "utf8",
);

describe("BrandForge production database", () => {
  const expansionEntities = [
    "brand_sources",
    "brand_facts",
    "brand_preferences",
    "brand_learning_events",
    "content_ideas",
    "campaigns",
    "campaign_items",
    "carousel_slides",
    "reel_scenes",
    "creative_reviews",
    "creative_qa_results",
    "publishing_jobs",
    "system_errors",
    "feature_flags",
  ];

  it("preserves the MVP foundation and adds launch-critical entities", () => {
    expect(foundation).toContain("create table public.creative_projects");
    for (const table of expansionEntities)
      expect(expansion).toContain(`public.${table}`);
  });

  it("uses an atomic durable queue with retries and worker-only RPCs", () => {
    expect(expansion).toContain("for update skip locked");
    expect(expansion).toContain("lock_expires_at < now()");
    expect(expansion).toContain("power(2, attempts)");
    expect(expansion).toContain("to service_role");
  });

  it("enforces workspace roles and keeps private storage", () => {
    expect(expansion).toContain("'OWNER','ADMIN','EDITOR'");
    expect(foundation).toContain(
      "'brandforge-assets', 'brandforge-assets', false",
    );
  });

  it("invalidates approval when a new version becomes current", () => {
    expect(expansion).toContain("approved_by_user_id = null");
    expect(expansion).toContain("stale_creative_version");
  });
});

describe("Render deployment contract", () => {
  it("runs one embedded worker and a safe hourly intelligence refresh", () => {
    expect(render).toContain("name: brandforge-web");
    expect(render).toContain("plan: free");
    expect(render).toContain("startCommand: npm run start");
    expect(render).toContain("value: brandforge-web-embedded");
    expect(render).toContain('value: "1"');
    expect(render).not.toContain("type: worker");
    expect(render).toContain("type: cron");
    expect(render).toContain("name: brandforge-business-intelligence-refresh");
    expect(render).toContain("startCommand: npm run business-intelligence:refresh");
    expect(render).toContain("healthCheckPath: /api/health");
  });

  it("keeps GPT Image configurable with the requested default", () => {
    expect(render).toContain("OPENAI_IMAGE_MODEL");
    expect(render).toContain("value: gpt-image-2");
  });
});

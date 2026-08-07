# Firecrawl Intelligence Layer — validation harness

**Validation only.** Does not enable production flags or write customer data.

## Purpose

Answer the primary question:

> Does BrandForge correctly understand what the company sells **before** generating the two preview posts?

## Fixtures

15 representative sites across:

- SaaS (3)
- Ecommerce (2+)
- Local / marketplace (3)
- Salon/wellness (1)
- Restaurant/hospitality (2)
- Professional services (1)
- Agency (1)
- Messy/empty site (1)

Each fixture includes **ground truth** for auto-scoring (what they sell, offerings, forbidden nav chrome).

## Run

```bash
# Dry run — report shape + empty-scan scoring (no Firecrawl spend)
npx tsx scripts/validate-firecrawl-intelligence.ts

# Live Phase 1 scan + synthesis (costs Firecrawl credits)
FIRECRAWL_API_KEY=fc-... \
  npx tsx scripts/validate-firecrawl-intelligence.ts --live

# Subset
FIRECRAWL_API_KEY=fc-... \
  npx tsx scripts/validate-firecrawl-intelligence.ts --live --ids saas-linear,ecom-allbirds,messy-example-com

# Custom output directory
npx tsx scripts/validate-firecrawl-intelligence.ts --live --out out/validation-2026-08-07
```

Optional synthesis keys (Vertex preferred): `GOOGLE_API_KEY` + `GOOGLE_CLOUD_PROJECT`, or `OPENROUTER_API_KEY`.

## Outputs

- `report.json` — full per-case metrics + empty `humanReview` fields
- `report.md` — summary tables

### Per-case fields (JSON)

business name, website, detected model, description, offerings, audience, location, confidence, readiness, preview allowed, pages mapped/scraped, Firecrawl credit estimate, Gemini model, latencies, unsupported claims, CONFIRMED-untouched note, auto PASS/PARTIAL/FAIL, human review template.

### Credit model

Estimates (Firecrawl public pricing):

| Operation | Credits |
|-----------|---------|
| Scrape / Map | 1 per page |
| Search | 2 per 10 results |
| Monitor | 1 per page per check (**not** in Phase 1 harness) |

## Human review

Fill for each case in `report.json`:

1. Does this accurately explain what the business sells?
2. Are the offerings correct?
3. Did it invent the audience?
4. Would I trust this profile for two customer-facing preview posts?

## After validation

1. Fix Phase 1 quality issues from failure clusters  
2. Measure real credit/latency averages  
3. Design **plan-tiered monitoring limits** from numbers  
4. Only then selectively enable production flags  

Do **not** enable flags from this harness.

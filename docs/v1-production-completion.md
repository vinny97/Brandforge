# BrandForge V1 production completion checklist

**Status (code):** Customer-facing V1 gaps closed in repository.  
**Status (production proof):** Requires deploy + live E2E with real providers — not claimed complete until those runs.

Local `main` HEAD before this completion WIP: `bdfdb3a` (Adsumo concept layer).

---

## Phase 1 — Production / environment audit

**Render env inventory (2026-08-04, operator-supplied):** keys present; secret values never stored here.

| Item | Status | Notes |
|------|--------|--------|
| Latest local `main` commit | **ready** (code) | Prior ship: `bdfdb3a`; completion WIP local until commit/deploy |
| Cloud Run web deploy commit | **configured but untested** | Confirm build SHA matches after next deploy |
| Worker deploy commit | **ready** (config) | `DISABLE_EMBEDDED_WORKER=false`, `JOB_WORKER_ID=brandforge-web-embedded` |
| Database migrations | **ready** (repo) | Through `202608040003`; confirm applied on Supabase |
| Production env vars | **ready** | Full inventory below |
| Feature flags | **ready** (enabled for V1 tracks) | CI, WI, concept master, Autopilot multi-concept, Campaign sequence all `true` |
| Scheduler / cron | **ready** (config) | `CRON_SECRET` set |
| Queue / worker | **ready** (config) | `JOB_CONCURRENCY=1`, poll 2s, lock 10m |
| Provider keys | **ready** (config) | OpenAI, OpenRouter/Riverflow, Gemini, Firecrawl, Apify, Pexels |
| Frontend/backend alignment | **requires redeploy** for latest WIP | After push of completion UI |

### Confirmed present (production Render)

**Core:** `APP_URL`, `NEXT_PUBLIC_APP_URL`, Supabase URL/anon/service, `CRON_SECRET`, job worker vars, `DISABLE_EMBEDDED_WORKER=false`

**Providers:** `OPENAI_API_KEY`, `OPENAI_IMAGE_MODEL`, `OPENROUTER_API_KEY`, Riverflow model vars, `GEMINI_API_KEY`, `FIRECRAWL_API_KEY`, `APIFY_TOKEN`, `APIFY_META_ADS_ACTOR_ID`, `PEXELS_API_KEY`, `IMAGE_PROVIDER=openai`

**Creative Intelligence:** `FEATURE_CREATIVE_INTELLIGENCE=true`

**Website Intelligence:** `FEATURE_WEBSITE_INTELLIGENCE_V1`, `FEATURE_FIRECRAWL_BUSINESS_SCAN`, `FEATURE_FAST_DEEP_BUSINESS_SCAN`, `FEATURE_POST_REGISTRATION_ONBOARDING`, `BUSINESS_RESEARCH_PROVIDER=firecrawl`, `FIRECRAWL_ASSET_DISCOVERY_ENABLED`, `WEBSITE_ASSET_APPROVAL_ENABLED`

**Concept layer:** `CONTENT_CONCEPT_SCORING_V1`, `MANUAL_CONCEPT_GENERATION_V1`, `AUTOPILOT_MULTI_CONCEPT_SELECTION_V1`, `CAMPAIGN_SEQUENCE_STRATEGY_V1` (all true). Compare 3 inherits on via `MANUAL_COMPARE_THREE_CONCEPTS_V1` default (not set = enabled).

**Not set (safe defaults apply):** `DEFERRED_AI_MEDIA_GENERATION_V1` (default on), `EXPLICIT_ASSET_SLOTS_V1` (default on), `MANUAL_COMPARE_THREE_CONCEPTS_V1` (default on when concepts on), `CONCEPT_PREVIEW_CARDS_V1` (UI shows cards when multi-concept plan returns), `FEATURE_VISUAL_FINGERPRINT_V1` (optional fingerprint enrichment still off)

### Required environment variables (names only — never print secrets)

| Variable | Service | Typical state | Redeploy? |
|----------|---------|---------------|-----------|
| `OPENAI_API_KEY` | Text primary | present or missing (check Render) | yes if changed |
| `OPENAI_TEXT_MODEL` / `OPENAI_REQUEST_TIMEOUT_MS` | Text | optional defaults | yes |
| `GEMINI_API_KEY` | Text + image fallback | present or missing | yes |
| `GEMINI_TEXT_MODEL` / image models | Gemini | optional | yes |
| `OPENROUTER_API_KEY` + Riverflow models | Image primary | present or missing | yes |
| `FEATURE_RIVERFLOW_PROVIDER` | Image routing | flag | yes |
| `FIRECRAWL_API_KEY` | Website Intelligence | present or missing | yes |
| `BUSINESS_RESEARCH_PROVIDER` | WI | `firecrawl` when WI on | yes |
| `FEATURE_FIRECRAWL_BUSINESS_SCAN` | WI | default false | yes |
| `FEATURE_POST_REGISTRATION_ONBOARDING` | Onboarding scan | default false | yes |
| `FIRECRAWL_ASSET_DISCOVERY_ENABLED` | WI assets | optional | yes |
| `WEBSITE_ASSET_APPROVAL_ENABLED` | Asset approval | optional | yes |
| `FEATURE_VISUAL_FINGERPRINT_V1` | Fingerprint | optional | yes |
| `APIFY_TOKEN` | Creative Intelligence | present or missing | yes |
| `APIFY_META_ADS_ACTOR_ID` | CI collection | optional default actor | yes |
| `FEATURE_CREATIVE_INTELLIGENCE` | CI jobs + UI paths | default false | yes |
| `CONTENT_CONCEPT_SCORING_V1` | Master concept layer | default false | yes |
| `MANUAL_CONCEPT_GENERATION_V1` | Manual concepts | optional | yes |
| `MANUAL_COMPARE_THREE_CONCEPTS_V1` | Compare 3 | default true *when concepts on* | yes |
| `AUTOPILOT_MULTI_CONCEPT_SELECTION_V1` | Autopilot concepts | optional | yes |
| `CAMPAIGN_SEQUENCE_STRATEGY_V1` | Campaign sequences | optional | yes |
| `DEFERRED_AI_MEDIA_GENERATION_V1` | AI media gate | default on | yes |
| `EXPLICIT_ASSET_SLOTS_V1` | Asset slots | default on | yes |
| `CONCEPT_PREVIEW_CARDS_V1` | Cards flag (UI shows when concepts returned) | optional | yes |
| `CRON_SECRET` / job auth | Cron + internal jobs | required | yes |
| `APP_URL` | Links / callbacks | required | yes |
| Supabase URL + service/anon keys | DB / auth | required | yes |
| Meta / Instagram publish vars | Publishing | as existing | yes |

Do **not** globally flip every flag. Stage: admin workspaces → BrandForge / Influocial / test → beta → wider.

### Flag dependencies

| UI / feature | Needs |
|--------------|--------|
| Inspiration / CI collection | `FEATURE_CREATIVE_INTELLIGENCE` + `APIFY_TOKEN` + worker |
| Website quick/deep scan | `FEATURE_FIRECRAWL_BUSINESS_SCAN` + `FIRECRAWL_API_KEY` (+ onboarding flags) |
| Compare 3 concepts | Concept gen on (`CONTENT_CONCEPT_SCORING_V1` or `MANUAL_CONCEPT_GENERATION_V1`) + `MANUAL_COMPARE_THREE_CONCEPTS_V1` ≠ false |
| Autopilot “Why this post?” metadata | `AUTOPILOT_MULTI_CONCEPT_SELECTION_V1` or master scoring |
| Campaign sequence strategy | `CAMPAIGN_SEQUENCE_STRATEGY_V1` or master scoring |
| Concept preview cards | Backend returns multi-concept plan (flags above) |

Avoid UI-on / worker-off: set flags on the same Render service that runs the embedded worker.

---

## Code completed in this workstream (repository)

### Customer UX
- **Manual Create:** primary **Generate post**; secondary **Compare 3 concepts**
- **Concept preview cards** on plan review; select before single expensive render
- **Why this post?** on project page when Autopilot concept metadata exists
- **Campaign sequence** vertical timeline on campaign detail
- Admin CI **Run now** (was “Queue source”)

### Shared infrastructure
- `createGenerationExecution` + `recordContentGenerationAnalytics` (`lib/content-generation/execution.ts`)
- Quick Create confirm path uses unified execution helper (credits/queue/idempotency)
- Image production router metadata: `requestedProvider`, `providerAttempted`, `providerUsed`, `fallbackUsed`, `fallbackReason`
- Text structured completion same attribution fields

### Prior shipped backend (already on main)
- Exact Meta page monitoring, page resolution migration
- Gemini text/image fallbacks
- Firecrawl website intelligence
- Manual / Autopilot / Campaign strategies + Adsumo concept layer

### Models / systems reused (not duplicated)
- Renderer, templates, asset store, generation queue, approval, publishing, campaigns, CI jobs, WI findings UI

---

## Staged flag rollout (recommended)

1. **Admin test workspaces** — enable CI, Firecrawl, `CONTENT_CONCEPT_SCORING_V1`
2. **Internal brands** — BrandForge, Influocial, dedicated test workspace
3. **Beta** — WI + CI + Manual Compare 3; keep Autopilot auto-publish approval-required
4. **Wider** — after proof matrix metrics

---

## Production proof matrix (must run live)

### A — Creative Intelligence
1. Competitor with page-specific Ads Library URL or numeric page ID  
2. `creative_sources.meta_page_id` set, `exact_page_resolved=true`  
3. Collection SUCCEEDED, `discovered_creatives` > 0  
4. Admin approve pattern  
5. Match + Inspiration recommendation  
6. Generate → draft + QA  

Record: workspace, source ID, job ID, pattern ID, post/project ID, timestamps.

### B — Gemini / image fallback
- Force primary fail in test only (DI / override — **do not break prod keys**)  
- Confirm success + provider attribution in logs/metadata  
- All-fail → customer-safe toast only  

### C — Website Intelligence
- Quick scan → confirm → deep scan → propose → approve/dismiss  
- SaaS / ecommerce / local service page ranking  

### D — Manual Create
- Generate one post  
- Compare 3 → select alternate → one render  

### E — Autopilot
- Three concepts, one winner, one render, Why this post visible  

### F — Campaign
- Sequence visible, regenerate one stage, schedule  

### G — Cost controls
- Concept-only not triple-render charged; deferred AI media; idempotent retries  

---

## Remaining intentional V1 limits

- Sequence editor is a timeline view, not a full canvas with drag/edit-all actions  
- Voice/visual fingerprint influence is minimum viable  
- Autopilot/Campaign still use mode wrappers; shared helper standardises queue/credits for Manual confirm  
- Real E2E proof still requires human production runs with live keys  
- Do **not** mark production complete without matrix evidence  

---

## Deploy steps (operator)

1. Commit + push completion WIP  
2. Redeploy Render **web** (includes embedded worker)  
3. Confirm migrations applied  
4. Enable flags for **one** admin workspace  
5. Run matrix A–G; paste record IDs into this doc  
6. Expand rollout stages  

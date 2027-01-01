# Instagram Harvest Pipeline (Instaloader)

Daily and onboarding pipeline that downloads a customer's recent Instagram posts with the local [Instaloader](https://instaloader.github.io/) CLI, stores the media in our private Supabase bucket, analyses the newest posts with vision, derives reusable `stored_layered` templates, and steers future content generation toward the client's observed style.

## What it does

1. **Resolve profile** (`lib/instagram/resolve-profile.ts`)
   - Uses stored `business_source_records` (`PUBLIC_SOCIAL`) or `brand_sources` Instagram URLs first.
   - Falls back to scanning the brand's website HTML for an account-level Instagram link (skips `/p/`, `/reel/` etc.) and persists the discovery.
2. **Download via Instaloader** (`lib/instagram/instaloader.ts`)
   - Runs `instaloader --no-videos --no-captions --no-compress-json --count N --dirname-pattern {target} --filename-pattern {shortcode}` in a temp directory.
   - Supports optional auth via `INSTALOADER_SESSIONFILE`, `INSTALOADER_LOGIN_USERNAME`, `INSTALOADER_PASSWORD`.
   - Parses Instaloader post JSON sidecars (both legacy GraphQL and normalized Polaris fields).
   - If Instaloader is redirected to Instagram's login page (common for datacenter egress IPs such as Cloud Run without a session file) and `INSTAGRAM_HARVEST_FIRECRAWL_FALLBACK=true`, falls back to public profile posts through Firecrawl Alexandria (`lib/instagram/firecrawl.ts`, requires `FIRECRAWL_API_KEY`). The fallback stores the same 12 posts/media, analyses the newest 5, and derives the same templates; run summaries record `provider: "firecrawl_alexandria"` and `fallbackReason`.
3. **Store posts** (`lib/instagram/collector.ts`)
   - Normalises and uploads JPEG media to the private `instagram-media` bucket at `<workspace>/<brand>/<handle>/<shortcode>.jpg`.
   - Upserts `instagram_posts` keyed by `(profile_id, shortcode)`; records each run in `instagram_harvest_runs`.
4. **Analyse style (last N posts, default 5)**
   - Reuses the vision schema/providers from `lib/onboarding/instagram-visual-analysis.ts`.
   - Aggregates the summary and persists it to `brand_sources.metadata.onboardingVisualAnalysis` and the latest VISUAL `brand_fingerprints.data.instagramStyle`.
5. **Derive templates**
   - Converts analysed post images with `convertImageToBlueprint` into `stored_layered` schemas.
   - Stores them in workspace-scoped `instagram_derived_templates` (approved when quality/reusability thresholds pass).
   - Render with `renderInstagramDerivedTemplate` or the workspace `stored_layered` renderer override (keys prefixed `ig-`).
6. **Steer future content**
   - `lib/instagram/style-context.ts` loads the stored style summary; `generation-service.ts` injects `instagramStylePromptInstruction` into creative strategy, brief copy instructions, and brand visual style.

## Onboarding

When `FEATURE_INSTAGRAM_HARVEST=true`:

- Onboarding previews (`lib/onboarding/preview-service.ts`) run `syncOnboardingInstagram`, downloading the last **12** posts, analysing the last **5**, and deriving templates before preview generation. Legacy Firecrawl/Graph analysis is only used if the Instaloader sync did not run.
- Post-payment jobs (`lib/onboarding/post-payment-jobs.ts`) also run the sync asynchronously. Both paths fail open.

## Daily schedule

- Route: `POST/GET /api/cron/instagram-harvest` protected by `Authorization: Bearer ${CRON_SECRET}`.
- Cloud Scheduler registration in `scripts/deploy-cloud-run-web.sh` creates a daily 04:30 UTC job with a 30-minute deadline when `CRON_SECRET` is set.
- Local/manual run:

```bash
npm run instagram:harvest -- --brand=<brand-uuid> --handle=brandhandle
npm run instagram:harvest -- --brand=<brand-uuid> --website=https://brand.com
```

Requires Next server env vars (for example `NEXT_PUBLIC_SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, vision keys).

## Environment

| Variable | Default | Purpose |
| --- | --- | --- |
| `FEATURE_INSTAGRAM_HARVEST` | `false` | Master feature flag |
| `INSTALOADER_BIN` | `instaloader` (falls back to `/opt/homebrew/bin/instaloader`) | Instaloader executable |
| `INSTALOADER_SESSIONFILE` | – | Instaloader session file for authenticated access |
| `INSTALOADER_LOGIN_USERNAME` | – | Optional login username |
| `INSTALOADER_PASSWORD` | – | Optional password (prefer session file) |
| `INSTAGRAM_HARVEST_COUNT` | `12` | Newest posts downloaded per sync |
| `INSTAGRAM_STYLE_ANALYSIS_POSTS` | `5` | Newest posts analysed for style |
| `INSTAGRAM_DERIVED_TEMPLATE_LIMIT` | `3` | Max new templates derived per sync |
| `INSTAGRAM_HARVEST_TIMEOUT_MS` | `120000` | Per-profile Instaloader timeout (daily cron rotates 10 profiles/run) |
| `INSTAGRAM_HARVEST_FIRECRAWL_FALLBACK` | `true` | Use Firecrawl Alexandria public posts when Instaloader hits Instagram's login redirect |
| `INSTAGRAM_ANALYSIS_VISION_MODEL` | `gemini-3.1-flash-lite` | Vision model |

## Data model

Migration: `supabase/migrations/20261231152606_instagram_harvest_pipeline.sql`

- `instagram_profiles` — tracked profiles per workspace/brand.
- `instagram_posts` — imported posts + per-post analysis and storage path.
- `instagram_derived_templates` — workspace-scoped `stored_layered` templates.
- `instagram_harvest_runs` — sync audit trail.
- Private storage bucket `instagram-media` with workspace-member read and editor write policies.

All tables enforce workspace/brand tenant matching and RLS. Client media stays in the private bucket and is never added to the global `templates` / `template_references` library.

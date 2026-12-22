# BrandForge

BrandForge is an AI content employee for small businesses. It learns a business and its visual identity, produces versioned branded creative, and manages the approval, scheduling and Instagram publishing workflow.

The product name is centralised in `lib/config/product.ts` so it can be renamed later.

## Foundation included

- Next.js App Router, React, TypeScript, Tailwind CSS and shadcn-style components
- Supabase Auth, Postgres, private Storage, workspace tenancy and RLS
- Workspace and brand onboarding with safe website analysis and manual fallback
- Structured OpenAI strategy/copy and image provider boundaries
- Deterministic mock providers and server-side Sharp composition
- Persisted projects, jobs, usage events, immutable versions and downloads
- Composio-managed Instagram OAuth for Business and Creator accounts
- Operational Posts library with drafts, approvals, schedules and publish results
- Month calendar, dashboard pipeline summary and workspace autopilot preferences
- Two-step Instagram publishing through Composio with a retry-safe media container
- Protected scheduled-publishing endpoint for Google Cloud Scheduler
- Typed Remotion 1080×1920 brand-motion composition and Player component

## Local setup

1. Use Node.js 20.11 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and add the required values.
4. Create a Supabase project and apply the SQL files in `supabase/migrations` in filename order.
5. Confirm the private `brandforge-assets` bucket exists after migration.
6. Run `npm run dev`.

Useful development commands:

```bash
npm run dev
npm run typecheck
npm test
npm run build
npm run remotion:studio
```

## AI modes

Set `AI_MOCK_MODE=true` for deterministic local development. Mock mode still runs the real validation, rendering, persistence, asset upload and versioning pipeline; it does not call paid AI APIs.

For real generation, set `AI_MOCK_MODE=false`, provide `OPENAI_API_KEY`, and configure the central text and image model variables.

## Instagram OAuth

Add a server-only Composio project API key and the Instagram auth-config ID from `.env.example`. Users connect from Settings. BrandForge stores only connection IDs and account metadata; OAuth tokens remain in Composio.

The Instagram auth config only needs identity/basic account access plus content publishing. Comment and direct-message management permissions are not used by the MVP.

## Google Cloud Run deployment

Deployments are configured in `cloudbuild.yaml` (building and deploying `brandforge-web` and `brandforge-worker` to Cloud Run).

Add every required value from `.env.example` to the Cloud Run services. Keep the service-role, OpenAI, Composio and cron values server-only.

Create Google Cloud Scheduler jobs calling the protected endpoints with your `CRON_SECRET`:

```bash
curl -fsS -H "Authorization: Bearer $CRON_SECRET" "$APP_URL/api/cron/publish"
```

The Cloud Run web service and Cloud Scheduler jobs must use the same `CRON_SECRET`.

## Known limitations

- A live Supabase project is required for the authenticated end-to-end flow.
- Generation currently runs within a server request while persisting explicit job states; a dedicated background generation worker is the next scaling milestone.
- Remotion provides the first motion composition, Studio workflow and browser Player. Cloud MP4 rendering is not wired yet.
- Instagram OAuth supports professional Business and Creator accounts managed through Meta, not personal accounts.
- Instagram publishing currently supports the image-post format produced by BrandForge. Reels and carousels are not part of this MVP.

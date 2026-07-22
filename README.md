# BrandForge

BrandForge is an AI Creative Employee for small businesses. It learns a business and its visual identity, accepts a plain-language marketing brief, and produces versioned branded creative.

The product name is centralised in `lib/config/product.ts` so it can be renamed later.

## Foundation included

- Next.js App Router, React, TypeScript, Tailwind CSS and shadcn-style components
- Supabase Auth, Postgres, private Storage, workspace tenancy and RLS
- Workspace and brand onboarding with safe website analysis and manual fallback
- Structured OpenAI strategy/copy and image provider boundaries
- Deterministic mock providers and server-side Sharp composition
- Persisted projects, jobs, usage events, immutable versions and downloads
- Composio-managed Instagram OAuth for Business and Creator accounts
- Typed Remotion 1080×1920 brand-motion composition and Player component

## Local setup

1. Use Node.js 20.11 or newer.
2. Run `npm install`.
3. Copy `.env.example` to `.env.local` and add the required values.
4. Create a Supabase project and apply the SQL files in `supabase/migrations` in filename order.
5. Confirm the private `brandforge-assets` bucket exists after migration.
6. Run `npm run dev`.

Useful commands:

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

The current Composio auth config is a managed OAuth configuration named `BrandForge Instagram OAuth`. Add a server-only Composio project API key and the auth-config ID from `.env.example`. Users connect from Settings. BrandForge stores only connection IDs and account metadata; OAuth tokens remain in Composio.

Publishing is not enabled yet. Connection and publishing are intentionally separate permissions and workflows.

## Known limitations

- A live Supabase project is required for the authenticated end-to-end flow.
- Generation currently runs within a server request while persisting explicit job states; a durable worker lease/claim loop is the next reliability milestone.
- Remotion provides the first motion composition, Studio workflow and browser Player. Cloud MP4 rendering is not wired yet.
- Instagram OAuth supports professional Business and Creator accounts managed through Meta, not personal accounts.
- Social publishing remains disabled until explicit approval, quota checks and a two-step publish job are implemented.

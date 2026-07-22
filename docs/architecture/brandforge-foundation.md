# BrandForge foundation architecture

The application is split into UI, domain contracts and provider implementations. UI code does not call Supabase, OpenAI or Composio directly when business logic is involved.

Core contracts live in `lib/domain/services.ts`: authentication, brand and creative repositories, asset storage, website analysis, creative intelligence, image generation, static rendering, motion rendering and social connections.

Supabase is the first infrastructure implementation. Every business record is workspace-scoped. RLS is a second enforcement layer; server services also call `requireWorkspaceAccess()` and never accept an unchecked workspace ID from the browser. Service-role credentials remain server-only.

Static assets use private Supabase Storage keys beneath `workspaces/{workspaceId}`. Signed URLs are created only after membership checks. Generated binaries never live in Postgres.

BrandForge naming and copy are centralised where practical so the temporary product name can be replaced without changing provider or domain boundaries.

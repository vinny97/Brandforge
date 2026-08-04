# Conversion onboarding — production E2E checklist

Use after deploy of Phases A–E and migration `202608040004`.

## Flags (Render)

```bash
FEATURE_CONVERSION_ONBOARDING_V1=true
NEXT_PUBLIC_FEATURE_CONVERSION_ONBOARDING_V1=true
# Optional staged rollout (empty = all workspaces):
# CONVERSION_ONBOARDING_WORKSPACE_ALLOWLIST=<uuid>,<uuid>
FEATURE_CREATIVE_INTELLIGENCE=true   # market / competitors step
FEATURE_FIRECRAWL_BUSINESS_SCAN=true
FEATURE_POST_REGISTRATION_ONBOARDING=true
```

## Happy path

| # | Action | Pass criteria | Record |
|---|--------|---------------|--------|
| 1 | Landing → enter real domain | Business name/logo/description preview | session claim token |
| 2 | Create account / claim (`/signup?onboardingClaim=…`) | Website preserved; no re-entry of domain | workspace + brand IDs |
| 3 | Confirm core business | Saves confirmed facts | — |
| 4 | Preferences (frequency, priorities, approval, visual) | Saved on `workspace_onboarding` | prefs row |
| 5 | Competitors (if CI on) | Keep/skip; continues to creating | source IDs |
| 6 | Creating progressive UI | Discoveries update | runId if present |
| 7 | Preview | **3 posts with real images** (not purple-only); upgrade **hidden until ready** | batch + 3 project IDs |
| 8 | Upgrade CTA | Sets `AWAITING_UPGRADE`; subscribe path | analytics event |
| 9 | Home | Activation strip with posts | — |
| 10 | Calendar | Seeded posts + planned ideas panel | post IDs |

## Admin

- `/internal/conversion-onboarding` — sessions, batches, events
- Failures must not leave customer on blank `/app` (redirect fix `2db018e`)

## Do not claim complete until

A real domain finishes steps 1–10 with persisted IDs and three publishable-quality renders.

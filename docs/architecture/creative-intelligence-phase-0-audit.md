# Creative Intelligence — Phase 0 audit

This audit maps the Competitor Creative Intelligence plan onto the systems
already in BrandForge. It is deliberately implementation-focused: Phase 1
extends these systems instead of creating a second content pipeline.

## Reusable systems

| Plan concern                               | Existing BrandForge system                                                               | Phase 1 decision                                                                                              |
| ------------------------------------------ | ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Workspace, brand and permissions           | `workspaces`, `brands`, workspace access helpers and RLS                                 | Every source, run and discovered record remains workspace and brand scoped.                                   |
| Onboarding and business context            | Business research, brand knowledge, products/services and visual fingerprint             | Later competitor suggestions should use this confirmed context; Phase 1 does not delay onboarding.            |
| Customer assets and rendering              | Asset policy, approved asset library, templates, carousel renderer and creative projects | Source media is never sent to the renderer. Pattern-backed content uses the normal customer-asset flow.       |
| Content approval, scheduling and Autopilot | Creative projects, campaign workflow, publishing jobs and Autopilot                      | Phase 1 does not create a parallel approval or publishing state machine.                                      |
| Background work                            | `generation_jobs`, worker claiming/retry lifecycle and cron routes                       | Collection work is queued as ordinary, idempotent jobs.                                                       |
| Internal review                            | Internal admin layout, testing centre and server actions                                 | Internal users review sources/runs and later approve safe abstractions.                                       |
| Flags and cost controls                    | Environment feature flags, job records and existing billing telemetry                    | The global Creative Intelligence flag remains off by default; collection runs retain an auditable cost field. |

## Existing foundation

The repository already contained an initial Creative Intelligence vertical
slice: source records, discovered creative records, analysis/pattern tables,
an Apify collector, job handlers, a weekly scheduler, an Inspiration page and
an internal pattern-review page. This is a good base, but it mixed provider
details into the domain service and did not persist enough collection lifecycle
state for safe operational use.

## Phase 1 extensions

Phase 1 adds the missing operational foundation:

1. Explicit Meta page identity and library URL fields on a competitor source.
2. Source-owned collection settings and lifecycle state, including no-ad and
   persistent-error handling.
3. A tenant-scoped collection-run audit record.
4. A provider contract so an Apify actor can be replaced without changing the
   source, job or generation model.
5. A basic internal source/run view and a customer-facing source form that can
   store a Meta Ad Library URL and page ID.

## Data-model and migration risks

- The existing `creative_sources` and `discovered_creatives` tables are already
  in use, so additions are nullable or have safe defaults; no table is renamed
  or replaced.
- Historical `last_refresh_*` fields remain populated for compatibility while
  the new `collection_*` fields become the authoritative operational state.
- Global creative patterns intentionally remain separate from raw source data.
  Raw ads are tenant-scoped; only an approved, abstract pattern can become
  reusable.
- The provider contract deliberately does not assume a particular Apify actor
  schema. The chosen actor must be verified with a small real-page proof of
  concept before enabling the flag in production.

## Deferred to later phases

Competitor suggestion during onboarding, page resolution, automated
eligibility scoring, pattern merging, pattern generation, performance learning
and Autopilot selection remain later work. Phase 1 only makes source setup and
collection safe, observable and replaceable.

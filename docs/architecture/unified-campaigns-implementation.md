# Unified Campaigns implementation plan

**Status:** C0 complete; C1 capability registry, C2 Autopilot credit safety, C3 Campaign transitions, C4 campaign-channel foundation, C5 execution-slot foundation, and C6 legacy Autopilot linkage implemented
**Scope:** architecture and delivery plan only. This document does not authorise a schema, product, or behaviour change by itself.

## 1. Validated audit findings

The following findings were re-checked against the repository on 2026-07-28.

| Finding                                                                      | Evidence                                                                                                                  | Decision / correction                                                                                                                                                                                                                                               |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Campaigns already persist strategy and editorial items.                      | `supabase/migrations/202607230001_production_expansion.sql`, `app/actions/brandforge-production.ts`                       | Keep `campaigns` and `campaign_items`; expand them instead of introducing a third planning domain. The present campaign flow is a one-off AI plan followed by manual item generation.                                                                               |
| The current Weekly Plan is a separate per-brand Autopilot system.            | `supabase/migrations/202607270003_autopilot_plans.sql`, `app/actions/autopilot.ts`, `lib/content/autopilot-planner.ts`    | Treat it as a legacy execution/configuration path during migration, not the strategic source of truth for new Campaigns.                                                                                                                                            |
| Autopilot has a master-set and platform-variant shape, but it is plan-bound. | `autopilot_content_sets.plan_id` is required; variants are keyed by set and provider.                                     | Do not stretch these tables into the generic Campaign execution model. Their required one-plan-per-brand relationship conflicts with multiple concurrent campaigns. Introduce one clearly named campaign execution abstraction in C5, then link the legacy records. |
| Static creative generation is a working, credit-led worker path.             | `lib/creatives/generation-service.ts`, `workers/brandforge-worker.ts`, `lib/billing/credits.ts`                           | Reuse it for the MVP; do not make reels, carousels, or AI video part of the foundation.                                                                                                                                                                             |
| Only the Instagram publisher is operational.                                 | `lib/social/instagram-publisher.ts`, `lib/social/composio.ts`                                                             | The capability policy must advertise automatic publishing only for supported Instagram media after connection validation. Facebook, LinkedIn, X, TikTok, and YouTube must stay draft-only or blocked until a verified adapter exists.                               |
| Autopilot creates `CREATIVE_PLANNING` jobs without reserving credits.        | `lib/content/autopilot-planner.ts` inserts the job directly; the worker later finalizes/reverses the job idempotency key. | This is a real billing gap. C2 is deliberately scheduled before recurring Campaign execution.                                                                                                                                                                       |
| The worker only handles `CREATIVE_PLANNING` and `WEBSITE_ANALYSIS`.          | `workers/brandforge-worker.ts`                                                                                            | No new job type may be queued before its handler is implemented and tested.                                                                                                                                                                                         |
| `social_posts` is the operational calendar/publishing queue.                 | `lib/content/post-service.ts`, social schema and Instagram publisher                                                      | Retain it as the canonical schedule and publishing-result record. Do not migrate to the unused `publishing_jobs` table merely because it exists.                                                                                                                    |
| Existing content-format/platform support is uneven.                          | `lib/domain/types.ts`, `lib/ai/providers.ts`, campaign action                                                             | Static sizes are implemented; the existing campaign action exposes Facebook/LinkedIn/TikTok but some output-format and publish paths are incomplete. Capabilities must be based on end-to-end behaviour, not labels in a form.                                      |
| Migration version prefix collision exists.                                   | `supabase/migrations/202607270002_annual_billing_interval.sql` and `202607270002_linkedin_social_connection.sql`          | Do not rename an already-applied migration blindly. First reconcile local names with remote migration history; all future migration filenames must use a unique monotonic version.                                                                                  |

Additional constraints observed during the audit:

- All new domain records must carry `workspace_id` and `brand_id`, and server actions must retain explicit `requireWorkspaceAccess()` checks alongside RLS.
- `creative_projects.platform` currently has a restrictive platform check and must not be assumed to accept every connected provider.
- `campaign_items` is useful editorial intent, but its free-form status is not sufficient for recurring execution or scheduling idempotency.
- Pre-existing Remotion edits and `public/launch-content/` were present in the worktree while this plan was written and are out of scope.

## 2. Executive architecture decision

**Campaigns become the strategic source of truth.** A Campaign states what the brand is trying to achieve, when it applies, its budget guardrails, and its overall lifecycle. A `campaign_channel` states how that Campaign should execute on one platform: cadence, formats, connection, requested mode, and effective mode.

**Autopilot becomes an execution mode, not a second planner.** It is enabled per campaign channel only when the centralized capability policy permits it. `DRAFT`, `APPROVAL`, and `AUTOPILOT` are execution choices, not separate products. Multiple active campaigns may exist for one brand and share the same global posting calendar.

The existing Weekly Plan tables remain live during a staged compatibility period. Each legacy plan is represented by a linked Campaign and channels without moving or deleting scheduled content. New Campaigns use the campaign domain; legacy reads continue through adapters until the rollout is proven. This preserves the visible Autopilot experience while preventing additional planner concepts.

The proposed execution table is justified rather than duplicated: `autopilot_content_sets` is explicitly and non-nullably tied to an `autopilot_plan`, which is unique per brand. It cannot represent multiple campaigns safely. `campaign_execution_slots` will be the single generic materialization record for a Campaign channel at one scheduled instant. `social_posts` remains the calendar/publishing record and a slot creates at most one post per execution revision.

## 3. Domain ownership

| Concept                                                        | Source of truth                                                                | Notes                                                                                                   |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| Campaign goal, promotion, audience, dates, priority and budget | `campaigns`                                                                    | Brand-scoped, workspace-owned strategic record.                                                         |
| Campaign status                                                | `campaigns.status` through transition service                                  | No direct arbitrary writes in new paths.                                                                |
| Channel strategy                                               | `campaign_channels`                                                            | One row per campaign/provider.                                                                          |
| Cadence and posting windows                                    | `campaign_channels`                                                            | A channel owns frequency, days/windows and timezone override; campaign/brand default applies when null. |
| Publishing mode                                                | `campaign_channels.requested_publishing_mode` and `.effective_publishing_mode` | Effective mode is policy-derived and persisted with its reason.                                         |
| Platform capability                                            | `lib/social/capabilities.ts` registry/resolver                                 | Code policy is canonical; a connection changes the resolved result, not the declared capability.        |
| Execution slot                                                 | `campaign_execution_slots`                                                     | Exactly one materialized execution intent for a channel, normalized time and revision.                  |
| Editorial item                                                 | `campaign_items`                                                               | Human/AI editorial plan; optionally linked to one channel and one execution slot.                       |
| Generated asset and version                                    | `creative_projects`, `creative_versions`, `assets`                             | Existing creative lifecycle remains canonical.                                                          |
| Calendar schedule and publishing result                        | `social_posts`                                                                 | Existing scheduling/publisher status remains canonical.                                                 |
| Credits and reservations                                       | existing credit ledger/RPCs                                                    | The reservation idempotency key is attached to each executable generation slot/job.                     |
| Business facts and provenance                                  | `brand_facts`, `brand_sources`, existing Brand Knowledge tables                | Only confirmed/high-confidence facts can become unattended claims.                                      |
| Opportunities                                                  | existing opportunity/context-hub entities                                      | Recommendations only until user acceptance.                                                             |
| Campaign memory                                                | `campaign_memory` (new, compact)                                               | A bounded, campaign-scoped learning projection; source records remain posts/items/reviews.              |

## 4. Target data model

### 4.1 Campaigns: extend the existing table

Keep existing fields and add only additive, nullable/defaulted fields in a later migration:

| Field                                                      | Type / constraint                                                      | Purpose                                                                    |
| ---------------------------------------------------------- | ---------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| `execution_type`                                           | constrained text: `MANUAL`, `SCHEDULED`, `AUTOPILOT`; default `MANUAL` | Clarifies whether the campaign may materialize slots automatically.        |
| `priority`                                                 | `smallint`, default `50`, check `0..100`                               | Deterministic collision tie-breaker.                                       |
| `timezone`                                                 | nullable `text`                                                        | Defaults to brand/workspace timezone when null.                            |
| `monthly_credit_cap`                                       | nullable non-negative integer                                          | Hard campaign spending boundary; null means workspace balance only.        |
| `credit_estimate`                                          | `jsonb`, default `{}`                                                  | Last displayed estimate and registry version; never the billing authority. |
| `strategy_revision`                                        | `integer`, default `1`                                                 | Increments when a schedule-relevant campaign/channel edit is accepted.     |
| `activated_at`, `paused_at`, `completed_at`, `archived_at` | nullable `timestamptz`                                                 | Auditable lifecycle timestamps.                                            |
| `legacy_autopilot_plan_id`                                 | nullable unique FK to `autopilot_plans(id)`                            | Compatibility mapping only; one legacy plan maps to one campaign.          |

Target lifecycle values: `DRAFT`, `GENERATING_PREVIEW`, `READY`, `ACTIVE`, `PAUSED`, `COMPLETED`, `ARCHIVED`, `FAILED`. Existing values (`PLANNING`, `GENERATING`, `REVIEW`, `APPROVED`) remain accepted during dual-read and are mapped by the transition adapter before a later constraint tightening.

Indexes: `(workspace_id, brand_id, status)`, `(brand_id, status, start_date, end_date)`, `(workspace_id, legacy_autopilot_plan_id)` unique where non-null. Keep the existing date-order check.

### 4.2 New `campaign_channels`

One channel is one campaign/provider strategy, not a connection record.

| Field                                     | Type / constraint                                                                                                    |
| ----------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `id`                                      | UUID primary key                                                                                                     |
| `workspace_id`, `brand_id`, `campaign_id` | non-null FKs to workspace, brand, campaign; cascade campaign deletion                                                |
| `provider`                                | `social_provider` (or a new constrained provider type only after reconciling all supported values)                   |
| `connection_id`                           | nullable FK `social_connections(id)` `on delete set null`                                                            |
| `status`                                  | constrained text: `DRAFT`, `READY`, `ACTIVE`, `PAUSED`, `BLOCKED`, `COMPLETED`, `FAILED`                             |
| `requested_publishing_mode`               | `DRAFT`, `APPROVAL`, `AUTOPILOT`                                                                                     |
| `effective_publishing_mode`               | same values; set only by capability resolution                                                                       |
| `capability_reason`                       | nullable safe user-facing text/code, not raw provider errors                                                         |
| `formats`                                 | `text[]`, default `{}`; validate against format registry at the server boundary                                      |
| `cadence`                                 | `jsonb`, non-null default `{}`; versioned shape: posts/week, days, local windows, minimum gap, max/week              |
| `strategy`                                | `jsonb`, non-null default `{}`; validated AI/user strategy with prompt/version metadata kept separately where needed |
| `timezone`                                | nullable text                                                                                                        |
| `schedule_revision`                       | integer default `1`                                                                                                  |
| `paused_at`, `created_at`, `updated_at`   | timestamps                                                                                                           |

Constraints and indexes:

- `unique (campaign_id, provider)` prevents two competing strategies for the same Campaign and provider.
- Composite consistency is enforced in service validation and a database trigger/RPC: `campaign_id`, `workspace_id`, and `brand_id` must agree; if non-null, `connection_id` must belong to the same workspace and provider.
- Index `(workspace_id, brand_id, status)`, `(campaign_id, status)`, `(connection_id)`, and partial `(status) where status in ('ACTIVE','READY')`.
- RLS: members may select only via `is_workspace_member(workspace_id)`; Owner/Admin/Editor may write through `has_workspace_role`; no client-side direct service-role assumption.

### 4.3 Existing `campaign_items`: editorial layer

Retain `project_id`, planned date, sequence, brief and historic status. Add nullable `campaign_channel_id` FK, nullable `execution_slot_id` FK, `format`, `planning_revision`, `source_type` (`MANUAL`, `AI_PREVIEW`, `OPPORTUNITY`, `BUSINESS_UPDATE`, `LEGACY_AUTOPILOT`) and a constrained status in a future compatibility migration. Keep historic records valid: neither new link is required.

### 4.4 New `campaign_execution_slots`

This is the only new generic recurring-execution abstraction. It represents **one proposed or materialized run for one campaign channel at one normalized instant**, not a second editorial planner.

| Field                                                                        | Type / constraint                                                                                                                           |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                                                                         | UUID primary key                                                                                                                            |
| `workspace_id`, `brand_id`, `campaign_id`, `campaign_channel_id`             | non-null scoped FKs                                                                                                                         |
| `campaign_item_id`                                                           | nullable FK; present for a preview item selected for execution                                                                              |
| `scheduled_for`                                                              | non-null `timestamptz` (UTC)                                                                                                                |
| `local_schedule_key`                                                         | non-null text: local date/time, timezone and channel revision source                                                                        |
| `slot_revision`                                                              | non-null integer, default `1`                                                                                                               |
| `idempotency_key`                                                            | non-null unique text                                                                                                                        |
| `status`                                                                     | `PROPOSED`, `MATERIALIZED`, `QUEUED`, `GENERATING`, `NEEDS_APPROVAL`, `SCHEDULED`, `PUBLISHED`, `SKIPPED`, `CANCELLED`, `BLOCKED`, `FAILED` |
| `format`, `effective_publishing_mode`                                        | non-null constrained text snapshots                                                                                                         |
| `project_id`, `creative_version_id`, `social_post_id`, `generation_job_id`   | nullable FKs to existing operational records                                                                                                |
| `credit_reservation_key`                                                     | nullable unique text; matches the ledger RPC idempotency key                                                                                |
| `skip_reason`, `blocked_reason`, `failure_code`                              | nullable safe codes/text                                                                                                                    |
| `user_modified_at`, `skipped_at`, `cancelled_at`, `created_at`, `updated_at` | timestamps                                                                                                                                  |
| `metadata`                                                                   | non-null `jsonb` default `{}`; safe strategy/collision provenance only                                                                      |

Constraints and indexes:

- `unique (campaign_channel_id, local_schedule_key, slot_revision)` plus the independent unique idempotency key.
- `scheduled_for` is indexed with `status`; `(campaign_id, status, scheduled_for)` supports campaign views; `(workspace_id, scheduled_for)` supports calendar reconciliation.
- A `social_post_id` is unique where non-null, preventing two slots from claiming one calendar post.
- A slot can never be materialized for a channel whose scoped campaign/brand/workspace do not match; enforce this in a security-definer validation function or trigger alongside server validation.
- RLS mirrors `campaign_channels` through the stored workspace ID.

### 4.5 `social_posts`, jobs, activity and memory

- Add nullable `campaign_id`, `campaign_channel_id`, `execution_slot_id`, `format`, `requested_publishing_mode`, and `effective_publishing_mode` to `social_posts`. Historic posts retain null links. Add indexes `(campaign_id, scheduled_for)`, `(campaign_channel_id, status, scheduled_for)`, and unique `execution_slot_id where not null`.
- Add nullable `campaign_channel_id` and `execution_slot_id` to `generation_jobs`. Preserve existing `campaign_id` and do not add job types until the worker supports them.
- Reuse `autopilot_activity_events` through an adapter only for legacy plans. Add `campaign_activity_events` with `workspace_id`, `brand_id`, `campaign_id`, nullable channel/slot/post links, typed event, safe message, metadata, actor, timestamp. Index `(campaign_id, created_at desc)` and apply scoped RLS.
- Add `campaign_memory` only in C17: `workspace_id`, `brand_id`, `campaign_id`, nullable channel ID, `memory_type`, compact text/value JSON, source IDs, fingerprint, `expires_at`, timestamps, and `unique (campaign_id, memory_type, fingerprint)`.

### 4.6 Format registry

No format becomes user-selectable because its enum exists. The initial registry is conceptual: `TEXT`, `IMAGE`, `CAROUSEL`, `NATIVE_PHOTO_SLIDESHOW`, `LIGHTWEIGHT_MOTION_VIDEO`, `UPLOADED_VIDEO`, `GENERATED_AI_VIDEO`, `THREAD`. In the foundation, only a proven static-image entry is executable. Carousel, Remotion, uploads, threads and AI video remain unavailable until their complete provider, render, review and publish path exists.

## 5. State transitions

All transitions occur through domain services and record an activity event. Legacy read adapters may translate old statuses but must not bypass the new transition checks.

### Campaign

| From                 | Allowed to                                  | Guard                                                                                         |
| -------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------- |
| `DRAFT`              | `GENERATING_PREVIEW`, `ARCHIVED`            | Valid goal, brand scope and editor access.                                                    |
| `GENERATING_PREVIEW` | `READY`, `FAILED`, `DRAFT`                  | Preview planner result/terminal failure.                                                      |
| `READY`              | `ACTIVE`, `DRAFT`, `ARCHIVED`               | At least one viable channel, estimate/cap validation, initial slots recoverably materialized. |
| `ACTIVE`             | `PAUSED`, `COMPLETED`, `FAILED`, `ARCHIVED` | Pause stops future materialization; archive is guarded if active slots remain.                |
| `PAUSED`             | `ACTIVE`, `COMPLETED`, `ARCHIVED`           | Resume re-resolves capabilities and replenishes only missing slots.                           |
| `COMPLETED`          | `ARCHIVED`, `DRAFT`                         | Reopen to draft only through explicit revision.                                               |
| `FAILED`             | `DRAFT`, `GENERATING_PREVIEW`, `ARCHIVED`   | Safe recovery path; preserve failure reason.                                                  |

### Campaign channel

| From      | Allowed to                                 | Guard                                                                |
| --------- | ------------------------------------------ | -------------------------------------------------------------------- |
| `DRAFT`   | `READY`, `BLOCKED`, `COMPLETED`            | Valid provider/format/cadence; resolver has run.                     |
| `READY`   | `ACTIVE`, `PAUSED`, `BLOCKED`, `COMPLETED` | Campaign active, effective mode accepted, required connection valid. |
| `ACTIVE`  | `PAUSED`, `BLOCKED`, `COMPLETED`, `FAILED` | Connection loss becomes `BLOCKED`; no new slots.                     |
| `PAUSED`  | `ACTIVE`, `BLOCKED`, `COMPLETED`           | Re-resolve capability first.                                         |
| `BLOCKED` | `READY`, `ACTIVE`, `PAUSED`, `COMPLETED`   | Exact blocker resolved; do not implicitly change requested mode.     |
| `FAILED`  | `READY`, `PAUSED`, `COMPLETED`             | Explicit retry/revision only.                                        |

### Execution slot

| From                                                                | Allowed to                                                                 | Guard                                                                                    |
| ------------------------------------------------------------------- | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `PROPOSED`                                                          | `MATERIALIZED`, `SKIPPED`, `CANCELLED`, `BLOCKED`                          | Deterministic conflict/capability/cap check.                                             |
| `MATERIALIZED`                                                      | `QUEUED`, `NEEDS_APPROVAL`, `SCHEDULED`, `SKIPPED`, `CANCELLED`, `BLOCKED` | Existing approved asset may bypass generation; otherwise reserve credit before `QUEUED`. |
| `QUEUED`                                                            | `GENERATING`, `FAILED`, `BLOCKED`, `CANCELLED`                             | Implemented worker job only.                                                             |
| `GENERATING`                                                        | `NEEDS_APPROVAL`, `SCHEDULED`, `FAILED`, `BLOCKED`                         | Finalize the reservation exactly once on success; reverse only terminal failures.        |
| `NEEDS_APPROVAL`                                                    | `SCHEDULED`, `SKIPPED`, `CANCELLED`, `QUEUED`                              | Approval/reject/regenerate action is audited.                                            |
| `SCHEDULED`                                                         | `PUBLISHED`, `FAILED`, `SKIPPED`, `CANCELLED`                              | Publisher adapter’s verified result governs publish/failure.                             |
| terminal (`PUBLISHED`, `SKIPPED`, `CANCELLED`, `BLOCKED`, `FAILED`) | no automatic transition                                                    | A fresh revision/new local key is required for regeneration.                             |

## 6. Capability-policy design

Create the first pure policy module in `lib/social/capabilities.ts`, with types in `lib/social/capability-types.ts`. It has no provider calls and no UI dependency. Connection inspection is supplied as input so policy remains testable.

```ts
export type SocialProvider =
  | "INSTAGRAM"
  | "FACEBOOK"
  | "LINKEDIN"
  | "TWITTER"
  | "TIKTOK"
  | "YOUTUBE";

export type CampaignFormat =
  | "TEXT"
  | "IMAGE"
  | "CAROUSEL"
  | "NATIVE_PHOTO_SLIDESHOW"
  | "LIGHTWEIGHT_MOTION_VIDEO"
  | "UPLOADED_VIDEO"
  | "GENERATED_AI_VIDEO"
  | "THREAD";

export type PublishingMode = "DRAFT" | "APPROVAL" | "AUTOPILOT";
export type CapabilityState =
  | "ALLOWED"
  | "DOWNGRADED"
  | "DRAFT_ONLY"
  | "BLOCKED";

export interface ConnectionCapabilityInput {
  id?: string;
  status: "MISSING" | "ACTIVE" | "EXPIRED" | "REVOKED" | "UNKNOWN";
  publisherAvailable: boolean;
}

export interface FormatCapability {
  format: CampaignFormat;
  canPlan: boolean;
  canGenerate: boolean;
  canSchedule: boolean;
  canPublish: boolean;
  requiresUserMedia: boolean;
  requiresApproval: boolean;
  allowsAutopilot: boolean;
  generationCreditAction?: CreditAction;
  fallbackFormat?: CampaignFormat;
}

export interface CapabilityResolution {
  provider: SocialProvider;
  format: CampaignFormat;
  requestedMode: PublishingMode;
  effectiveMode: PublishingMode;
  state: CapabilityState;
  code: string;
  message: string;
  capability: FormatCapability;
}

export function resolvePublishingCapability(input: {
  provider: SocialProvider;
  format: CampaignFormat;
  requestedMode: PublishingMode;
  connection: ConnectionCapabilityInput;
}): CapabilityResolution;
```

Initial honest policy:

| Provider/format            | Planning/generation                                                                | Effective mode policy                                                                                                                                                                    |
| -------------------------- | ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Instagram static image     | Available through the current image worker                                         | `AUTOPILOT` only with active compatible connection and verified current Instagram publisher; `APPROVAL` otherwise where the schedule path is valid; no unsupported carousel/video claim. |
| Facebook static image      | Planning/static generation may be represented, but no verified automatic publisher | Request downgrades to `DRAFT`; show a manual action, never call it scheduled/published automatically.                                                                                    |
| LinkedIn and X static/text | Planning may be represented; no verified publisher                                 | `DRAFT` only until adapter exists.                                                                                                                                                       |
| TikTok                     | Current user-upload flow is not a scheduled campaign publisher                     | `DRAFT` / user-media-required; no unattended video or slideshow claim.                                                                                                                   |
| YouTube                    | No generation or publisher path for Shorts                                         | `BLOCKED` for unsupported autonomous formats; draft planning may only be exposed after a real manual handoff is defined.                                                                 |
| All advanced formats       | Not end-to-end operational                                                         | `BLOCKED` or a declared fallback static image; never silently substitute a format without user-visible explanation.                                                                      |

The resolver may downgrade `AUTOPILOT` to `APPROVAL` when the format requires review, and to `DRAFT` when generation exists but a publisher does not. It returns `BLOCKED` when no safe format/workflow exists. The requested mode is preserved for UI explanation; only the effective mode is executed.

## 7. Credit lifecycle and partial-failure recovery

Every executable creative generation must use one shared service, proposed as `lib/content/create-generation-job.ts`. It owns the transaction/recoverable sequence; planners may never insert a chargeable job directly.

1. Materialization derives a stable slot key: `campaign-slot:{channelId}:{localScheduleKey}:r{slotRevision}`.
2. The service derives a stable reservation/job key: `{slotKey}:generation:v{generationVersion}`.
3. It validates campaign/channel/slot state, capability and campaign cap against the credit ledger before any job insertion.
4. It calls `reserveCredits()` with that stable key and the project/slot metadata. Replays receive the same reservation rather than a second charge.
5. It creates the project/version shell, `generation_jobs` row and slot link in a recoverable unit. If insertion fails after reservation, it reverses the same key and records a safe activity failure. A reconciliation job repairs an orphaned reservation or job rather than charging again.
6. The worker finalizes that same key only after `complete_generation_job` succeeds. Retryable failures retain the reservation. Only a terminal failed/cancelled job reverses it. Finalize and reverse must be mutually idempotent ledger operations.
7. On insufficient credits or campaign cap, materialize a `BLOCKED` slot with a user-facing reason and activity event; do not queue a job.

The planner’s current direct insertion path is corrected in C2 before C11/C13. C2 must prove duplicate scheduling, job retry, finalization, reversal and insufficient-credit cases with tests and reconciliation telemetry.

## 8. Deterministic scheduling algorithm

The scheduler receives active channels, normalized business/brand timezone, campaign date bounds, cadence/window rules, existing `social_posts`, non-terminal slots and explicit user moves/skips.

1. Convert each channel’s local cadence days/windows to candidate UTC instants using its timezone (channel, then campaign, then brand/workspace fallback). Ambiguous daylight-saving local times use a documented earlier-offset rule; nonexistent times move to the next valid local minute.
2. Discard candidates outside campaign dates, before the materialization horizon, on excluded dates, inside channel/campaign pause, or after a terminal user skip/cancel for the same local key.
3. Create `local_schedule_key = {channelId}:{YYYY-MM-DD}:{HH:mm}:{timezone}:r{scheduleRevision}`. The idempotency key is `campaign-slot:{local_schedule_key}`. A unique database constraint makes duplicate cron calls harmless.
4. Build an occupied interval set from non-cancelled `social_posts` and non-terminal slots for the brand. Preserve user-moved posts and do not recreate a post deleted/skipped by the user until an explicit regenerate/revision action.
5. For each candidate in deterministic order (earliest time, then higher campaign priority, then earlier campaign creation, then channel ID), choose the nearest permitted window that satisfies: minimum gap, provider/account daily cap, channel weekly cap and brand collision rules. If no permitted time exists in horizon, create a visible `SKIPPED`/`BLOCKED` decision with a reason—never silently double-book.
6. Materialize only the near-term horizon (initially the reviewed seven-day window plus a small configurable buffer); generation happens at a generation window, not for all future recurrence.
7. On pause, preserve existing slots/posts but stop new materialization and automatic publishing. On resume, re-resolve capabilities and add only missing slot keys. `Generate now` claims the earliest valid unoccupied slot using the same unique key/lock.

Global calendar conflict resolution uses `social_posts` as operational truth and slots as intent. It never treats an unavailable publisher as a successful scheduled publish.

## 9. Existing Autopilot migration map

| Legacy table / fields                                              | Treatment                            | Migration behaviour                                                                                                                     |
| ------------------------------------------------------------------ | ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------- |
| `autopilot_plans` identity, workspace/brand, business type/goals   | **Keep, link, backfill**             | Create one linked Campaign with `legacy_autopilot_plan_id`; retain plan ID and existing UI reads.                                       |
| `state`, `activated_at`, `paused_at`, `setup_step`                 | **Keep, link, deprecate later**      | Map state to Campaign lifecycle through adapter; setup step remains only for legacy Weekly Plan resume.                                 |
| `posts_per_week`, `schedule_days`, `default_post_time`, `timezone` | **Keep, backfill**                   | Translate into one or more `campaign_channels.cadence`; preserve exact legacy schedule values.                                          |
| `approval_required`                                                | **Keep, backfill**                   | Map true to requested `APPROVAL`; false becomes requested `AUTOPILOT` but resolver sets effective mode honestly.                        |
| `brand_voice_override`, `content_preferences`                      | **Keep, extend/link**                | Copy compatible strategy/preferences into Campaign strategy metadata; do not delete source.                                             |
| `autopilot_plan_platforms`                                         | **Keep, backfill/link**              | Create matching channel/provider/connection; validate connection/provider/workspace consistency.                                        |
| `autopilot_content_sets`                                           | **Keep, link, read through adapter** | Add nullable `campaign_id` and later `execution_slot_id` only where a deterministic mapping exists. Do not alter past idempotency keys. |
| `autopilot_content_variants`                                       | **Keep, link, read through adapter** | Add nullable channel/slot links from set/provider; continue to point at original project/post.                                          |
| `autopilot_activity_events`                                        | **Keep, link**                       | Preserve history; campaign feed composes legacy events while migration is active. Do not copy events twice.                             |
| Existing Autopilot routes/actions/cron                             | **Keep then adapt**                  | Dual-read behind flag. New weekly-plan writes become Campaign/channel writes only after migration telemetry proves parity.              |
| Workspace-global Autopilot settings                                | **Deprecate later**                  | Stop new writes only after all users are represented by campaigns; no initial drop.                                                     |

## 10. Safe migration sequence

The repository contains SQL migration files but no checked-in Supabase project configuration or project-local Supabase CLI. Before any migration file is written, use the deployment's approved Supabase management path to inspect remote migration history and record it beside the local list. The local duplicate prefix must be reconciled with that remote history. Do **not** rename a migration that has already been applied to any shared environment; document the remote mapping and choose a strictly new version thereafter. Given the currently observed latest local sequence, reserve a unique version such as `202607280002_campaign_channels_foundation.sql` only after remote confirmation.

1. **Preflight:** record remote/local migration mapping, resolve the duplicate-prefix process issue, and confirm generated database types workflow. No schema change.
2. **Additive foundation:** create `campaign_channels`, add nullable campaign links to `social_posts`/jobs and only the indexes/RLS/constraints needed by C4. No behaviour change.
3. **Execution decision:** add `campaign_execution_slots` in C5, plus nullable editorial and operational links. No destructive change.
4. **Compatibility linkage:** add `campaigns.legacy_autopilot_plan_id`, nullable legacy linkage fields and a restartable backfill. It must be safe to run twice and preserve plan IDs, set IDs, variants and scheduled posts.
5. **Dual read:** introduce repository adapters and feature-flagged Campaign UI. Weekly Plan remains operational.
6. **New execution:** enable capability-resolved scheduler, credit-safe job creation and slots for internal accounts only.
7. **Beta:** selected accounts; compare slot counts, credit reservations, schedule collisions and publisher results; retain rollback to legacy reads/writes.
8. **Retirement:** after a measured rollback window and data validation, stop new legacy writes, then remove legacy constraints/fields only in a later reversible archival migration. Do not drop Autopilot tables in the MVP.

Each migration must be additive where possible, use `not valid`/backfill/validate sequencing for costly constraints where supported, be tested under RLS, and have an explicit forward rollback (disable flag, stop new writes, retain data) rather than a destructive down migration.

## 11. Ordered implementation graph

Every task is a separate reviewable change. Each task starts by reading applicable instructions, checking the worktree, inspecting exact files, stating schema/risk, and ends after tests, type check, lint, build-if-practical and diff review.

| Task | Goal                                        | Primary repository areas                                                                                | Schema                                                   | Depends on                |
| ---- | ------------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- | ------------------------- |
| C0   | This durable plan                           | `docs/architecture/unified-campaigns-implementation.md`                                                 | None                                                     | —                         |
| C1   | Typed publishing capability registry        | `lib/social/capability-types.ts`, `lib/social/capabilities.ts`, `tests/unit/*capability*`               | None                                                     | C0                        |
| C2   | Fix existing Autopilot credit safety        | `lib/content/autopilot-planner.ts`, new shared job service, `lib/billing/credits.ts`, worker/tests      | None or minimal safe metadata only                       | C1 recommended            |
| C3   | Campaign types and transition services      | `lib/campaigns/types.ts`, `lib/campaigns/transitions.ts`, `app/actions/brandforge-production.ts`, tests | None unless a constraint is needed                       | C0                        |
| C4   | Add `campaign_channels` foundation          | new unique migration, generated types, `lib/campaigns/repository.ts`, RLS tests                         | Additive                                                 | C1, C3                    |
| C5   | Add execution slots                         | new migration, `lib/campaigns/scheduling/*`, tests                                                      | Additive                                                 | C4                        |
| C6   | Link legacy plans to Campaigns              | migration, `lib/autopilot/*` adapters, restartable backfill/tests                                       | Additive/backfill                                        | C4, C5                    |
| C7   | Campaign strategy preview planner           | `lib/campaigns/planner.ts`, AI provider schema, actions/tests                                           | Persist strategy only                                    | C1, C3, C4                |
| C8   | Credit estimate and campaign cap            | `lib/billing/*`, campaign services/tests                                                                | Campaign cap field if not already in C4                  | C1, C4, C7                |
| C9   | New Campaign creation flow behind flag      | `app/app/campaigns/new`, components, actions                                                            | None                                                     | C7, C8                    |
| C10  | Seven-day preview                           | campaign pages/components/actions                                                                       | Items/slot proposal links if needed                      | C7–C9                     |
| C11  | Activation and initial slot materialization | activation service, slots/activity, tests                                                               | Activity table if needed                                 | C5, C8, C10               |
| C12  | Deterministic recurring scheduler           | `lib/campaigns/scheduling`, cron integration, tests                                                     | None                                                     | C11                       |
| C13  | Generation integration                      | shared job service, worker, posts, tests                                                                | Nullable operational links                               | C2, C11, C12              |
| C14  | Calendar/library Campaign context           | `app/app/calendar`, library/query services/components                                                   | Existing post link reads                                 | C13                       |
| C15  | Approval queue integration                  | post actions/approval components, memory hooks                                                          | None                                                     | C13, C14                  |
| C16  | Campaign/channel pause and resume           | campaign actions/services/activity/tests                                                                | None                                                     | C11–C15                   |
| C17  | Compact Campaign memory                     | `lib/campaigns/memory`, migration/tests                                                                 | Additive `campaign_memory`                               | C13, C15                  |
| C18  | Tell BrandForge what’s new                  | dashboard/form, Brand Knowledge adapters, tests                                                         | Existing facts/sources; possible typed provenance fields | C17                       |
| C19  | Opportunity-to-Campaign suggestions         | `lib/opportunities/*`, campaign adapters/tests                                                          | None unless proven needed                                | C18                       |
| C20  | Autopilot UI migration                      | Autopilot routes, dashboard, adapters, telemetry                                                        | No destructive change                                    | C6, C14–C16               |
| C21  | Publisher adapters, one provider at a time  | `lib/social/*`, composio, post services/tests                                                           | Provider-specific only if required                       | C1, C13                   |
| C22  | Lightweight Remotion format                 | motion contract/worker/template/tests                                                                   | Format capability metadata only                          | C1, C13                   |
| C23  | Requested AI video                          | isolated provider adapter/worker/review/tests                                                           | Separate credit policy as needed                         | C22                       |
| C24  | Legacy cleanup                              | migration/archive docs/tests                                                                            | Later reversible retirement                              | C20 and validated rollout |

## 12. First implementation task

**C1 — Publishing capability registry** is the smallest safe first task.

It is pure, typed policy with unit tests and documentation only: no migration, no route change, no job insertion, no credit movement and no provider API call. It is implemented in `lib/social/capability-types.ts` and `lib/social/capabilities.ts`, with coverage in `tests/unit/social-capabilities.test.ts`. It makes the current Instagram-only automatic-publishing truth explicit, gives existing UI and future Campaigns one deterministic downgrade path, and prevents unsupported features from being advertised while C2 repairs recurring credit safety.

Acceptance for C1: every known provider/format has an explicit result; Instagram reflects only actually implemented publishing; unsupported publisher paths are draft-only or blocked; downgrade results are deterministic; existing tests continue to pass. Stop after C1 rather than beginning C2.

## 13. Blocking product decisions

Most decisions are resolved by the specification and repository audit. The following need product/operations confirmation before their dependent implementation task:

1. **Existing scheduled posts on pause:** C16 requires the promised user choice—keep them scheduled or cancel their automatic publishing. The safe default is keep-visible and do not delete; whether a pause should also suppress already-scheduled Instagram publish calls needs an explicit product choice.
2. **Campaign credit-cap policy:** decide whether the cap is an absolute spend amount, a per-month amount reset with the workspace billing period, and whether manual user-requested regeneration may exceed it after explicit confirmation. This blocks final C8/C11 enforcement semantics.
3. **Same-brand conflict policy:** when two valid active campaigns request the exact same slot, confirm whether lower-priority content should move automatically inside its allowed window (recommended) or await review. This affects the C12 UX, not the deterministic data integrity rule.
4. **Legacy migration experience:** confirm whether migrated Weekly Plans initially appear as editable Campaigns, remain under the Autopilot label with an adapter, or are shown as both. The recommended rollout keeps the familiar Autopilot control center and links to its underlying Campaign until parity is measured.

## 14. Commands run and results

| Command / inspection                                                                         | Result                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repository instruction search excluding dependencies                                         | No applicable repository `AGENTS.md` file found.                                                                                                                                                                                 |
| `git status --short` and branch check                                                        | On `main`; unrelated pre-existing edits in `remotion/launch/*` and untracked `public/launch-content/` were found and not modified.                                                                                               |
| Targeted `rg` inspection of Campaigns, Autopilot, credits, worker, publishing and migrations | Confirmed the findings in section 1 and exact paths throughout this document.                                                                                                                                                    |
| Migration filename audit                                                                     | Found duplicate local version prefix `202607270002`; no migration was changed.                                                                                                                                                   |
| Supabase tooling/config inspection                                                           | The repository contains SQL migrations but no project-local Supabase CLI or checked-in project config. Remote migration history must be checked through the deployment's approved management path before C4 creates a migration. |
| `npm test`                                                                                   | Passed: 20 files / 100 tests; 1 intentional skipped smoke test.                                                                                                                                                                  |
| `npm run typecheck`                                                                          | Passed.                                                                                                                                                                                                                          |
| `npm run lint`                                                                               | Failed on a pre-existing `Date.now()` render-purity error in `app/app/autopilot/page.tsx`; also reported five warnings. No lint issue was introduced by this documentation task.                                                 |
| `npm run build`                                                                              | Reached the production build then failed because the environment could not fetch Google-hosted DM Sans through `next/font`. It also emitted the existing middleware-to-proxy deprecation warning.                                |

No production code, schema, remote state, provider connection, or existing user file was changed as part of C0.

# Conversion onboarding — gap report

**Date:** 2026-08-04  
**Repo HEAD context:** post-`2db018e` (onboarding redirect fix)  
**Scope:** Codex conversion-focused onboarding plan vs current BrandForge

---

## 1. Placeholder source (identified)

| Layer | What it is | Customer impact |
|-------|------------|-----------------|
| `lib/onboarding/preview-content.ts` → `buildPreviewContent` | **Templated copy seeds** (not empty Lorem, but formulaic): free keys `spotlight`, `education`, `promotion` | Headlines like “A practical starting point for {audience}” feel generic |
| `OnboardingPreviewService.prepare` | Marks `PREVIEW_READY` after **copy plan + optional job queue**, not after three finished renders | Users can land on preview before images exist |
| `ContentPreview` UI | When `image_url` is null, shows **purple gradient cards** with headline text | Matches screenshot “placeholder” look — not finished posts |
| `materializePreviewItems` | Queues real `generation_jobs` for FREE_PREVIEW | Real renders exist but are async; UI does not wait/gate |

**Conclusion:** The three posts are **planned concepts + queued generation**, not guaranteed finished renders. Gradient cards are fallback UI, not intentional “premium” output.

---

## 2. Current flow (what exists)

```text
Signup / create workspace (domain on form)
  → quick/deep scan (post-auth, Firecrawl when flagged)
  → review core business
  → optional competitors
  → content plan (buildPreviewContent)
  → PREVIEW_READY (often before media)
  → channels → mode/confirm
  → dashboard
```

**Not present**

- Domain entry **before** signup on landing
- Anonymous session claim after account create
- Deep scan as progressive mid-onboarding “strategy session”
- Posting frequency 4-option personalisation block
- 8–12 scored candidates → select 3 variety-locked → **wait for 3 QA-passed renders**
- ~20 persisted lightweight planned concepts (first-class)
- Dedicated onboarding preview quality gate
- Truthful “20 ideas planned” vs “20 ready to go”
- Content-first post-pay homepage contract as specified

**Reusable systems (do not rebuild)**

- Firecrawl / business research quick + deep scan
- Page ranking by business type
- Website assets + approval
- Competitor suggestions + Meta page resolution + Apify
- Content concept scoring layer (`lib/content-generation`)
- Renderer, generation_jobs, creative_projects
- Onboarding preview batches/items tables
- Stripe / subscribe / unlock paths
- Workspace onboarding state machine

---

## 3. Gap matrix (plan stages)

| Plan stage | Status | Notes |
|------------|--------|--------|
| Landing domain entry | **Missing** | Landing CTA is generic signup |
| Anonymous quick scan | **Missing** | Scans require workspace/brand |
| Session claim on signup | **Missing** | |
| Confirm core business | **Partial** | CoreBusinessReview exists |
| Deep scan during onboarding | **Partial** | Exists; timing/UX not progressive strategy session |
| Progressive discoveries UI | **Partial** | FastScanProgress / analysis progress; not full discovery feed |
| Personalisation questions | **Missing** | Frequency/priorities/visual/approval as plan |
| Competitors | **Partial** | Suggest 3; preflight optional/off by default |
| CI patterns in onboarding posts | **Weak** | Not required for the 3 free posts |
| First-week strategy | **Partial** | Seed plan, not full strategy object |
| 8–12 concepts + score select 3 | **Partial** | Seeds ranked; free keys hard-coded not variety-locked selection |
| Fully render 3 | **Partial** | Jobs queued; no gate until MEDIA_READY |
| Quality gate | **Missing** | |
| ~20 planned concepts | **Missing** | Locked items are extra plan rows, not ~20 concepts |
| Premium preview + honest upgrade | **Partial** | Unlock UI exists; claims need tightening |
| Channels + adapt per platform | **Partial** | Connect exists; adaptation is later pipeline |
| Content-first home/calendar | **Partial** | DashboardPreviewSummary; calendar not fully seeded |
| Analytics funnel | **Partial** | `onboarding_analytics_events` exists |
| Feature flag + A/B | **Needed** | `FEATURE_CONVERSION_ONBOARDING_V1` |

---

## 4. Implementation strategy (phased)

### Phase A — Foundation (this delivery)
- Gap report (this doc)
- Feature flag
- Anonymous sessions table + domain guard reuse
- Public quick-scan API (homepage-only, rate-limited)
- Claim helper after auth
- Landing domain entry UI
- Quality gate module
- Planned concepts table + persistence from plan
- Preview UI: do not present unfinished as finished; refining state + continue

### Phase B — Orchestration (implemented in code; flag-gated)
- Deep scan still starts after core confirm (conversion) + after preferences
- Progressive discoveries UI (`step=creating`)
- Personalisation questions (`step=preferences`) + prefs columns
- Variety-locked premium trio selection from 8–12 scored seeds
- Expand planned concepts toward ~20
- `ensurePremiumPreviewReady` quality wait + replacement retry
- Competitors step still available when CI enabled (soft, non-blocking)

### Phase C — Conversion & activation (implemented in code; flag-gated)
- Honest `UpgradeMoment` (planned vs rendered; no false multi-network publish)
- Activation calendar seed for free rendered posts (approval-required drafts)
- Content-first home strip + calendar planned-ideas panel
- Soft competitor-pattern instruction on preview renders
- Admin `/internal/conversion-onboarding` inspection
- Production E2E proof still operator-run

### Phase D — Production hardening (implemented in code; flag-gated)
- Load brand-matched / approved library patterns into premium preview instructions
- Canonical conversion funnel events (`conversion.*`) across core steps
- Upgrade CTA sets `AWAITING_UPGRADE` and records funnel analytics
- Channels step: platform-adaptation messaging + `channels_viewed` event

### Phase E — Flow completion & staged rollout (implemented in code; flag-gated)
- Preferences → competitors (when CI on) → creating (not skip market step)
- Competitor confirm/skip continue into creating under conversion flag
- Optional `CONVERSION_ONBOARDING_WORKSPACE_ALLOWLIST` for staged workspace rollout
- Upgrade CTA gated until three free posts have media
- Operator E2E checklist: `docs/conversion-onboarding-e2e-checklist.md`

### Phase F — Auth claim handoff & paid unlock (implemented in code; flag-gated)
- Signup/login accept `onboardingClaim` and pass through auth `next` path
- AuthForm restores claim from sessionStorage for email + Google OAuth
- Creating step auto-prepares preview if batch missing
- Paid unlock records `conversion.content_unlocked` funnel event

### Phase G — Automated smoke coverage (implemented)
- Unit smoke for claim paths, workspace allowlist, quality gate, trio selection
- Honest copy assertions for planned vs rendered

### Phase H — Claim prefill UX (implemented)
- Workspace step loads completed anonymous scan by claim token
- Prefills business name, website, category from scan
- Landing scan offers signup + existing-account login with claim preserved
- Production E2E proof still operator-run (see e2e checklist)

---

## 5. Acceptance vs current

Code paths for conversion onboarding A–H are in the repo and flag-gated.  
Live acceptance still requires a real domain E2E after deploy + flags.

---

## 6. Do not claim complete until

A real business domain can:

1. Enter domain pre-signup → see business preview  
2. Create account → session claimed  
3. Complete onboarding → **three brand-specific rendered posts** that pass quality gate  
4. See ~20 **planned** ideas (worded correctly)  
5. Pay → content-first home/calendar  

---

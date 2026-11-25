# Autonomous content launch readiness

Updated: 2026-09-13

## Target architecture

BrandForge researches the business, builds an evidence-backed weekly plan,
selects a real approved visual where one exists, chooses an organic
presentation family, finishes exact copy and brand styling in HTML/CSS, runs
render QA, and only then makes the post eligible for approval or Autopilot.

AI imagery is optional. Normal Autopilot must complete without a paid image
provider. Onboarding may use one AI supporting visual when enabled, but both
preview slots retain deterministic real-asset or text-led fallbacks.

## Implemented and verified

- Evidence-first planning rejects unsupported claims and has a deterministic
  text fallback when every configured language model is unavailable.
- Deep website research is handed from confirmation into preview preparation;
  a completed fast scan cannot incorrectly stand in for a queued deep scan.
- Failed deep scans have bounded automatic recovery and an explicit user retry.
- The internal 1080x1350 HTML/CSS renderer supports photo-only, image overlay,
  minimal caption, editorial, product, educational, engagement, typography and
  process presentations.
- The presentation planner considers purpose, recent feed history, image
  quietness and protected regions. It rotates layout families and moves copy
  outside the image when no overlay region is safe.
- Detected website fonts resolve to bundled open-font equivalents, so rendering
  does not depend on a third-party font request.
- Visual copy is fitted to each layout's declared limits. Full post captions
  remain separate from the shortened on-image text.
- Browser QA checks image loading, text presence, canvas bounds, readability,
  overflow and browser errors.
- A selected layout that fails QA is retried through a bounded internal chain:
  separated-copy and then photo-only for image posts, or alternative text-led
  layouts when no image exists. The complete attempt history is recorded.
- Offline gallery validation covers pub/restaurant, salon, SaaS, ecommerce and
  local-service scenarios with no external or paid calls.

Evidence:

- `npm run validate:autonomous-content`: 5/5 renders pass, five business types,
  zero external calls, zero generation cost.
- Focused autonomous/onboarding/provider suite: 105/105 tests pass. The
  renderer/worker subset adds 34/34 passing tests.
- `npm run typecheck`: passes.
- `git diff --check`: passes.
- Trigger.dev `deploy --dry-run`: passes. Its generated worker definition
  includes the renderer smoke task, Chromium installation, Sharp and all four
  bundled font families. The dry run did not deploy or call a paid provider.

Gallery: `test/gallery/autonomous-content-system/contact-sheet.png`

## Not production-enabled

`FEATURE_LAYERED_HTML_RENDERER_V1` remains opt-in. The new path should first be
reviewed visually, then enabled in a staging Trigger.dev environment, exercised
with real tenant assets, and promoted with a rollback switch.

## Remaining launch gates

1. Run real end-to-end onboarding cases for at least one local venue, salon,
   SaaS and ecommerce business, including missing/poor-image cases.
2. Deploy to staging and run `html-renderer-runtime-smoke-test`. The build-level
   check is complete; the remaining check is runtime execution. The task makes
   no database, network, AI or paid-provider calls. Browser-runtime and render-QA
   failures now have distinct worker codes and remain retryable.
3. Confirm Supabase storage upload, preview writeback, payment gating and
   post-payment handoff against staging data.
4. Reconcile the repository's legacy test contracts. The full suite currently
   passes 1,046 tests and fails 88 across 25 files. Most failures assert retired
   Sharp/pedestal template qualification states, version 1 editor fixtures, or
   old Riverflow isolation rules. Several campaign/Quick Create source-contract
   failures require separate confirmation. These must be migrated or fixed;
   they must not be hidden by changing the default test command.
5. After staging evidence and visual approval, enable the renderer gradually,
   monitor render-failure and fallback rates, and retain the feature kill switch.

## Current decision

The internal renderer is a promising zero-cost production foundation, but the
system is not yet proven ready for an unrestricted production launch. The next
engineering work should be the bounded render fallback and staging end-to-end
proof, followed by migration of the stale legacy gates.

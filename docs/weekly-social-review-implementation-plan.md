# BrandForge weekly social review implementation plan

> **Your next week of social posts, ready to review. Written in your voice, designed around your brand, and grounded in what’s happening at your business.**

The product should give a business owner a short weekly review session. They see the actual posts BrandForge prepared, decide what goes out, and help improve the next batch. Build the Sunday dashboard and review queue first. Carry the existing campaign, approval, and publishing workflow through it.

| Phase | Deliverable | Ready when |
| --- | --- | --- |
| 1 | Sunday dashboard and swipe review | An owner can review a real week's posts, with approve, save, and swap backed by campaign state. |
| 2 | Brand voice, design, and business facts | The owner can confirm their brand profile and see it applied consistently across the supported formats. |
| 3 | Instant URL demo | A visitor can preview sample posts for their own business and carry that work into signup. |
| 4 | Feedback and performance | Owners can see useful preferences learned from review and use publishing results to improve future batches. |
| 5 | Launch and distribution | Pilot evidence supports the product promise, pricing, usage, and launch pages. |
| 6 | Expansion | Channel, agency, multi-location, and assistant integrations ship as customer demand justifies them. |

## Phase 1 — Sunday dashboard and swipe review

### 1A. Define the batch and dashboard states

- Start with Sunday as the default review day in the workspace's existing timezone. Prepare for the following local Monday–Sunday publishing window. Use the campaign cadence for the number of posts. Make review day configurable after the Sunday flow works.
- Define a stable batch identity per workspace, brand, and publishing week. Use existing campaign slots and their post versions as the source of truth. Add persisted batch metadata only where needed to track readiness or actions. Retries must reuse slots and avoid duplicate generation or duplicate announcements.
- Calculate local-week boundaries with timezone-aware dates. Run preparation ahead of the review window, with time for slow or failed renders. Reconcile changes after login or a refresh. An owner who logs in on Monday can still review what remains.
- Show **“Your week is ready”**, the actual number of posts, and **“Review your posts”** when all expected slots have finished with reviewable posts. If some are still generating or failed, show the exact ready count and let the owner review those posts. Handle empty weeks, completed reviews, and generation failures separately.
- Surface this on the existing home dashboard. Start with an in-app message. Add an optional reminder only after readiness is reliable and after setting notification preferences.

### 1B. Build the review screen and approval path

- Open a focused review screen from the dashboard. Show one actual post at a time, with a platform preview, full caption, local publishing time and timezone, and a short reason grounded in the campaign or a verified business event. Show progress and let the owner return to the remaining queue later.
- Provide visible Approve, Swap, Save for later, and Edit controls that work on desktop, keyboard, and touch. Swipe right invokes Approve and swipe left invokes Swap. Horizontal gestures must coexist with vertical scrolling and expose a visible action before release. Provide screen reader status updates and respect reduced motion.
- **Approve** schedules the exact post version shown, using the existing campaign approval path. Validate workspace access, post status, version, and proposed time on the server. If the time has passed, show a new proposed time and require approval of that time. Guard repeat actions and concurrent review sessions. Provide a way to return an approved post to review before publishing begins.
- **Edit** opens the existing post editor where possible and returns the owner to the same slot with the revised preview. An edit never approves itself. **Skip for now** leaves the post pending and moves to the next card.
- Finish with a count of scheduled posts, saved posts, and slots still awaiting review or replacement. Keep existing autopilot settings intact. The review queue handles campaigns requiring approval and makes their publishing state clear.

### 1C. Add durable Save and Swap actions

| Action | Owner sees | State and failure handling |
| --- | --- | --- |
| Save for later | A confirmation, access to saved posts, and the option to fill the now-open slot | Store the exact draft and remove it from the week without scheduling it. Undo restores the slot if it is still available. Restoring later requires a valid future slot. |
| Swap | Another proposal for the same channel and slot, with an optional reason such as wording, image, or idea | Prefer an available alternative. When fresh generation is needed, queue one request and continue reviewing. Keep the original recoverable until the replacement is ready. A failed swap leaves a retry path and a usable original. |
| Resume | The latest state of the batch after reload, sign-in, or switching devices | Persist actions server-side, deduplicate concurrent requests, and return the current state when a draft changed elsewhere. Keep saved content and pending alternatives out of publishing. |

Record explicit feedback and connect it to the post, version, and slot. Confirm the allowance and disclose any cost before generating a replacement that uses paid credits. A swap reason can inform a later brand preference but does not automatically change the profile.

### 1D. Verify and release

- Reuse the dashboard at `app/app/page.tsx`, the scheduler at `lib/campaigns/scheduler.ts`, the approval service at `lib/campaigns/approval-service.ts`, and the existing post actions in `app/actions/posts.ts`. Review how campaign generation and rendering fill the queue before introducing scheduling changes.
- Verify one genuine batch in staging from preparation through publishing on a test account. Cover partial readiness, missed times, double approvals, edits during review, save/restore, failed swaps, reopening on another device, daylight saving transitions, and workspace isolation. Test swipe, scroll, and buttons on phone and desktop.
- Pilot with a small number of brands. Measure time to review, review completion, approval after a swap, and publishing success. Inspect failures by generation, onboarding, review, or publish stage. Expand once pending posts stay pending, approved posts publish at the shown time, and a retried action leaves a consistent queue.

### Staging rollout

Apply `supabase/migrations/202612210001_weekly_review.sql` before deploying the review UI. Enable `FEATURE_UNIFIED_CAMPAIGNS_DOMAIN=true` on the staging web service. The Render campaign preparation cron needs the staging `APP_URL` and matching `CRON_SECRET`. Check that the generation worker and publisher are running against the same environment. Use a test brand, a connected test account, and an active campaign requiring approval to validate the dashboard, swap recovery, scheduled time, and final publication.

## Phase 2 — Make voice, design, and facts consistent

- Start from the website analysis and existing brand knowledge. Give the owner a short confirmation step for voice, logo, colours, fonts, photography, and business facts. Ask for a few captions they like when available, with preferences for spelling, emojis, and phrases to use or avoid.
- Define which sources are authoritative. Owner-approved facts govern products, prices, offers, hours, and events. Brand examples guide style. Local events and seasonal signals can suggest timely topics. If a detail needs confirmation, omit it or ask before using it as a claim.
- Audit weekly generation, manual drafts, swaps, and onboarding previews against that profile. Apply deterministic visual rules where possible. Check actual renders for correct assets, typography, readable text, and platform crop. Preserve caption and visual edits as separate signals.
- Show representative samples and ask the owner whether they sound and look right. Compare results for several different businesses before expanding formats. Keep simple caption, photo, and layout edits first. Revisit a full design editor after seeing which edits owners need.

## Phase 3 — Instant URL demo

A visitor enters their business website on the marketing homepage and gets a small set of sample posts before creating an account. For example, a café owner enters their site and sees a sample caption and branded image based on public information and imagery the app can confidently use. The visitor can sign up to keep the previews, confirm the draft brand profile, and prepare a full week.

- Reuse the existing marketing entry, website analysis, and onboarding preview pipeline. Check which parts currently depend on sign-in and add a scoped anonymous preview session if needed. Start with one fast sample, with additional ideas or rendered samples as a follow-on.
- Show progress while the sample generates. For blocked or sparse sites, offer a business name and description or a clearly labelled example. Label unconfirmed details as suggestions and avoid invented offers, prices, or events.
- Bound cost and abuse with URL validation and fetch safety, quotas, job deduplication, and short-lived private previews. After signup, claim the preview and its findings into the new workspace once.
- Verify time to first preview, quality, completion, cost per preview, and signup handoff. Keep the marketing promise aligned with the speed and coverage we can demonstrate.

## Phase 4 — Feedback and performance

- Use caption edits and explicit feedback as candidates for brand preferences. Keep those separate from timing choices and from performance signals. Give owners a way to see, correct, and remove learned preferences.
- Collect available publishing and post metrics from supported channels. Use sufficient evidence to suggest changes to content mix and timing. Start with simple weekly insights and show why a suggestion was made.
- Review results from consecutive weekly batches. Compare edit rates, approvals, repeat swap reasons, and outcomes against the pilot baseline. Build further automation only where it improves those results.

## Phase 5 — Launch and distribution

- Lead with a reliable weekly workflow for a small set of verticals and channels. Demonstrate how confirmed business details and relevant local or seasonal events produce useful posts. Publish vertical examples and case studies from consenting pilot customers.
- Set prices and allowances from observed generation cost and customer usage. Show included work and extra costs before an action, explain how failed work is credited, and confirm the margin on the pilot usage mix.
- Publish a trust page based on actual hosting, data handling, deletion, provider terms, and contractual commitments. Verify comparison claims before publishing. Use customer feedback and pilot outcomes to decide which comparison and industry pages to build.
- Build partner and referral activity around a repeatable onboarding and review experience. Use a small pilot group for feedback before growing a broader community.

## Phase 6 — Expansion

- Add channels and formats in order of customer demand. Each needs a correct preview, a suitable caption and creative, a verified publish path, and visible recovery when publishing fails. Evaluate ads, articles, and inbox workflows separately.
- Add agency and multi-location controls when needed. Prove workspace isolation, shared brand rules with per-location facts, sign-off permissions, and per-client usage before selling centrally managed accounts.
- Evaluate an MCP connector for chat assistants once the workflow and permissions are stable. Start with read-only calendar and draft access, then add workspace-scoped actions with explicit user intent and audit history.

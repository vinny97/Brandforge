# Post-registration business onboarding audit

## Scope

This document records the repository state before the post-registration,
multi-source onboarding rollout. It is deliberately implementation-neutral so
later changes can be validated against the original behaviour.

## Registration and routing

- Signup creates an email-confirmation link and sends new customers to
  `/app/onboarding` after confirmation.
- Returning authenticated users are sent to `/app` by middleware without an
  onboarding-completion check.
- The current app layout checks authentication and billing, but does not guard
  incomplete owner workspaces from the dashboard.
- Workspace creation currently happens in `createWorkspaceAndBrand`; it creates
  a workspace, OWNER membership, and a DRAFT brand in one server action.

## Existing website analysis

- The post-registration analyser is synchronous and uses `SafeHtmlWebsiteAnalyzer`.
- It can inspect up to 12 pages by default; Website Intelligence has a separate
  worker-backed path that can inspect up to 25 pages.
- No homepage screenshot is captured. Logo and image URLs are discovered but
  are not represented as reviewable onboarding candidates.

## Confirmed description defect

`fallbackBrandProfile` in `app/actions/onboarding.ts` uses the following value
when AI synthesis fails and no page description was extracted:

`Public information collected from {business}'s website.`

The same action then persists this value to `brands.short_description` through
the normal profile update. This is the root cause of provenance boilerplate in
the customer-facing business description. A second provenance fallback exists
for `detailed_description`; neither is a UI-only fallback.

## Existing source and asset model

- `brand_sources` stores bounded website source material.
- `brand_facts` stores inferred/confirmed status and source IDs, but lacks
  field-level excerpts, source priority, and conflict persistence.
- Website Intelligence discovery tables preserve pending products, knowledge,
  and assets. The asset policy already prevents pending/unapproved media from
  being selected for creative work.

## Rollout guardrails

- New behaviour stays disabled outside explicitly allowlisted internal workspaces.
- Firecrawl remains behind a provider-neutral contract.
- Fast scans are idempotent and focused; deep scans are worker-backed.
- Customer-confirmed values cannot be overwritten by later research.

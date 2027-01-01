# BrandForge launch QA — 1 January 2027

## Scope

Playwright Chromium against https://brand-forge.co.uk, using a newly created confirmed QA user and a separate workspace. Tested website onboarding for The Residence Bar in Milton Keynes, selected booking enquiries and a warm voice, skipped photo upload and optional questions. No social accounts were connected or posts published.

## Onboarding assessment

**Needs work before launch.** Website discovery produced a plausible business description, palette and offerings. The preview experience does not yet demonstrate three distinct finished posts.

- Website scan processed five pages in about 30 seconds; profile synthesis took another 35 seconds. The scan screen initially says “Under a minute” and later shows “Preparing your brand brief.”
- Review showed Live Music, Fondue Experience, Bottomless Brunch, Brunch and Cocktails. Brunch and Bottomless Brunch overlap. The business description is reasonable; the QA suffix entered in the name also appears in creative.
- All three previews focused on Live Music, despite selecting bookings and mentioning brunch in notes. The first two use the same bar photo. The first image is readable but its headline is the business name and its subline is “Service explainer: Live Music.” The second shows the same photo with the business name.
- The third video loaded and played (10.5 seconds), but a sampled frame displayed “Invite the customer to take the obvious...” over a sparse background. It reads like an internal brief. The stored captions were “Service explainer: Live Music”, “How it works: Live Music”, and “Promotional post: Live Music”; each used “Learn more”. These are planning labels, not publishable captions.
- The preview declares three ready posts and offers 21 more ideas. Database rows confirm two image posts and one short reel marked MEDIA_READY, with 21 locked ideas. Locked teasers include “Spotlight: Page”, an obvious extraction error.
- On a 390px mobile viewport the document measured 396px wide. Preview controls extend to the right edge; check horizontal overflow.

## Recommendations

1. Block preview readiness for planning labels, internal instructions, repeated imagery, and weak or generic captions; evaluate rendered output and copy together.
2. Select three distinct concepts using the commercial goal and verified offerings. Avoid repeating the same photo when alternatives or distinct layouts are available.
3. Filter navigation/page labels from offerings and teaser concepts. Deduplicate near-identical offerings.
4. Show accurate scan timing and a clear progress state. Check mobile layout at 390px and smaller.
5. Re-run with several business types and with uploaded photos before treating this one run as representative.

## Evidence

- [Business review](review.png)
- [First preview](preview-1.png)
- [Second preview](preview-2.png)
- [Reel frame](reel-frame.png)
- [Mobile preview](mobile-preview.png)

## App walkthrough

The QA workspace was given Growth access and 300 credits without a Stripe subscription. Playwright then checked 19 routes. This was a page and rendering walkthrough. Publishing, paid generation and social OAuth were not exercised.

| Module | Observation |
| --- | --- |
| Home | Shows three finished posts and asks to connect a channel. Uses the email prefix as the greeting. |
| Studio | Loads 90 formats with category filters. |
| Inbox | Redirects to Home, consistent with a disabled feature. |
| Autopilot | Displays an error boundary with React error #441. Investigate before launch. |
| Calendar | Loads, but shows 9 planned ideas while Home shows 12 and onboarding showed 21. |
| Posts | Shows three drafts. Three project link prefetch requests returned HTTP 500. Check editing those drafts. |
| Ideas | Loads, but shows zero verified offerings despite the five offered during onboarding. |
| Instagram inspiration | Loads with no tracked competitors or discovered creatives. |
| Campaigns | Loads the first campaign setup screen. |
| Brand | Shows the completed brand and three projects. Assets reports readiness 21/100 and asks for more genuine images. |
| Intelligence | Direct route returned a not found screen. Navigation did not expose it for this workspace. |
| Integrations and account | Settings and account pages load. No social account connected. |
| Team | Shows the QA user as active owner. |
| Weekly review | Shows zero posts ready to review despite three drafts. |
| AI Media Studio | Generation and editing controls load. No paid generation performed. |
| Billing | Displays Growth, active, 300 credits and a renewal date of 8 January. |

The Growth plan was set directly in the database for this QA workspace, with a seven day period. No Stripe subscription exists. The period end alone does not enforce expiration, so the grant needs to be reverted manually unless an expiry mechanism is added.

## Code review leads

In the checkout, `lib/onboarding/conversion/quality-gate.ts` treats duplicate visual families and unsupported claims as soft reasons in `evaluateOnboardingPreviewQuality`. Its placeholder patterns do not explicitly catch planning labels such as “Service explainer”. This is a lead for investigation; the deployed implementation was not independently matched to this checkout.

The captured reel was playable in Chromium, so the issue observed is content and presentation quality rather than a failed video load. The screenshots show sampled frames, not the full video.

## Sandbox billing follow-up — 1 January 2027

The same QA user has two workspaces. The earlier workspace (`a569d05f-96da-4c5c-803b-04dcf8b0dbe4`) was reset to `BASIC_DETAILS_REQUIRED`. Fresh onboarding created workspace `02666878-e042-402c-86ee-ccb434920a07` and reached `AWAITING_UPGRADE` with three previews and 21 locked ideas. The older workspace was selected by default when the user signed in locally, so the first sandbox payment landed there. Its sandbox subscription was canceled and its billing row now reads `FREE` / `canceled`.

The fresh workspace completed a second Stripe sandbox Checkout with a standard test card. Stripe reports a paid, complete session. The app returned to `/app?checkout=subscription_success`; onboarding is `CORE_COMPLETE`; billing is `STARTER` / `active`, with 100 monthly credits and a 1 February 2027 renewal date. This is a sandbox subscription tied to a production Supabase QA workspace; no live Stripe charge occurred.

The Checkout subtotal was £11.99, UK VAT was £2.40, and the total was £14.39. Stripe reports automatic tax enabled and tax liability type `stripe`, even though BrandForge has no tax registrations. Checkout displayed “Sold through Onelink” and asks the customer to authorize Onelink to charge. Confirm this merchant branding and tax arrangement before live launch. The plan page shows £11.99 per month and does not state the tax-inclusive amount until Checkout.

Webhook delivery exposed a concurrency issue. For the fresh checkout, the initial `invoice.paid` event returned HTTP 500 with Supabase `PGRST116` (a single-object query received two rows), while the subscription and Checkout events returned 200. Replaying the original invoice event after the other events settled returned 200; the stored event is now processed. The success callback was also initially sent to a `checkout=processing` page on the older workspace when concurrent sync failed. A bounded retry in the local success callback let the fresh Checkout reach the normal success destination. The webhook race still needs a durable fix and a repeat test before launch.

The local Stripe setup uses sandbox products and prices, SaaS business-use tax code, automatic tax, a restricted sandbox key, and a local Stripe CLI webhook listener. `.env.local` is ignored by Git and mode 0600. It also contains the authorized production Supabase service-role key for this QA run. This local setup and code changes are not deployed to Google Cloud.

The paid-workspace Playwright walkthrough loaded 21 app routes without an HTTP 500. Autopilot loaded and its “Set up Autopilot” action opened step 1 of 5. This verifies the local relation fix, not the deployed production version or an active publishing run. The fresh workspace's Posts page still says “No briefs yet” despite the onboarding page presenting three ready posts; the Home page reports three rendered previews. The preview still includes the poor “Spotlight: Page” idea. Social OAuth, publishing, and paid AI generation were not exercised.

The Checkout POST returned HTTP 303 with a valid sandbox Checkout URL. Headless Chromium aborted the cross-origin form navigation during Playwright tests, so the test opened that returned URL directly and completed payment there. Verify the form redirect in a normal browser before launch.

Evidence: [active sandbox plan](sandbox-billing.png), [fresh Posts page](fresh-posts.png).

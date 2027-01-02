# Marketing workflows

## Staging walkthrough

1. In Inspiration & insights select a brand with three approved, unblocked pattern matches. Enable the existing Creative Intelligence feature for this test. Preview the top three ideas, review the credit estimate and generate. Verify three different pattern IDs and three drafts for that brand. A failed run stops before subsequent jobs. Inspect the draft history before retrying. Keep the page open until the queue requests finish.
2. In Weekly Review edit a caption. Add a destination URL and save. Verify the source, social medium, campaign and post ID in the link. Link clickability depends on the destination network.
3. In Inspiration & insights expand Campaign results & trending topics. Check connected sources, choose an idea and copy the editable brief to Create. Treat third-party material as untrusted inspiration. Do not copy claims or other brands' creative assets.
4. In Studio choose Plan a UGC video. Pick a brand, presenter direction and required starting frame from recent images. Write the hook, demonstration and CTA. Confirm the board before rendering. Changing one scene requires approval again but preserves other clips. Each five-second render uses the Modal LTX image-to-video route and workspace billing. Test with an authorised staging account. Watch the history for completion. The plan is page-local, presenter directions do not lock identity and the clips are separate.

## Optional integrations

Keep settings in the server's secret manager. Each key of BRAND_SIGNAL_CONFIG must be an existing brand UUID. Only map properties and projects authorised for that brand. A sample entry follows.

```json
{
  "BRAND-UUID": {
    "country": "GB",
    "gaProperty": "12345",
    "searchSite": "sc-domain:example.com",
    "googleToken": "read-only OAuth access token",
    "posthogRegion": "eu",
    "posthogProject": "123",
    "posthogKey": "read-only query key",
    "redditComposioAccount": "Composio Reddit account ID",
    "tiktok": [{"title":"Coffee demo","observation":"Show the first pour before the product reveal."}]
  }
}
```

Omit unused providers. Use a Google token with analytics.readonly and webmasters.readonly scopes. Rotate expiring tokens externally. The PostHog project must already capture utm_campaign on page views. Google Analytics ranks campaigns with at least 30 sessions by key events per session. Search Console surfaces queries below 3% CTR with 100 or more impressions. These thresholds are starting heuristics. Google Trends filters the regional trending feed, not historical keyword volumes. Reddit requires approved access. TikTok references are manually curated from Creative Center, not scraped.

## Storage

For optional semantic search apply the 202701020001 migration to staging first. Set BRAND_REFERENCE_IDS to comma-separated opted-in brand UUIDs and BRAND_REFERENCE_EMBEDDING_KEY to an OpenAI API key. Search and save send only the brief text for a 1536-dimensional embedding and incur usage charges. Check separation with two brands. Disable by clearing the allowlist.

For an optional secondary R2 copy set R2_ACCOUNT_ID, R2_MIRROR_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY for a private bucket restricted to this deployment. Set a lifecycle expiry and confirm customer retention requirements first. The shared Supabase storage adapter mirrors newly generated and final files and propagates adapter deletes. Other write and deletion paths, including direct Supabase operations and cascades, are outside this mirror. No backfill. Supabase remains authoritative. Upload failures log a warning and do not block generation. Clear R2_MIRROR_BUCKET to disable and separately remove retained copies when required.

## Creative Director

Open Studio → Creative Director. Select a brand and save its six creative preferences. Draft Instagram copy from a brief, or type the headline and CTA directly. Upload a PNG, JPEG or WebP product photo locally and compare three 1080 × 1350 layouts. The layout score estimates readability, image area, resolution and composition match. Inspect the actual output and claims before use. Original photos stay in the browser and designs are downloaded locally. Changing brands clears the editor.

## Local image generation

The production image provider can run a trusted text-to-image workflow directly in ComfyUI. On the Mac running ComfyUI export the working graph in API format. Use a single SaveImage output. Replace the positive text input with the literal string `{{prompt}}`. Optionally replace numeric width, height and seed inputs with the strings `{{width}}`, `{{height}}` and `{{seed}}`. Set COMFYUI_API_WORKFLOW to the compact JSON on the Brandforge server or worker that generates images. Set IMAGE_PROVIDER=comfyui and COMFYUI_LOCAL_ONLY=true to prevent paid fallback in that provider chain. Set COMFYUI_API_URL=http://127.0.0.1:8188 only for a process on the same Mac. A remote worker needs private authenticated connectivity. Keep ComfyUI off the public internet. Leaving the graph unset selects the existing custom gateway protocol. This integration is separate from the Director's browser-only photo layout. The native client waits up to five minutes. Check the ComfyUI queue before retrying after timeout.

## Social and video connections

Set COMPOSIO_API_KEY server-side and map the authorised Reddit connected account ID for each brand in BRAND_SIGNAL_CONFIG. Test a topic in Inspiration. UGC requires the existing Modal GPU worker and LTX endpoint to be configured. Check one approved scene appears in history and verify the source image, credit charge and final clip before rendering the rest.

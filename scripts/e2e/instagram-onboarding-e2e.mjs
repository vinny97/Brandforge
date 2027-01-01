#!/usr/bin/env node
/**
 * End-to-end verification of the Instagram harvest onboarding pipeline and the
 * main application modules.
 *
 * Required environment variables:
 *   E2E_BASE_URL             App origin (default: https://brand-forge.co.uk)
 *   E2E_USER_A_EMAIL         Dedicated test customer A
 *   E2E_USER_B_EMAIL         Dedicated test customer B
 *   E2E_ADMIN_EMAIL          Dedicated internal test admin
 *   E2E_PASSWORD             Password shared by the dedicated test accounts
 *   NEXT_PUBLIC_SUPABASE_URL Supabase project URL
 *   SUPABASE_SERVICE_ROLE_KEY Supabase service role key (DB assertions only)
 *   E2E_ARTIFACTS_DIR        Optional directory for screenshots / JSON output
 */
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

import { chromium } from "playwright";
import sharp from "sharp";

const BASE_URL = (process.env.E2E_BASE_URL || "https://brand-forge.co.uk").replace(
  /\/$/,
  "",
);
const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(
  /\/$/,
  "",
);
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const PASSWORD = process.env.E2E_PASSWORD || "";
const ARTIFACTS_DIR =
  process.env.E2E_ARTIFACTS_DIR ||
  path.join(process.env.TMPDIR || "/tmp", "brandforge-e2e-artifacts");

const FLOWS = [
  {
    key: "A",
    email: process.env.E2E_USER_A_EMAIL || "",
    businessName: "The Residence MK QA 20270101",
    website: "theresidencebar.co.uk",
    category: "Cocktail Bar",
    location: "Milton Keynes, UK",
    description:
      "The Residence is a cocktail bar and kitchen in Milton Keynes serving signature drinks, brunch and evening small plates.",
    offering: "Signature cocktails",
    instagramHandle: "", // resolved from the website HTML
    expectedHandle: "theresidencemk",
    uploadPhoto: false,
    preferences: {
      goal: "Bring in more bookings or enquiries",
      customOffer: false,
      offer: "Signature cocktails",
      audience: "People discovering us for the first time",
      visual: "Mix real assets with designed templates",
      voice: "Warm & conversational",
      notes: "Weekend brunch and cocktail masterclasses are available to book.",
    },
    bonus: "answer",
  },
  {
    key: "B",
    email: process.env.E2E_USER_B_EMAIL || "",
    businessName: "Velora Bedford QA 20270101",
    website: "velorabedford.co.uk",
    category: "Restaurant",
    location: "Bedford, UK",
    description:
      "Velora Bedford is a neighbourhood restaurant serving modern Mediterranean plates, weekend brunch and wine.",
    offering: "Seasonal tasting menu",
    instagramHandle: "velorabedford", // entered manually by the customer
    expectedHandle: "velorabedford",
    uploadPhoto: true,
    preferences: {
      goal: "Fill quieter times or dates",
      customOffer: true,
      offer: "Midweek set menu",
      audience: "Groups, celebrations or special occasions",
      visual: "Use creative AI visuals when helpful",
      voice: "Crisp & authoritative",
      notes: "New midweek set menu launching Monday.",
    },
    bonus: "skip",
  },
];

const results = {
  startedAt: new Date().toISOString(),
  baseUrl: BASE_URL,
  flows: {},
  admin: {},
  modules: {},
  errors: [],
};

function log(...args) {
  console.log(...args);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitForAnyText(page, regex, timeout = 30_000) {
  await page.getByText(regex).first().waitFor({ state: "visible", timeout });
}

async function visible(locator) {
  try {
    return await locator.isVisible();
  } catch {
    return false;
  }
}

async function ensureField(page, selector, fallback) {
  const field = page.locator(selector);
  await field.waitFor({ state: "visible", timeout: 60_000 });
  const value = (await field.inputValue().catch(() => "")) || "";
  if (value.trim().length < 2) {
    await field.fill(fallback);
  }
}

async function supabaseQuery(table, params) {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    throw new Error("Supabase credentials are required for DB assertions");
  }
  const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}`, {
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    },
  });
  if (!response.ok) {
    throw new Error(
      `Supabase query ${table} failed (${response.status}): ${(await response.text()).slice(0, 300)}`,
    );
  }
  return response.json();
}

async function login(page, email, password) {
  await page.goto(`${BASE_URL}/login`, { waitUntil: "domcontentloaded" });
  await page.locator('input[name="email"]').waitFor({ state: "visible", timeout: 60_000 });
  await page.fill('input[name="email"]', email);
  await page.fill('input[name="password"]', password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), {
    timeout: 180_000,
  });
}

async function completeWorkspaceStep(page, flow) {
  await page.goto(`${BASE_URL}/app/onboarding`, {
    waitUntil: "domcontentloaded",
  });
  await page.locator("#businessName").waitFor({ state: "visible", timeout: 90_000 });
  await page.fill("#businessName", flow.businessName);
  await page.fill("#websiteUrl", flow.website);
  await page.fill("#businessCategory", flow.category);
  await page.fill("#location", flow.location);
  if (flow.instagramHandle) {
    await page.locator("details summary").click();
    await page.fill("#instagramHandle", flow.instagramHandle);
  }
  await page.getByRole("button", { name: /Create my content/i }).click();
  await page.waitForURL(/step=(scan|analyse|review)/, { timeout: 240_000 });
  log(`[${flow.key}] workspace created, step=${new URL(page.url()).searchParams.get("step")}`);
}

async function waitForReviewStep(page, flow) {
  const deadline = Date.now() + 420_000;
  while (Date.now() < deadline) {
    if (
      page.url().includes("step=review") &&
      (await visible(page.locator("#shortDescription")))
    ) {
      return;
    }
    const reviewLink = page.getByRole("link", {
      name: /Review and confirm details/i,
    });
    if (await visible(reviewLink)) {
      await reviewLink.click();
      await page.waitForURL(/step=review/, { timeout: 60_000 });
      await page.locator("#shortDescription").waitFor({ state: "visible", timeout: 60_000 });
      return;
    }
    const errorText = await page
      .locator('[role="alert"]')
      .allTextContents()
      .catch(() => []);
    if (errorText.some((text) => /couldn.t finish|failed|stuck/i.test(text))) {
      log(`[${flow.key}] scan alert`, errorText);
    }
    await page.waitForTimeout(2_000);
  }
  throw new Error(`[${flow.key}] Timed out waiting for onboarding review step (${page.url()})`);
}

async function completeReviewStep(page, flow) {
  await ensureField(page, "#name", flow.businessName);
  await ensureField(page, "#industry", flow.category);
  const description = page.locator("#shortDescription");
  const currentDescription = await description.inputValue();
  if (currentDescription.trim().length < 10) {
    await description.fill(flow.description);
  }
  const offerings = page.locator("#offerings");
  if ((await offerings.inputValue().catch(() => "")) === "") {
    await offerings.fill(flow.offering);
    await offerings.press("Enter");
  }
  await page.getByRole("button", { name: /Confirm my business/i }).click();
  await page.waitForURL(/step=intelligence/, { timeout: 180_000 });
  log(`[${flow.key}] review confirmed -> intelligence`);
}

async function completePhotosStep(page, flow) {
  await page.getByRole("link", { name: /Choose my best visuals/i }).click();
  await page.waitForURL(/step=photos/, { timeout: 60_000 });
  if (flow.uploadPhoto) {
    const png = await sharp({
      create: {
        width: 1080,
        height: 1080,
        channels: 3,
        background: { r: 122, g: 52, b: 40 },
      },
    })
      .jpeg({ quality: 85 })
      .toBuffer();
    await page.locator('input[type="file"][name="files"]').setInputFiles({
      name: "qa-upload.jpg",
      mimeType: "image/jpeg",
      buffer: png,
    });
    await page.getByRole("button", { name: /Upload 1 photo & continue/i }).waitFor({
      state: "visible",
      timeout: 30_000,
    });
    await page.getByRole("button", { name: /Upload 1 photo & continue/i }).click();
    log(`[${flow.key}] uploaded 1 photo`);
  } else {
    await page.getByRole("button", { name: /Continue without photos/i }).click();
  }
  await page.waitForURL(/step=preferences/, { timeout: 180_000 });
  log(`[${flow.key}] photos done -> preferences`);
}

async function clickChoiceContaining(page, text) {
  const button = page
    .locator("button[aria-pressed]")
    .filter({ hasText: text })
    .first();
  await button.waitFor({ state: "visible", timeout: 30_000 });
  await button.click();
}

async function completePreferencesStep(page, flow) {
  const prefs = flow.preferences;
  await waitForAnyText(page, /What would you most like your content to do\?/);
  await clickChoiceContaining(page, prefs.goal);
  await waitForAnyText(page, /What should we put in front of people first\?/);
  if (prefs.customOffer) {
    await page.getByRole("button", { name: /Other — type your own/i }).click();
    const customInput = page.locator(
      'input[placeholder*="Marketing on autopilot"]',
    );
    await customInput.waitFor({ state: "visible", timeout: 15_000 });
    await customInput.fill(prefs.offer);
    await customInput.locator("xpath=..").getByRole("button", { name: /Continue/i }).click();
  } else {
    // Pick a discovered offering when present, otherwise the default option.
    const firstOffer = page.locator("button[aria-pressed]").first();
    await firstOffer.waitFor({ state: "visible", timeout: 15_000 });
    await firstOffer.click();
  }
  await waitForAnyText(page, /Who should these first posts speak to\?/);
  await clickChoiceContaining(page, prefs.audience);
  await waitForAnyText(page, /Which visual direction should we prioritise\?/, 20_000);
  await clickChoiceContaining(page, prefs.visual);
  await waitForAnyText(page, /How should your brand sound\?/, 20_000);
  await clickChoiceContaining(page, prefs.voice);
  await waitForAnyText(page, /Anything timely we should know\?/, 20_000);
  await page.locator("textarea").fill(prefs.notes);
  await page.getByRole("button", { name: /Review my BrandForge brief/i }).click();
  await waitForAnyText(page, /Your BrandForge brief/);
  await page.getByRole("button", { name: /^Continue$/ }).click();
  await page.waitForURL(/step=(creating|preview)/, { timeout: 480_000 });
  log(`[${flow.key}] preferences saved -> ${new URL(page.url()).searchParams.get("step")}`);
}

async function completeCreatingStep(page, flow) {
  // The save action may already redirect straight to preview.
  if (page.url().includes("step=preview")) return;
  const deadline = Date.now() + 600_000;
  while (Date.now() < deadline) {
    if (page.url().includes("step=preview")) return;
    const recovery = page.getByText(/We hit a snag preparing your posts/i);
    if (await visible(recovery)) {
      results.errors.push(`[${flow.key}] Preview recovery prompt shown`);
      const retry = page.getByRole("button", { name: /Try again/i });
      if (await visible(retry)) {
        await retry.click();
        await page.waitForTimeout(4_000);
      }
    }
    const skip = page.getByRole("button", { name: /Skip this question/i });
    if (flow.bonus === "skip" && (await visible(skip))) {
      await skip.click();
      await page.waitForTimeout(450);
      continue;
    }
    if (flow.bonus === "answer") {
      if (await visible(page.getByText(/How often would you like to post\?/))) {
        await page.getByRole("button", { name: "Every day" }).click();
        await page.waitForTimeout(1_700);
        continue;
      }
      if (await visible(page.getByText(/Which angles do you want more of\?/))) {
        await page.getByRole("button", { name: "Product spotlights" }).click();
        await page.getByRole("button", { name: /^Continue$/ }).click();
        await page.waitForTimeout(1_700);
        continue;
      }
      if (await visible(page.getByText(/When are your customers most active\?/))) {
        await page.getByRole("button", { name: "Weekday evenings" }).click();
        await page.waitForTimeout(1_700);
        continue;
      }
      if (await visible(page.getByText(/What do customers love most about you\?/))) {
        await page.getByRole("button", { name: "Quality & craft" }).click();
        await page.getByRole("button", { name: /^Continue$/ }).click();
        await page.waitForTimeout(1_700);
        continue;
      }
      if (
        await visible(
          page.getByText(/What should your default call-to-action be\?/),
        )
      ) {
        await page.getByRole("button", { name: "Book now" }).click();
        await page.waitForTimeout(1_700);
        continue;
      }
    }
    await page.waitForTimeout(1_500);
  }
  throw new Error(`[${flow.key}] Timed out waiting for preview step (${page.url()})`);
}

async function completePreviewAndUnlock(page, flow) {
  // Preview still polls until the quality gate opens the upgrade moment.
  const upgradeButton = page.getByRole("button", {
    name: /Unlock my content plan/i,
  });
  await upgradeButton.waitFor({ state: "visible", timeout: 420_000 });

  // Give preview images a moment to finish loading before asserting.
  await page
    .waitForFunction(
      () => {
        const images = Array.from(document.querySelectorAll("img"));
        return images.some((img) => img.complete && img.naturalWidth >= 200);
      },
      undefined,
      { timeout: 60_000 },
    )
    .catch(() => {});
  const imageStats = await page.evaluate(() => {
    const images = Array.from(document.querySelectorAll("img"));
    return {
      total: images.length,
      loaded: images.filter((img) => img.complete && img.naturalWidth >= 100)
        .length,
      sources: images
        .map((img) => img.currentSrc || img.src || "")
        .filter(Boolean)
        .slice(0, 12),
    };
  });
  log(`[${flow.key}] preview images`, {
    total: imageStats.total,
    loaded: imageStats.loaded,
  });
  assert(
    imageStats.loaded >= 2,
    `[${flow.key}] Expected at least 2 loaded preview images, got ${imageStats.loaded}`,
  );
  await page.screenshot({
    path: path.join(ARTIFACTS_DIR, `flow-${flow.key}-preview.png`),
    fullPage: true,
  });

  await upgradeButton.click();
  await page.waitForURL(/\/app\/subscribe/, { timeout: 120_000 });
  const testAccountButton = page.getByRole("button", {
    name: /Create free test account/i,
  });
  await testAccountButton.waitFor({ state: "visible", timeout: 120_000 });
  await testAccountButton.click();
  await page.waitForURL(
    (url) => url.pathname === "/app" || url.pathname.startsWith("/app/"),
    { timeout: 180_000 },
  );
  assert(
    !new URL(page.url()).pathname.startsWith("/app/onboarding") &&
      !new URL(page.url()).pathname.startsWith("/app/subscribe"),
    `[${flow.key}] Expected authenticated app after free test activation, got ${page.url()}`,
  );
  await page.screenshot({
    path: path.join(ARTIFACTS_DIR, `flow-${flow.key}-app.png`),
    fullPage: true,
  });
  return imageStats;
}

async function verifyFlowInDatabase(flow) {
  const brands = await supabaseQuery(
    "brands",
    `select=id,workspace_id,name,website_url,onboarding_status&name=eq.${encodeURIComponent(flow.businessName)}`,
  );
  assert(brands.length === 1, `[${flow.key}] Expected one brand row, got ${brands.length}`);
  const brand = brands[0];
  const profile = await supabaseQuery(
    "instagram_profiles",
    `select=*&brand_id=eq.${brand.id}`,
  );
  assert(profile.length === 1, `[${flow.key}] Expected one instagram_profiles row, got ${profile.length}`);
  const profileRow = profile[0];
  assert(
    profileRow.handle === flow.expectedHandle,
    `[${flow.key}] Expected handle ${flow.expectedHandle}, got ${profileRow.handle}`,
  );

  const posts = await supabaseQuery(
    "instagram_posts",
    `select=id,shortcode,media_type,analysis_status,media_storage_path,metadata&brand_id=eq.${brand.id}&order=taken_at.desc`,
  );
  const analysed = posts.filter((post) => post.analysis_status === "COMPLETED");
  const storedMedia = posts.filter((post) => Boolean(post.media_storage_path));

  const runs = await supabaseQuery(
    "instagram_harvest_runs",
    `select=*&brand_id=eq.${brand.id}&order=started_at.desc`,
  );
  const completedRun = runs.find((run) => run.status === "COMPLETED");
  assert(completedRun, `[${flow.key}] No completed instagram_harvest_runs row`);

  const templates = await supabaseQuery(
    "instagram_derived_templates",
    `select=*&brand_id=eq.${brand.id}&order=created_at.desc`,
  );
  const approvedTemplates = templates.filter(
    (template) => template.status === "APPROVED",
  );

  const styleSources = await supabaseQuery(
    "brand_sources",
    `select=id,source_url,metadata&brand_id=eq.${brand.id}&source_url=ilike.*instagram*`,
  );
  const styleSummary = styleSources
    .map((row) => row.metadata?.onboardingVisualAnalysis)
    .find(Boolean);

  const fingerprints = await supabaseQuery(
    "brand_fingerprints",
    `select=id,fingerprint_type,version,data&brand_id=eq.${brand.id}&fingerprint_type=eq.VISUAL&order=version.desc`,
  );
  const instagramFingerprint = fingerprints.some(
    (row) => Boolean(row.data?.instagramStyle),
  );

  const batches = await supabaseQuery(
    "onboarding_preview_batches",
    `select=id,status,version&brand_id=eq.${brand.id}&order=created_at.desc`,
  );
  const batchIds = batches.map((batch) => batch.id);
  const previewItems = batchIds.length
    ? await supabaseQuery(
        "onboarding_preview_items",
        `select=id,access_state,content_item_id,creation_status&batch_id=in.(${batchIds.join(",")})`,
      )
    : [];
  const subscription = await supabaseQuery(
    "billing_subscriptions",
    `select=id,plan,status&workspace_id=eq.${brand.workspace_id}`,
  );
  const uploads = await supabaseQuery(
    "assets",
    `select=id,type,source&brand_id=eq.${brand.id}&source=eq.UPLOAD`,
  );

  const summary = {
    brandId: brand.id,
    workspaceId: brand.workspace_id,
    onboardingStatus: brand.onboarding_status,
    handle: profileRow.handle,
    posts: posts.length,
    postsAnalysed: analysed.length,
    postsWithStoredMedia: storedMedia.length,
    harvestRuns: runs.map((run) => ({
      id: run.id,
      mode: run.mode,
      status: run.status,
      posts_fetched: run.posts_fetched,
      posts_analysed: run.posts_analysed,
      templates_created: run.templates_created,
      error: run.error,
    })),
    templates: templates.length,
    approvedTemplates: approvedTemplates.length,
    templateKeys: templates.map((template) => template.template_key),
    styleSummary: styleSummary
      ? {
          postsAnalysed: styleSummary.postsAnalysed,
          visionAnalysed: styleSummary.visionAnalysed,
          visualMix: styleSummary.visualMix,
          captionStyle: styleSummary.captionStyle,
          palette: styleSummary.palette,
        }
      : null,
    instagramFingerprint,
    previewItems: previewItems.length,
    subscription: subscription[0] ?? null,
    uploads: uploads.length,
  };
  log(`[${flow.key}] DB summary`, JSON.stringify(summary, null, 2));

  assert(profileRow.last_synced_at, `[${flow.key}] Profile was never synced`);
  assert(
    posts.length >= 12,
    `[${flow.key}] Expected 12 downloaded posts, got ${posts.length}`,
  );
  assert(
    analysed.length >= 5,
    `[${flow.key}] Expected 5 analysed posts, got ${analysed.length}`,
  );
  assert(
    storedMedia.length >= 10,
    `[${flow.key}] Expected post media in storage, got ${storedMedia.length}`,
  );
  assert(
    templates.length >= 1,
    `[${flow.key}] Expected at least one derived template, got ${templates.length}`,
  );
  assert(
    styleSummary && styleSummary.postsAnalysed >= 5,
    `[${flow.key}] Instagram style summary missing or incomplete`,
  );
  assert(
    instagramFingerprint,
    `[${flow.key}] Visual fingerprint missing instagramStyle`,
  );
  assert(
    subscription.some((row) => row.status === "active"),
    `[${flow.key}] Free test subscription was not activated`,
  );
  if (flow.uploadPhoto) {
    assert(uploads.length >= 1, `[${flow.key}] Expected uploaded photo asset`);
  }
  return { summary, brand, templates, profileRow };
}

async function runFlow(browser, flow, shared) {
  log(`\n=== Running onboarding flow ${flow.key} (${flow.email}) ===`);
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: "en-GB",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(120_000);
  const consoleErrors = [];
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") {
      consoleErrors.push(message.text().slice(0, 300));
    }
  });
  try {
    await login(page, flow.email, PASSWORD);
    await completeWorkspaceStep(page, flow);
    await waitForReviewStep(page, flow);
    await completeReviewStep(page, flow);
    await completePhotosStep(page, flow);
    await completePreferencesStep(page, flow);
    await completeCreatingStep(page, flow);
    const imageStats = await completePreviewAndUnlock(page, flow);
    const db = await verifyFlowInDatabase(flow);
    shared.contexts[flow.key] = context;
    results.flows[flow.key] = {
      ok: true,
      previewImages: imageStats,
      db: db.summary,
      consoleErrors,
      pageErrors,
    };
    return { context, page, db, flow };
  } catch (error) {
    const screenshot = path.join(ARTIFACTS_DIR, `flow-${flow.key}-failure.png`);
    await page.screenshot({ path: screenshot, fullPage: true }).catch(() => {});
    const bodyText = await page.locator("body").innerText().catch(() => "");
    await writeFile(
      `${screenshot}.txt`,
      `URL: ${page.url()}\nCONSOLE:\n${consoleErrors.join("\n")}\nPAGE ERRORS:\n${pageErrors.join("\n")}\nBODY:\n${bodyText.slice(0, 20_000)}`,
    ).catch(() => {});
    results.flows[flow.key] = {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
      url: page.url(),
      screenshot,
      consoleErrors,
      pageErrors,
    };
    await context.close();
    throw error;
  }
}

async function verifyAdmin(browser, flowResults) {
  log("\n=== Verifying admin Instagram templates page ===");
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    locale: "en-GB",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(120_000);
  const consoleErrors = [];
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text().slice(0, 300));
  });
  try {
    await login(page, process.env.E2E_ADMIN_EMAIL, PASSWORD);
    if (new URL(page.url()).pathname.startsWith("/app/onboarding")) {
      // Internal admins are redirected through the app shell; navigate directly.
    }
    const response = await page.goto(`${BASE_URL}/app/admin/instagram-templates`, {
      waitUntil: "domcontentloaded",
    });
    assert(response && response.status() === 200, `Admin page HTTP ${response?.status()}`);
    await waitForAnyText(page, /Instagram-derived templates/);

    const templateA = flowResults.A.templates[0];
    const templateB = flowResults.B.templates[0];
    const pageText = await page.locator("body").innerText();
    assert(
      pageText.includes(templateA.template_key),
      `Admin page missing template A key ${templateA.template_key}`,
    );
    assert(
      pageText.includes(templateB.template_key),
      `Admin page missing template B key ${templateB.template_key}`,
    );
    assert(pageText.includes("The Residence MK QA 20270101"), "Admin page missing brand A name");
    assert(pageText.includes("Velora Bedford QA 20270101"), "Admin page missing brand B name");

    // Wait for inline previews to load.
    await page.waitForFunction(
      () => {
        const imgs = Array.from(document.querySelectorAll("img"));
        return imgs.some((img) => img.complete && img.naturalWidth >= 100);
      },
      undefined,
      { timeout: 60_000 },
    );
    const previewCount = await page.evaluate(
      () =>
        Array.from(document.querySelectorAll("img")).filter(
          (img) => img.complete && img.naturalWidth >= 100,
        ).length,
    );
    assert(previewCount >= 1, "Admin page inline template previews did not load");
    await page.screenshot({
      path: path.join(ARTIFACTS_DIR, "admin-instagram-templates.png"),
      fullPage: true,
    });

    // Filter by workspace A.
    await page.goto(
      `${BASE_URL}/app/admin/instagram-templates?workspace=${flowResults.A.summary.workspaceId}`,
      { waitUntil: "domcontentloaded" },
    );
    await waitForAnyText(page, /Instagram-derived templates/);
    const filteredText = await page.locator("body").innerText();
    assert(filteredText.includes(templateA.template_key), "Workspace filter hid template A");
    assert(!filteredText.includes(templateB.template_key), "Workspace filter leaked template B");

    // Search filter.
    await page.goto(
      `${BASE_URL}/app/admin/instagram-templates?q=${encodeURIComponent("velora")}`,
      { waitUntil: "domcontentloaded" },
    );
    await waitForAnyText(page, /Instagram-derived templates/);
    const searchText = await page.locator("body").innerText();
    assert(
      searchText.includes(templateB.template_key) ||
        searchText.includes("Velora Bedford QA 20270101"),
      "Search did not find Velora template",
    );

    // Preview routes: authenticated + unauthenticated.
    const previewUrl = `${BASE_URL}/api/admin/instagram-templates/${templateA.id}/preview?format=INSTAGRAM_SQUARE`;
    const authPreview = await context.request.get(previewUrl);
    assert(authPreview.status() === 200, `Authenticated preview returned ${authPreview.status()}`);
    const contentType = authPreview.headers()["content-type"] || "";
    assert(contentType.startsWith("image/"), `Preview content-type was ${contentType}`);
    const previewBytes = await authPreview.body();
    assert(previewBytes.length > 2_000, `Preview image too small (${previewBytes.length} bytes)`);
    await writeFile(
      path.join(ARTIFACTS_DIR, `admin-preview-${templateA.id}.png`),
      previewBytes,
    );
    const anonPreview = await fetch(previewUrl, { redirect: "manual" });
    assert(
      anonPreview.status !== 200,
      `Preview route leaked to unauthenticated request (${anonPreview.status})`,
    );

    // Status update server action: archive then restore candidate template.
    await page.goto(`${BASE_URL}/app/admin/instagram-templates`, {
      waitUntil: "domcontentloaded",
    });
    await waitForAnyText(page, /Instagram-derived templates/);
    const card = page
      .locator("div")
      .filter({ has: page.locator(`text=${templateA.template_key}`) })
      .filter({ has: page.locator('select[name="status"]') })
      .last();
    const statusSelect = card.locator('select[name="status"]');
    await statusSelect.waitFor({ state: "visible", timeout: 30_000 });
    await statusSelect.selectOption("ARCHIVED");
    await card.getByRole("button", { name: "Save status" }).click();
    await page.waitForTimeout(2_500);
    const afterArchive = await supabaseQuery(
      "instagram_derived_templates",
      `select=id,status&id=eq.${templateA.id}`,
    );
    assert(
      afterArchive[0]?.status === "ARCHIVED",
      `Status update did not archive template (got ${afterArchive[0]?.status})`,
    );
    await page.reload({ waitUntil: "domcontentloaded" });
    await waitForAnyText(page, /Instagram-derived templates/);
    const restoreCard = page
      .locator("div")
      .filter({ has: page.locator(`text=${templateA.template_key}`) })
      .filter({ has: page.locator('select[name="status"]') })
      .last();
    await restoreCard.locator('select[name="status"]').selectOption("APPROVED");
    await restoreCard.getByRole("button", { name: "Save status" }).click();
    await page.waitForTimeout(2_500);
    const afterRestore = await supabaseQuery(
      "instagram_derived_templates",
      `select=id,status&id=eq.${templateA.id}`,
    );
    assert(
      afterRestore[0]?.status === "APPROVED",
      `Status update did not restore template (got ${afterRestore[0]?.status})`,
    );

    results.admin = {
      ok: true,
      templateKeys: [templateA.template_key, templateB.template_key],
      previewCount,
      previewContentType: contentType,
      previewBytes: previewBytes.length,
      anonPreviewStatus: anonPreview.status,
      consoleErrors,
      pageErrors,
    };
    log("Admin verification passed", JSON.stringify(results.admin, null, 2));
  } catch (error) {
    results.admin = {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
      consoleErrors,
      pageErrors,
    };
    await page
      .screenshot({
        path: path.join(ARTIFACTS_DIR, "admin-failure.png"),
        fullPage: true,
      })
      .catch(() => {});
    throw error;
  } finally {
    await context.close();
  }
}

const MODULE_ROUTES = [
  "/app",
  "/app/brands",
  "/app/brands/new",
  "/app/calendar",
  "/app/studio",
  "/app/ai-studio",
  "/app/create",
  "/app/creatives",
  "/app/library",
  "/app/ideas",
  "/app/inbox",
  "/app/inspiration",
  "/app/post-your-own",
  "/app/projects",
  "/app/campaigns",
  "/app/campaigns/new",
  "/app/weekly-review",
  "/app/autopilot",
  "/app/autopilot/setup",
  "/app/brand",
  "/app/brand/assets",
  "/app/brand/brain",
  "/app/brand/business-intelligence",
  "/app/brand/guidelines",
  "/app/brand/learning",
  "/app/brand/products",
  "/app/brand/profile",
  "/app/brand/services",
  "/app/brand/website-intelligence",
  "/app/settings",
  "/app/settings/account",
  "/app/settings/billing",
  "/app/settings/usage",
  "/app/settings/workspace",
  "/app/team",
  "/app/tiktok-publish",
];

const FATAL_TEXT = [
  /Application error: a (client|server)-side exception/i,
  /Internal Server Error/i,
  /Something went wrong/i,
  /This page could not be found/i,
  /Unhandled Runtime Error/i,
];

async function smokeTestModules(context, label, brandId) {
  log(`\n=== Smoke testing modules for ${label} ===`);
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  const consoleErrors = [];
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(message.text().slice(0, 250));
  });
  const routes = [...MODULE_ROUTES];
  if (brandId) routes.push(`/app/brands/${brandId}`);
  const routeResults = {};
  const failures = [];
  for (const route of routes) {
    const start = Date.now();
    let status = 0;
    let finalUrl = "";
    let bodyText = "";
    const errorsBefore = pageErrors.length;
    try {
      const response = await page.goto(`${BASE_URL}${route}`, {
        waitUntil: "domcontentloaded",
        timeout: 60_000,
      });
      status = response?.status() ?? 0;
      await page.waitForTimeout(600);
      finalUrl = page.url();
      bodyText = await page.locator("body").innerText().catch(() => "");
      const fatal = FATAL_TEXT.find((pattern) => pattern.test(bodyText));
      const newPageErrors = pageErrors.slice(errorsBefore);
      const ok =
        status >= 200 &&
        status < 400 &&
        !fatal &&
        newPageErrors.length === 0 &&
        !finalUrl.includes("/login");
      routeResults[route] = {
        ok,
        status,
        finalUrl,
        ms: Date.now() - start,
        fatal: fatal ? String(fatal) : undefined,
        pageErrors: newPageErrors,
        title: await page.title().catch(() => ""),
      };
      if (!ok) {
        failures.push({ route, ...routeResults[route], text: bodyText.slice(0, 300) });
      }
    } catch (error) {
      routeResults[route] = {
        ok: false,
        status,
        finalUrl,
        ms: Date.now() - start,
        error: error instanceof Error ? error.message : String(error),
      };
      failures.push({ route, ...routeResults[route] });
    }
  }
  await page.close();
  results.modules[label] = {
    ok: failures.length === 0,
    routes: routeResults,
    failures,
    consoleErrors,
    pageErrors,
  };
  log(
    `${label}: ${routes.length - failures.length}/${routes.length} routes OK` +
      (failures.length ? `; failures: ${failures.map((f) => f.route).join(", ")}` : ""),
  );
  return failures;
}

async function main() {
  await mkdir(ARTIFACTS_DIR, { recursive: true });
  const required = ["E2E_USER_A_EMAIL", "E2E_USER_B_EMAIL", "E2E_ADMIN_EMAIL", "E2E_PASSWORD"];
  for (const name of required) {
    if (!process.env[name]) throw new Error(`Missing required env var ${name}`);
  }
  for (const flow of FLOWS) {
    if (!flow.email) throw new Error(`Missing email for flow ${flow.key}`);
  }
  const cacheRoot = path.join(process.env.HOME || "", "Library/Caches/ms-playwright");
  const executablePath =
    process.env.E2E_CHROMIUM_EXECUTABLE ||
    [
      path.join(cacheRoot, "chromium_headless_shell-1260/chrome-headless-shell-mac-arm64/chrome-headless-shell"),
      path.join(cacheRoot, "chromium_headless_shell-1259/chrome-headless-shell-mac-arm64/chrome-headless-shell"),
    ].find((candidate) => existsSync(candidate));
  const browser = await chromium.launch(
    executablePath ? { headless: true, executablePath } : { headless: true },
  );
  const shared = { contexts: {} };
  let firstError = null;
  try {
    const flowResults = {};
    for (const flow of FLOWS) {
      const result = await runFlow(browser, flow, shared);
      flowResults[flow.key] = result.db;
    }
    await verifyAdmin(browser, flowResults);
    for (const flow of FLOWS) {
      const result = flowResults[flow.key];
      await smokeTestModules(
        shared.contexts[flow.key],
        `flow${flow.key}`,
        result.brand.id,
      );
    }
  } catch (error) {
    firstError = error;
    results.errors.push(error instanceof Error ? error.message : String(error));
    log("\nE2E FAILED:", error);
  } finally {
    for (const context of Object.values(shared.contexts)) {
      await context.close().catch(() => {});
    }
    await browser.close();
  }
  results.finishedAt = new Date().toISOString();
  await writeFile(
    path.join(ARTIFACTS_DIR, "e2e-results.json"),
    JSON.stringify(results, null, 2),
  );
  log(`\nArtifacts and full results: ${ARTIFACTS_DIR}`);
  if (firstError) process.exitCode = 1;
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

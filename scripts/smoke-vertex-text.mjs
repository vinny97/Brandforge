#!/usr/bin/env node
/**
 * Minimal Vertex AI text smoke test (no image gen, no BrandForge schema).
 *
 * Usage:
 *   GOOGLE_API_KEY=... GOOGLE_CLOUD_PROJECT=... node scripts/smoke-vertex-text.mjs
 * Optional:
 *   GOOGLE_CLOUD_LOCATION=global
 *   GEMINI_TEXT_MODEL=gemini-2.5-flash
 *
 * Host must be aiplatform.googleapis.com (Vertex), never generativelanguage.
 */

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    console.error(`Missing ${name}`);
    process.exit(2);
  }
  return value;
}

const apiKey = required("GOOGLE_API_KEY");
const project = required("GOOGLE_CLOUD_PROJECT");
const location = (process.env.GOOGLE_CLOUD_LOCATION || "global").trim();
const model = (process.env.GEMINI_TEXT_MODEL || "gemini-2.5-flash").trim();

const host =
  location === "global"
    ? "https://aiplatform.googleapis.com"
    : `https://${location}-aiplatform.googleapis.com`;

const endpoint = `${host}/v1/projects/${encodeURIComponent(project)}/locations/${encodeURIComponent(location)}/publishers/google/models/${encodeURIComponent(model)}:generateContent`;

if (endpoint.includes("generativelanguage.googleapis.com")) {
  console.error("Refusing: endpoint is AI Studio host, not Vertex.");
  process.exit(2);
}

console.log(
  JSON.stringify(
    {
      mode: "vertex",
      host,
      project,
      location,
      model,
      endpoint,
    },
    null,
    2,
  ),
);

const body = {
  contents: [
    {
      role: "user",
      parts: [{ text: "Reply with exactly one word: pong" }],
    },
  ],
  generationConfig: {
    temperature: 0,
    maxOutputTokens: 32,
  },
};

const started = Date.now();
const response = await fetch(endpoint, {
  method: "POST",
  headers: {
    "Content-Type": "application/json",
    "x-goog-api-key": apiKey,
  },
  signal: AbortSignal.timeout(30_000),
  body: JSON.stringify(body),
});

const elapsedMs = Date.now() - started;
const payload = await response.json().catch(() => ({}));

const text =
  payload?.candidates?.[0]?.content?.parts
    ?.map((part) => part.text)
    .filter(Boolean)
    .join("")
    ?.trim() ?? null;

const result = {
  ok: response.ok && Boolean(text),
  httpStatus: response.status,
  elapsedMs,
  host,
  model,
  project,
  location,
  text,
  error: payload?.error
    ? {
        code: payload.error.code,
        status: payload.error.status,
        message: String(payload.error.message || "").slice(0, 500),
      }
    : response.ok
      ? null
      : { message: `HTTP ${response.status}` },
};

console.log(JSON.stringify(result, null, 2));
process.exit(result.ok ? 0 : 1);

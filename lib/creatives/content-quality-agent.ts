import "server-only";

export type CqaIssueCode =
  | "EMPTY_CANVAS"
  | "BROKEN_LAYOUT"
  | "TRUNCATED_TEXT"
  | "LOW_CONTRAST"
  | "GARBLED_TEXT"
  | "NO_VISUAL"
  | "OFF_BRIEF"
  | "OTHER";

export type CqaIssue = {
  code: CqaIssueCode;
  severity: "critical" | "warning";
  detail: string;
};

export type CqaRecommendedAction =
  | "APPROVE"
  | "SWITCH_TO_AI_VISUAL"
  | "SWITCH_TO_EDITORIAL_TEMPLATE"
  | "RETRY_RENDER";

export type CqaReviewResult = {
  passed: boolean;
  score: number;
  verdict: "PUBLISH_READY" | "NEEDS_REGENERATION";
  issues: CqaIssue[];
  recommendedAction: CqaRecommendedAction;
  summary: string;
  provider: "openai" | "gemini" | "deterministic" | "skipped";
  model: string | null;
  checkedAt: string;
};

export type CqaReviewInput = {
  imageBytes: Uint8Array;
  mimeType: "image/png" | "image/jpeg";
  brandName: string;
  platform: string;
  headline: string;
  supportingCopy?: string | null;
  caption?: string | null;
  userRequest?: string | null;
  templateId?: string | null;
  hadVisualAsset: boolean;
};

const CQA_PASS_SCORE_THRESHOLD = 65;
const CQA_TIMEOUT_MS = 12_000;

const CQA_SYSTEM_PROMPT = `You are BrandForge's Content Quality Agent (CQA), a strict social-media creative director reviewing a rendered social media post image BEFORE it is shown to a paying business customer.

Evaluate the rendered image harshly against real publish-ready Instagram/TikTok/LinkedIn standards. Reject posts that look broken, empty, unfinished, or amateurish.

Specifically check for:
1. EMPTY_CANVAS: Large dead/empty solid-color area (>45% unused canvas), missing/unfilled multi-column grid slots (e.g. only 1 narrow column filled out of 3), or awkward sparse layout.
2. BROKEN_LAYOUT: Cramped narrow text boxes, overlapping elements, clipped graphics, or misaligned cards.
3. TRUNCATED_TEXT: Visible text cut off mid-sentence or ending with an awkward "..." ellipsis inside a card.
4. LOW_CONTRAST: Text that is hard to read against its background or muddy/washed-out colors.
5. GARBLED_TEXT: Misspelled, distorted, or gibberish AI-generated text in the image.
6. NO_VISUAL: A plain dark/flat text-only card when the user's request clearly asked for a visual scene, product, or illustration.
7. OFF_BRIEF: The visual completely contradicts the brand or user's post request.

Respond with valid JSON ONLY matching this exact schema:
{
  "passed": boolean,
  "score": number (0-100),
  "verdict": "PUBLISH_READY" | "NEEDS_REGENERATION",
  "issues": [{ "code": "EMPTY_CANVAS" | "BROKEN_LAYOUT" | "TRUNCATED_TEXT" | "LOW_CONTRAST" | "GARBLED_TEXT" | "NO_VISUAL" | "OFF_BRIEF" | "OTHER", "severity": "critical" | "warning", "detail": "short explanation" }],
  "recommendedAction": "APPROVE" | "SWITCH_TO_AI_VISUAL" | "SWITCH_TO_EDITORIAL_TEMPLATE" | "RETRY_RENDER",
  "summary": "One concise sentence summarizing visual readiness."
}

Scoring rules:
- Any "critical" issue MUST set passed=false, verdict="NEEDS_REGENERATION", and score <= 55.
- A score below 65 MUST set passed=false and verdict="NEEDS_REGENERATION".
- If the image is a plain text card with broken/empty space and no photo, prefer recommendedAction="SWITCH_TO_AI_VISUAL".
- If the image has a good photo or text-only is appropriate but the template layout is broken, prefer recommendedAction="SWITCH_TO_EDITORIAL_TEMPLATE" or "RETRY_RENDER".`;

function normalizeIssueCode(value: unknown): CqaIssueCode {
  const allowed: CqaIssueCode[] = [
    "EMPTY_CANVAS",
    "BROKEN_LAYOUT",
    "TRUNCATED_TEXT",
    "LOW_CONTRAST",
    "GARBLED_TEXT",
    "NO_VISUAL",
    "OFF_BRIEF",
    "OTHER",
  ];
  return typeof value === "string" && allowed.includes(value as CqaIssueCode)
    ? (value as CqaIssueCode)
    : "OTHER";
}

function normalizeAction(value: unknown): CqaRecommendedAction {
  const allowed: CqaRecommendedAction[] = [
    "APPROVE",
    "SWITCH_TO_AI_VISUAL",
    "SWITCH_TO_EDITORIAL_TEMPLATE",
    "RETRY_RENDER",
  ];
  return typeof value === "string" &&
    allowed.includes(value as CqaRecommendedAction)
    ? (value as CqaRecommendedAction)
    : "RETRY_RENDER";
}

function parseCqaJson(
  rawText: string,
  provider: "openai" | "gemini",
  model: string,
): CqaReviewResult | null {
  const trimmed = rawText.trim();
  const jsonStart = trimmed.indexOf("{");
  const jsonEnd = trimmed.lastIndexOf("}");
  if (jsonStart === -1 || jsonEnd <= jsonStart) return null;
  try {
    const parsed = JSON.parse(trimmed.slice(jsonStart, jsonEnd + 1)) as Record<
      string,
      unknown
    >;
    const rawScore =
      typeof parsed.score === "number" && Number.isFinite(parsed.score)
        ? Math.max(0, Math.min(100, Math.round(parsed.score)))
        : 50;
    const rawIssues = Array.isArray(parsed.issues) ? parsed.issues : [];
    const issues: CqaIssue[] = rawIssues
      .filter((item): item is Record<string, unknown> =>
        Boolean(item && typeof item === "object"),
      )
      .slice(0, 6)
      .map((item) => ({
        code: normalizeIssueCode(item.code),
        severity: item.severity === "critical" ? "critical" : "warning",
        detail:
          typeof item.detail === "string" && item.detail.trim()
            ? item.detail.trim().slice(0, 240)
            : "Visual quality issue detected.",
      }));
    const hasCritical = issues.some((issue) => issue.severity === "critical");
    const passed =
      Boolean(parsed.passed) &&
      !hasCritical &&
      rawScore >= CQA_PASS_SCORE_THRESHOLD;
    const verdict = passed ? "PUBLISH_READY" : "NEEDS_REGENERATION";
    const recommendedAction = passed
      ? "APPROVE"
      : normalizeAction(parsed.recommendedAction);
    return {
      passed,
      score: rawScore,
      verdict,
      issues,
      recommendedAction,
      summary:
        typeof parsed.summary === "string" && parsed.summary.trim()
          ? parsed.summary.trim().slice(0, 300)
          : passed
            ? "Post passed visual quality review."
            : "Post did not meet publish-ready visual standards.",
      provider,
      model,
      checkedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function buildUserContextPrompt(input: CqaReviewInput) {
  return [
    `Brand: ${input.brandName}`,
    `Platform: ${input.platform}`,
    `Template: ${input.templateId ?? "unknown"}`,
    `Has photographic/visual asset: ${input.hadVisualAsset ? "yes" : "no (text-only layout)"}`,
    `Headline: ${input.headline}`,
    input.supportingCopy ? `Supporting copy: ${input.supportingCopy}` : null,
    input.userRequest ? `User request: ${input.userRequest.slice(0, 400)}` : null,
    "Inspect the attached rendered social media image and return the CQA JSON verdict.",
  ]
    .filter(Boolean)
    .join("\n");
}

async function runOpenAiVisionCqa(
  input: CqaReviewInput,
  apiKey: string,
): Promise<CqaReviewResult | null> {
  const model = process.env.CQA_VISION_MODEL?.trim() || "gpt-4.1-mini";
  const base64 = Buffer.from(input.imageBytes).toString("base64");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CQA_TIMEOUT_MS);
  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.1,
        max_tokens: 450,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: CQA_SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              { type: "text", text: buildUserContextPrompt(input) },
              {
                type: "image_url",
                image_url: {
                  url: `data:${input.mimeType};base64,${base64}`,
                  detail: "low",
                },
              },
            ],
          },
        ],
      }),
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) return null;
    return parseCqaJson(content, "openai", model);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

async function runGeminiVisionCqa(
  input: CqaReviewInput,
  apiKey: string,
): Promise<CqaReviewResult | null> {
  const model = process.env.CQA_GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  const base64 = Buffer.from(input.imageBytes).toString("base64");
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), CQA_TIMEOUT_MS);
  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `${CQA_SYSTEM_PROMPT}\n\n${buildUserContextPrompt(input)}`,
                },
                {
                  inlineData: {
                    mimeType: input.mimeType,
                    data: base64,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 500,
            responseMimeType: "application/json",
          },
        }),
        signal: controller.signal,
      },
    );
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const content = payload.candidates?.[0]?.content?.parts
      ?.map((part) => part.text ?? "")
      .join("");
    if (!content) return null;
    return parseCqaJson(content, "gemini", model);
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Content Quality Agent (CQA): inspects the final rendered post image before
 * it is shown to the client and flags broken layouts, empty canvases,
 * truncated text, or missing visuals so the pipeline can auto-regenerate.
 */
export async function reviewCreativeWithCqa(
  input: CqaReviewInput,
): Promise<CqaReviewResult> {
  const checkedAt = new Date().toISOString();

  // Fast deterministic pre-checks before spending any vision tokens.
  if (input.imageBytes.byteLength < 8_000) {
    return {
      passed: false,
      score: 10,
      verdict: "NEEDS_REGENERATION",
      issues: [
        {
          code: "EMPTY_CANVAS",
          severity: "critical",
          detail: "Rendered image file is unusually small and may be blank.",
        },
      ],
      recommendedAction: input.hadVisualAsset
        ? "RETRY_RENDER"
        : "SWITCH_TO_AI_VISUAL",
      summary: "Rendered image appears blank or corrupted.",
      provider: "deterministic",
      model: null,
      checkedAt,
    };
  }

  if (process.env.FEATURE_CONTENT_QUALITY_AGENT === "false") {
    return {
      passed: true,
      score: 100,
      verdict: "PUBLISH_READY",
      issues: [],
      recommendedAction: "APPROVE",
      summary: "Content Quality Agent disabled by feature flag.",
      provider: "skipped",
      model: null,
      checkedAt,
    };
  }

  const openAiKey = process.env.OPENAI_API_KEY?.trim();
  if (openAiKey) {
    const result = await runOpenAiVisionCqa(input, openAiKey);
    if (result) return result;
  }

  const geminiKey =
    process.env.GEMINI_API_KEY?.trim() || process.env.GOOGLE_API_KEY?.trim();
  if (geminiKey) {
    const result = await runGeminiVisionCqa(input, geminiKey);
    if (result) return result;
  }

  // Fail-open when no vision provider is configured or reachable so we never
  // block generation on a transient QA API outage.
  return {
    passed: true,
    score: 80,
    verdict: "PUBLISH_READY",
    issues: [],
    recommendedAction: "APPROVE",
    summary: "Vision CQA skipped because no vision provider responded.",
    provider: "skipped",
    model: null,
    checkedAt,
  };
}

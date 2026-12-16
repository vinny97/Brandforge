import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import type { EditableCreativeDocumentV1 } from "./contracts";

export type EditLearningSignal = {
  preferenceType: "COPY_STYLE" | "AVOID_WORD" | "LAYOUT_STYLE";
  key: string;
  instruction: string;
  confidenceDelta: number;
  detail: Record<string, unknown>;
};

const EMOJI_REGEX = /\p{Extended_Pictographic}/u;
const ONE_OFF_NUMERIC_ONLY_REGEX =
  /^[\s£$€¥%.,:/\-+0-9a-z]*\d+[\s£$€¥%.,:/\-+0-9a-z]*$/i;

const STYLE_BUZZWORDS = new Set([
  "heavenly",
  "ultimate",
  "revolutionary",
  "game-changing",
  "stunning",
  "elevate",
  "unleash",
  "seamless",
  "amazing",
  "incredible",
  "magical",
  "luxurious",
  "bespoke",
  "unmatched",
  "extraordinary",
  "effortless",
  "timeless",
  "curated",
]);

function normalizeWords(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/[^\p{L}\p{N}'-]+/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}

function textByRole(
  document: EditableCreativeDocumentV1,
  role: "HEADLINE" | "BODY_TEXT" | "CTA",
): string {
  const layer = document.layers.find(
    (candidate) => candidate.type === "TEXT" && candidate.semanticRole === role,
  );
  return layer?.type === "TEXT" ? layer.text.value.trim() : "";
}

function isOneOffNumericEdit(before: string, after: string): boolean {
  const beforeNoNumbers = before.replace(/[\d£$€¥%.,:/-]+/g, "").trim();
  const afterNoNumbers = after.replace(/[\d£$€¥%.,:/-]+/g, "").trim();
  if (
    beforeNoNumbers.length > 0 &&
    beforeNoNumbers.toLowerCase() === afterNoNumbers.toLowerCase()
  ) {
    return true;
  }
  return (
    ONE_OFF_NUMERIC_ONLY_REGEX.test(before) &&
    ONE_OFF_NUMERIC_ONLY_REGEX.test(after)
  );
}

function cornerLabelForLayer(
  document: EditableCreativeDocumentV1,
  geometry: { x: number; y: number; width: number; height: number },
): string | null {
  const centerX = geometry.x + geometry.width / 2;
  const centerY = geometry.y + geometry.height / 2;
  const xRatio = centerX / document.format.width;
  const yRatio = centerY / document.format.height;
  const horizontal = xRatio <= 0.35 ? "left" : xRatio >= 0.65 ? "right" : null;
  const vertical = yRatio <= 0.35 ? "top" : yRatio >= 0.65 ? "bottom" : null;
  if (!horizontal || !vertical) return null;
  return `${vertical}-${horizontal}`;
}

/**
 * Deterministically extracts reusable brand preferences from a user's saved
 * creative edit diff (zero LLM cost). One-off edits such as prices, dates,
 * numbers, or single-character typos produce no signals.
 */
export function extractEditLearningSignals(input: {
  previousDocument: EditableCreativeDocumentV1;
  nextDocument: EditableCreativeDocumentV1;
}): EditLearningSignal[] {
  const signals: EditLearningSignal[] = [];
  const seenKeys = new Set<string>();
  const addSignal = (signal: EditLearningSignal) => {
    const composite = `${signal.preferenceType}:${signal.key}`;
    if (seenKeys.has(composite)) return;
    seenKeys.add(composite);
    signals.push(signal);
  };

  const roles: Array<"HEADLINE" | "BODY_TEXT" | "CTA"> = [
    "HEADLINE",
    "BODY_TEXT",
    "CTA",
  ];

  const beforeCombined = roles
    .map((role) => textByRole(input.previousDocument, role))
    .join(" ");
  const afterCombined = roles
    .map((role) => textByRole(input.nextDocument, role))
    .join(" ");

  if (
    beforeCombined !== afterCombined &&
    !isOneOffNumericEdit(beforeCombined, afterCombined)
  ) {
    // 1. User stripped all emojis from copy
    if (EMOJI_REGEX.test(beforeCombined) && !EMOJI_REGEX.test(afterCombined)) {
      addSignal({
        preferenceType: "COPY_STYLE",
        key: "avoid_emojis",
        instruction: "Avoid using emojis in post headlines and copy.",
        confidenceDelta: 0.35,
        detail: { source: "creative_editor_diff" },
      });
    }

    // 2. User stripped exclamation marks from copy
    if (beforeCombined.includes("!") && !afterCombined.includes("!")) {
      addSignal({
        preferenceType: "COPY_STYLE",
        key: "avoid_exclamation_marks",
        instruction: "Avoid exclamation marks in headlines and copy.",
        confidenceDelta: 0.25,
        detail: { source: "creative_editor_diff" },
      });
    }

    // 3. User deliberately removed a hype/buzzword while keeping other words
    const beforeWords = new Set(normalizeWords(beforeCombined));
    const afterWords = new Set(normalizeWords(afterCombined));
    if (afterWords.size >= 2) {
      for (const word of beforeWords) {
        if (!afterWords.has(word) && STYLE_BUZZWORDS.has(word)) {
          addSignal({
            preferenceType: "AVOID_WORD",
            key: `avoid_word:${word}`,
            instruction: `Avoid using the word "${word}" in brand copy.`,
            confidenceDelta: 0.35,
            detail: { removedWord: word, source: "creative_editor_diff" },
          });
        }
      }
    }
  }

  // 4. Headline significantly shortened to a punchy <= 5 words
  const beforeHeadline = textByRole(input.previousDocument, "HEADLINE");
  const afterHeadline = textByRole(input.nextDocument, "HEADLINE");
  if (
    beforeHeadline &&
    afterHeadline &&
    beforeHeadline !== afterHeadline &&
    !isOneOffNumericEdit(beforeHeadline, afterHeadline)
  ) {
    const beforeCount = normalizeWords(beforeHeadline).length;
    const afterCount = normalizeWords(afterHeadline).length;
    if (
      beforeCount >= 6 &&
      afterCount >= 2 &&
      afterCount <= 5 &&
      afterHeadline.length <= beforeHeadline.length * 0.65
    ) {
      addSignal({
        preferenceType: "COPY_STYLE",
        key: "prefer_short_headlines",
        instruction: "Keep headlines concise and punchy (5 words or fewer).",
        confidenceDelta: 0.25,
        detail: {
          beforeWordCount: beforeCount,
          afterWordCount: afterCount,
          source: "creative_editor_diff",
        },
      });
    }
  }

  // 5. Optional text layer hidden by the user
  for (const role of ["BODY_TEXT", "CTA"] as const) {
    const beforeLayer = input.previousDocument.layers.find(
      (layer) => layer.semanticRole === role,
    );
    const afterLayer = input.nextDocument.layers.find(
      (layer) => layer.semanticRole === role,
    );
    if (beforeLayer?.visible && afterLayer && !afterLayer.visible) {
      const label = role === "BODY_TEXT" ? "supporting text" : "CTA";
      addSignal({
        preferenceType: "LAYOUT_STYLE",
        key: `hide_${role.toLowerCase()}`,
        instruction: `Prefer cleaner layouts with minimal or hidden ${label}.`,
        confidenceDelta: 0.2,
        detail: { role, source: "creative_editor_diff" },
      });
    }
  }

  // 6. Logo moved significantly to a specific corner
  const beforeLogo = input.previousDocument.layers.find(
    (layer) => layer.semanticRole === "LOGO",
  );
  const afterLogo = input.nextDocument.layers.find(
    (layer) => layer.semanticRole === "LOGO",
  );
  if (beforeLogo && afterLogo && afterLogo.visible) {
    const distance = Math.hypot(
      afterLogo.geometry.x - beforeLogo.geometry.x,
      afterLogo.geometry.y - beforeLogo.geometry.y,
    );
    if (distance >= 60) {
      const corner = cornerLabelForLayer(
        input.nextDocument,
        afterLogo.geometry,
      );
      if (corner) {
        addSignal({
          preferenceType: "LAYOUT_STYLE",
          key: "logo_placement",
          instruction: `Place the brand logo in the ${corner.replace("-", " ")} corner.`,
          confidenceDelta: 0.25,
          detail: { corner, source: "creative_editor_diff" },
        });
      }
    }
  }

  return signals;
}

/**
 * Records an EDITED learning event and updates tentative brand preferences
 * without ever overriding rules that the user has explicitly CONFIRMED or REJECTED.
 */
export async function recordCreativeEditLearning(input: {
  brandId: string;
  projectId: string;
  creativeVersionId: string;
  actorId: string;
  previousDocument: EditableCreativeDocumentV1;
  nextDocument: EditableCreativeDocumentV1;
}): Promise<{ recordedSignals: number }> {
  const signals = extractEditLearningSignals({
    previousDocument: input.previousDocument,
    nextDocument: input.nextDocument,
  });

  const beforeSummary = {
    headline: textByRole(input.previousDocument, "HEADLINE"),
    supportingCopy: textByRole(input.previousDocument, "BODY_TEXT"),
    cta: textByRole(input.previousDocument, "CTA"),
  };
  const afterSummary = {
    headline: textByRole(input.nextDocument, "HEADLINE"),
    supportingCopy: textByRole(input.nextDocument, "BODY_TEXT"),
    cta: textByRole(input.nextDocument, "CTA"),
  };

  const database = createSupabaseAdminClient();
  const { error: eventError } = await database
    .from("brand_learning_events")
    .insert({
      brand_id: input.brandId,
      project_id: input.projectId,
      creative_version_id: input.creativeVersionId,
      event_type: "EDITED",
      before_value: beforeSummary,
      after_value: afterSummary,
      reason: signals.length
        ? `Learned ${signals.length} preference signal(s) from creative editor save.`
        : "Saved creative editor changes.",
      metadata: {
        source: "creative_editor",
        signals: signals.map((s) => ({
          preferenceType: s.preferenceType,
          key: s.key,
          instruction: s.instruction,
        })),
      },
      created_by_user_id: input.actorId,
    });
  if (eventError) throw eventError;

  const now = new Date().toISOString();
  for (const signal of signals) {
    const { data: existing, error: lookupError } = await database
      .from("brand_preferences")
      .select("id,confidence,evidence_count,status")
      .eq("brand_id", input.brandId)
      .eq("preference_type", signal.preferenceType)
      .eq("key", signal.key)
      .maybeSingle();
    if (lookupError) throw lookupError;

    // Never override a rule the user explicitly confirmed or rejected.
    if (
      existing &&
      (existing.status === "REJECTED" || existing.status === "CONFIRMED")
    ) {
      continue;
    }

    if (existing) {
      const nextConfidence = Math.min(
        0.95,
        Number(existing.confidence) + signal.confidenceDelta,
      );
      const { error: updateError } = await database
        .from("brand_preferences")
        .update({
          value: {
            instruction: signal.instruction,
            learnedFrom: "creative_editor_edits",
            ...signal.detail,
          },
          confidence: Number(nextConfidence.toFixed(3)),
          evidence_count: Number(existing.evidence_count) + 1,
          last_observed_at: now,
          updated_at: now,
        })
        .eq("id", existing.id);
      if (updateError) throw updateError;
    } else {
      const { error: insertError } = await database
        .from("brand_preferences")
        .insert({
          brand_id: input.brandId,
          preference_type: signal.preferenceType,
          key: signal.key,
          value: {
            instruction: signal.instruction,
            learnedFrom: "creative_editor_edits",
            ...signal.detail,
          },
          confidence: Number(Math.min(0.95, signal.confidenceDelta).toFixed(3)),
          evidence_count: 1,
          status: "TENTATIVE",
          last_observed_at: now,
        });
      if (insertError && insertError.code !== "23505") throw insertError;
    }
  }

  return { recordedSignals: signals.length };
}

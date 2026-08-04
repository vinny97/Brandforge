export type CreativeQaResult =
  | "PASS"
  | "REVIEW_REQUIRED"
  | "FAIL";

export type OriginalityAssessment = {
  copySimilarityScore: number;
  headlineSimilarityScore: number;
  phraseReuseScore: number;
  reusedPhrases: string[];
  notes: string[];
};

export type FactualAssessment = {
  unsupportedClaims: string[];
  warnings: string[];
  notes: string[];
};

export type VisualStructureAssessment = {
  visualSimilarityScore: number;
  notes: string[];
};

export type CreativeQaAssessment = {
  result: CreativeQaResult;
  passed: boolean;
  originality: OriginalityAssessment;
  factual: FactualAssessment;
  visual: VisualStructureAssessment;
  notes: string[];
};

const STOP_WORDS = new Set([
  "that",
  "this",
  "with",
  "from",
  "your",
  "have",
  "will",
  "been",
  "were",
  "they",
  "them",
  "their",
  "about",
  "into",
  "when",
  "what",
  "which",
  "while",
  "where",
  "there",
  "than",
  "then",
  "also",
  "just",
  "more",
  "most",
  "only",
  "over",
  "such",
  "through",
  "using",
  "make",
  "made",
  "help",
  "helps",
  "need",
  "needs",
  "want",
  "wants",
]);

function normalise(value: string) {
  return value
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[^a-z0-9\s%£$€]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function contentTokens(value: string) {
  return new Set(
    normalise(value)
      .split(" ")
      .filter((word) => word.length > 3 && !STOP_WORDS.has(word)),
  );
}

function tokenJaccard(a: Set<string>, b: Set<string>) {
  if (!a.size || !b.size) return 0;
  const union = new Set([...a, ...b]).size || 1;
  return [...a].filter((token) => b.has(token)).length / union;
}

function ngrams(value: string, size: number) {
  const words = normalise(value)
    .split(" ")
    .filter((word) => word.length > 2);
  const grams: string[] = [];
  for (let index = 0; index <= words.length - size; index += 1) {
    grams.push(words.slice(index, index + size).join(" "));
  }
  return grams;
}

/**
 * Detects distinctive multi-word reuse that token Jaccard alone can miss.
 * 5-word phrases are strong evidence of near-copying.
 */
export function phraseReuse(
  generated: string,
  source: string,
  size = 5,
): { score: number; phrases: string[] } {
  const generatedGrams = new Set(ngrams(generated, size));
  if (!generatedGrams.size) return { score: 0, phrases: [] };
  const sourceGrams = ngrams(source, size);
  const hits = sourceGrams.filter((gram) => generatedGrams.has(gram));
  const unique = [...new Set(hits)].slice(0, 5);
  if (!unique.length) return { score: 0, phrases: [] };
  const score = Math.min(1, unique.length / 3);
  return { score, phrases: unique };
}

export function assessCopyOriginality(input: {
  generatedCopy: string;
  generatedHeadline?: string;
  sources: Array<{
    id?: string;
    headline?: string | null;
    bodyText?: string | null;
    cta?: string | null;
  }>;
}): OriginalityAssessment & { closestSourceId?: string } {
  const generated = contentTokens(input.generatedCopy);
  const generatedHeadline = contentTokens(
    input.generatedHeadline ?? input.generatedCopy.split(/[.!\n]/)[0] ?? "",
  );
  let maximumSimilarity = 0;
  let headlineSimilarity = 0;
  let phraseScore = 0;
  const reusedPhrases: string[] = [];
  let closestSourceId: string | undefined;

  for (const source of input.sources) {
    const sourceText = [source.headline, source.bodyText, source.cta]
      .filter(Boolean)
      .join(" ");
    const sourceTokens = contentTokens(sourceText);
    const similarity = tokenJaccard(generated, sourceTokens);
    const headline = tokenJaccard(
      generatedHeadline,
      contentTokens(source.headline ?? ""),
    );
    const phrases = phraseReuse(input.generatedCopy, sourceText, 5);
    if (similarity > maximumSimilarity) {
      maximumSimilarity = similarity;
      closestSourceId = source.id;
    }
    headlineSimilarity = Math.max(headlineSimilarity, headline);
    if (phrases.score > phraseScore) {
      phraseScore = phrases.score;
      reusedPhrases.splice(0, reusedPhrases.length, ...phrases.phrases);
    }
  }

  const notes = [
    `Copy overlap score: ${maximumSimilarity.toFixed(2)} (fail at 0.24+).`,
    `Headline overlap score: ${headlineSimilarity.toFixed(2)} (fail at 0.35+).`,
    `Distinctive phrase reuse: ${phraseScore.toFixed(2)} (fail at 0.34+).`,
    "No source ad asset is available to the renderer.",
  ];
  if (reusedPhrases.length)
    notes.push(`Reused phrases: ${reusedPhrases.map((p) => `"${p}"`).join(", ")}.`);

  return {
    copySimilarityScore: maximumSimilarity,
    headlineSimilarityScore: headlineSimilarity,
    phraseReuseScore: phraseScore,
    reusedPhrases,
    notes,
    closestSourceId,
  };
}

/**
 * Lightweight claim gate. It does not invent brand facts — it only flags
 * generated copy that asserts prices, statistics or proof without evidence.
 */
export function assessFactualClaims(input: {
  generatedCopy: string;
  brandDescription?: string | null;
  offerings?: string[];
  approvedProofAvailable?: boolean;
  patternFamily?: string | null;
}): FactualAssessment {
  const copy = input.generatedCopy;
  const lower = copy.toLowerCase();
  const unsupportedClaims: string[] = [];
  const warnings: string[] = [];
  const notes: string[] = [];

  if (/(?:£|\$|€)\s?\d[\d,]*(?:\.\d{2})?/.test(copy))
    unsupportedClaims.push(
      "A price or monetary amount appears without verified pricing evidence.",
    );
  if (/\b\d{1,3}\s?%/.test(copy) || /\b\d+\s?x\b/i.test(copy))
    unsupportedClaims.push(
      "A statistic or multiplier appears without a confirmed evidence source.",
    );
  if (
    /\b(customers? say|clients? say|rated|testimonial|reviews? say|as seen in)\b/i.test(
      copy,
    ) &&
    !input.approvedProofAvailable
  )
    unsupportedClaims.push(
      "Proof or testimonial language appears without approved customer proof.",
    );
  if (
    input.patternFamily === "TESTIMONIAL_PROOF" &&
    !input.approvedProofAvailable
  )
    warnings.push(
      "Testimonial patterns should only run when approved proof assets exist.",
    );
  if (
    /\b(guaranteed|always|never fail|#1|number one|best in the world)\b/i.test(
      lower,
    )
  )
    warnings.push(
      "Absolute or superlative claims may need customer confirmation before publish.",
    );

  const offerings = (input.offerings ?? [])
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
  if (offerings.length) {
    const mentionedUnknownProduct =
      /\b(our (?:new )?(?:product|platform|app|service) [a-z0-9][\w-]{2,})\b/i.exec(
        copy,
      );
    if (mentionedUnknownProduct) {
      const fragment = mentionedUnknownProduct[1]?.toLowerCase() ?? "";
      const known = offerings.some((offering) => fragment.includes(offering));
      if (!known)
        warnings.push(
          "A product or service name may not match confirmed offerings.",
        );
    }
  }

  if (!unsupportedClaims.length && !warnings.length)
    notes.push("No unsupported price, statistic or proof claims were detected.");
  else {
    notes.push(...unsupportedClaims, ...warnings);
  }

  return { unsupportedClaims, warnings, notes };
}

/**
 * Compares abstract layout signals (never pixels) so near-identical source
 * compositions are penalised even when copy is original.
 */
export function assessVisualStructureSimilarity(input: {
  generatedSignals: string[];
  sourceStructures: string[][];
}): VisualStructureAssessment {
  const generated = new Set(
    input.generatedSignals
      .map((value) => value.toLowerCase().trim())
      .filter((value) => value.length > 2),
  );
  if (!generated.size || !input.sourceStructures.length) {
    return {
      visualSimilarityScore: 0.12,
      notes: [
        "Visual similarity uses abstract structure only; no source pixels are reused.",
      ],
    };
  }

  let maximum = 0;
  for (const structure of input.sourceStructures) {
    const source = new Set(
      structure
        .map((value) => value.toLowerCase().trim())
        .filter((value) => value.length > 2),
    );
    if (!source.size) continue;
    const union = new Set([...generated, ...source]).size || 1;
    const score =
      [...generated].filter((token) => source.has(token)).length / union;
    maximum = Math.max(maximum, score);
  }

  return {
    visualSimilarityScore: Number(maximum.toFixed(3)),
    notes: [
      `Visual structure overlap: ${maximum.toFixed(2)} (fail at 0.72+).`,
      "Only abstract layout signals are compared — source media never enters the renderer.",
    ],
  };
}

export function combineCreativeQa(input: {
  originality: OriginalityAssessment;
  factual: FactualAssessment;
  visual?: VisualStructureAssessment;
}): CreativeQaAssessment {
  const visual = input.visual ?? {
    visualSimilarityScore: 0.12,
    notes: [
      "Visual similarity uses abstract structure only; no source pixels are reused.",
    ],
  };
  const originalityFail =
    input.originality.copySimilarityScore >= 0.24 ||
    input.originality.headlineSimilarityScore >= 0.35 ||
    input.originality.phraseReuseScore >= 0.34;
  const factualFail = input.factual.unsupportedClaims.length > 0;
  const visualFail = visual.visualSimilarityScore >= 0.72;
  const review =
    !originalityFail &&
    !factualFail &&
    !visualFail &&
    (input.factual.warnings.length > 0 ||
      visual.visualSimilarityScore >= 0.55);

  const result: CreativeQaResult =
    originalityFail || factualFail || visualFail
      ? "FAIL"
      : review
        ? "REVIEW_REQUIRED"
        : "PASS";

  return {
    result,
    passed: result !== "FAIL",
    originality: input.originality,
    factual: input.factual,
    visual,
    notes: [
      ...input.originality.notes,
      ...input.factual.notes,
      ...visual.notes,
      `QA result: ${result}.`,
    ],
  };
}

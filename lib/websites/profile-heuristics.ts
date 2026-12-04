const HEX_COLOUR = /#[0-9a-f]{6}\b/gi;

/**
 * Short homepage headlines are often picked up as an "industry" by early
 * extraction. Keep that field categorical: a category describes what the
 * business is, rather than selling its mood or location.
 */
const categoryMarketingCopy =
  /\b(?:in the heart of|your perfect|winter escape|never looked so good|dine in style|stay in luxury|indulgent dining|opulence)\b/i;

export function isLikelyBusinessCategory(
  value: string | null | undefined,
) {
  const candidate = value?.replace(/\s+/g, " ").trim() ?? "";
  return Boolean(
    candidate &&
      candidate.length <= 60 &&
      candidate.split(/\s+/).length <= 7 &&
      !/[.!?]$/.test(candidate) &&
      !categoryMarketingCopy.test(candidate),
  );
}

function atWordBoundary(value: string, max: number) {
  const compact = value.replace(/\s+/g, " ").trim();
  if (compact.length <= max) return compact;
  const shortened = compact.slice(0, max + 1);
  const boundary = shortened.lastIndexOf(" ");
  return `${shortened.slice(0, boundary > max * 0.65 ? boundary : max).trim()}…`;
}

export function oneLineSummary(value: string | null | undefined, max = 160) {
  const compact = value?.replace(/\s+/g, " ").trim() ?? "";
  if (!compact) return null;
  const firstSentence = compact.match(/^.*?[.!?](?:\s|$)/)?.[0]?.trim();
  return atWordBoundary(firstSentence || compact, max);
}

export function conciseIndustry(
  value: string | null | undefined,
  evidence: string,
) {
  const candidate = value?.replace(/\s+/g, " ").trim() ?? "";
  if (isLikelyBusinessCategory(candidate)) return candidate;

  const text = evidence.toLowerCase();
  const rules: Array<[RegExp, string]> = [
    [
      /(?:influencer|creator) (?:campaign|marketing)/,
      "Influencer marketing software",
    ],
    [
      /(?:ecommerce|e-commerce).*(?:software|platform|workflow)/,
      "Ecommerce software",
    ],
    [/(?:restaurant|café|cafe|coffee shop)/, "Hospitality"],
    [/(?:accounting|bookkeeping)/, "Accounting"],
    [/(?:property|real estate)/, "Real estate"],
    [/(?:fitness|gym|personal training)/, "Fitness"],
    [/(?:beauty|skincare|cosmetics)/, "Beauty"],
  ];
  return rules.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}

export function audienceCluesFromText(values: string[]) {
  return [
    ...new Set(
      values
        .map((value) => value.replace(/\s+/g, " ").trim())
        .filter(
          (value) =>
            value.length >= 12 &&
            value.length <= 260 &&
            /(?:built|designed|made|ideal|best)\s+for|who\s+.+\s+for|target(?:ed|ing)?/i.test(
              value,
            ),
        )
        .map((value) =>
          value
            .replace(/^who\s+.+?\s+for\??\s*/i, "")
            .replace(
              /^[^.]*?\b(?:is|are)\s+(?:built|designed|made)\s+for\s+/i,
              "",
            )
            .replace(/^(?:built|designed|made|ideal|best)\s+for\s+/i, "")
            .replace(/[.!?]+$/, "")
            .trim(),
        )
        .filter(Boolean),
    ),
  ].slice(0, 8);
}

export function chooseTargetAudience(generated: string[], extracted: string[]) {
  const candidates = [...generated, ...extracted]
    .map((value) => oneLineSummary(value, 220))
    .filter((value): value is string => Boolean(value))
    .filter((value) => !/^people interested in\b/i.test(value));
  return [...new Set(candidates)].slice(0, 3).join("\n\n") || null;
}

export function selectCallsToAction(labels: string[]) {
  return [
    ...new Set(
      labels
        .map((label) => label.replace(/\s+/g, " ").trim())
        .filter(
          (label) =>
            label.length >= 2 &&
            label.length <= 40 &&
            label.split(/\s+/).length <= 7 &&
            /^(?:book|buy|shop|start|contact|get|learn|visit|order|try|join|subscribe|request|view|see|discover|explore)\b/i.test(
              label,
            ),
        ),
    ),
  ];
}

export function extractProminentColours(styles: string) {
  const variables = [
    ...styles.matchAll(
      /(--[\w-]*(?:primary|secondary|accent|brand)[\w-]*)\s*:\s*(#[0-9a-f]{6})\b/gi,
    ),
  ].map((match) => ({
    name: match[1].toLowerCase(),
    colour: match[2].toUpperCase(),
  }));
  const priority = (name: string) => {
    if (/primary$/.test(name)) return 0;
    if (/primary-500$/.test(name)) return 1;
    if (/secondary$/.test(name)) return 2;
    if (/accent$/.test(name)) return 3;
    if (name.includes("primary")) return 4;
    if (name.includes("secondary")) return 5;
    if (name.includes("accent")) return 6;
    return 7;
  };
  variables.sort((left, right) => priority(left.name) - priority(right.name));

  const counts = new Map<string, number>();
  for (const colour of styles.match(HEX_COLOUR) ?? []) {
    const normalised = colour.toUpperCase();
    counts.set(normalised, (counts.get(normalised) ?? 0) + 1);
  }
  const frequent = [...counts.entries()]
    .sort((left, right) => right[1] - left[1])
    .map(([colour]) => colour);
  return [
    ...new Set([...variables.map(({ colour }) => colour), ...frequent]),
  ].slice(0, 16);
}

import type { CandidateOpportunity } from "./types";

function overlaps(a: CandidateOpportunity, b: CandidateOpportunity) {
  const aStart = (a.startsAt ?? new Date(0)).getTime();
  const bStart = (b.startsAt ?? new Date(0)).getTime();
  return aStart <= b.expiresAt.getTime() && bStart <= a.expiresAt.getTime();
}

function related(a: CandidateOpportunity, b: CandidateOpportunity) {
  const keys = new Set(a.mergeKeys);
  return overlaps(a, b) && b.mergeKeys.some((key) => keys.has(key));
}

const categoryOrder = [
  "SPORTS",
  "EVENT",
  "HOLIDAY",
  "WEATHER",
  "SEASONAL",
  "PRODUCT",
  "SERVICE",
  "LOCAL",
  "PROMOTION",
  "ANNOUNCEMENT",
  "GENERAL",
] as const;

export function mergeCandidates(candidates: CandidateOpportunity[]) {
  const groups: CandidateOpportunity[][] = [];
  for (const candidate of candidates) {
    const matches = groups.filter((group) =>
      group.some((existing) => related(existing, candidate)),
    );
    if (!matches.length) {
      groups.push([candidate]);
      continue;
    }
    const target = matches[0];
    target.push(candidate);
    for (const extra of matches.slice(1)) {
      target.push(...extra);
      groups.splice(groups.indexOf(extra), 1);
    }
  }
  return groups.map((group) => {
    if (group.length === 1) return group[0];
    const primary = [...group].sort(
      (a, b) =>
        categoryOrder.indexOf(a.category) - categoryOrder.indexOf(b.category) ||
        b.confidence - a.confidence,
    )[0];
    const products = [...new Set(group.flatMap((item) => item.products ?? []))];
    const services = [...new Set(group.flatMap((item) => item.services ?? []))];
    const offering = products[0] ?? services[0];
    const supporting =
      group.find((item) => item !== primary) ?? group[1] ?? primary;
    const title = offering
      ? `${primary.title}: promote ${offering}`
      : `${primary.title}: ${supporting.title}`;
    return {
      ...primary,
      candidateKey: group
        .map((item) => item.candidateKey)
        .sort()
        .join("+"),
      sourceId: group
        .map((item) => item.sourceId)
        .sort()
        .join("+"),
      source: group
        .map((item) => item.source)
        .sort()
        .join("+"),
      title: title.slice(0, 240),
      summary: `${primary.summary} ${supporting.summary}`.slice(0, 1000),
      confidence: Math.max(...group.map((item) => item.confidence)),
      startsAt: group
        .map((item) => item.startsAt)
        .filter((value): value is Date => Boolean(value))
        .sort((a, b) => a.getTime() - b.getTime())[0],
      expiresAt: new Date(
        Math.min(...group.map((item) => item.expiresAt.getTime())),
      ),
      mergeKeys: [...new Set(group.flatMap((item) => item.mergeKeys))],
      subjects: [...new Set(group.flatMap((item) => item.subjects))],
      recommendedFormats: [
        ...new Set(group.flatMap((item) => item.recommendedFormats)),
      ],
      context: Object.fromEntries(
        group.map((item) => [item.sourceId, item.context]),
      ),
      products,
      services,
      supports: [
        ...new Map(
          group
            .flatMap((item) => item.supports ?? [])
            .map((support) => [
              `${support.type}:${support.id ?? support.label}`,
              support,
            ]),
        ).values(),
      ],
      matches: {
        businessCategory: group.some((item) => item.matches.businessCategory),
        businessGoal: group.some((item) => item.matches.businessGoal),
        contextPreference: group.some((item) => item.matches.contextPreference),
        websiteOffering: group.some((item) => item.matches.websiteOffering),
        seasonalProduct: group.some((item) => item.matches.seasonalProduct),
        campaign: group.some((item) => item.matches.campaign),
      },
      reasons: group.flatMap((item) => item.reasons ?? []),
    };
  });
}

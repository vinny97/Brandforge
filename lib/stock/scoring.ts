export type StockCandidateScoreInput = {
  semanticRelevance: number;
  visualQuality: number;
  orientationFit: number;
  compositionSpace: number;
  brandMoodFit: number;
  subjectClarity: number;
  clichePenalty?: number;
  recentUsagePenalty?: number;
  personRiskPenalty?: number;
  duplicationPenalty?: number;
};

export type StockCandidateScore = StockCandidateScoreInput & { total: number };

const bounded = (value: number) => Math.min(1, Math.max(0, value));

export function scoreStockCandidate(
  input: StockCandidateScoreInput,
): StockCandidateScore {
  const positive =
    bounded(input.semanticRelevance) * 0.3 +
    bounded(input.visualQuality) * 0.17 +
    bounded(input.orientationFit) * 0.15 +
    bounded(input.compositionSpace) * 0.12 +
    bounded(input.brandMoodFit) * 0.14 +
    bounded(input.subjectClarity) * 0.12;
  const penalty =
    bounded(input.clichePenalty ?? 0) * 0.25 +
    bounded(input.recentUsagePenalty ?? 0) * 0.25 +
    bounded(input.personRiskPenalty ?? 0) * 0.3 +
    bounded(input.duplicationPenalty ?? 0) * 0.35;
  return { ...input, total: Math.max(0, Math.min(1, positive - penalty)) };
}

import type { StockSearchRequest } from "./providers";

const cliches = [
  /rocket growth/gi,
  /business handshake/gi,
  /chess strategy/gi,
  /people pointing at (?:a )?laptop/gi,
  /generic office meeting/gi,
  /light bulb idea/gi,
  /target bullseye/gi,
  /money imagery/gi,
];

export function buildStockSearchQuery(input: {
  slideRole: string;
  visualIntent: string;
  audience?: string;
  businessCategory?: string;
  mood?: string;
}) {
  const source = [
    input.visualIntent,
    input.audience,
    input.businessCategory,
    input.mood,
    input.slideRole === "hook" ? "vertical" : undefined,
  ]
    .filter(Boolean)
    .join(" ")
    .replace(/https?:\/\/\S+/g, " ")
    .replace(/[#@][\w-]+/g, " ")
    .replace(/[^a-z0-9\s-]/gi, " ");
  const rewritten = cliches.reduce(
    (value, pattern) => value.replace(pattern, "authentic working scene"),
    source,
  );
  return rewritten
    .replace(/\s+/g, " ")
    .trim()
    .split(" ")
    .slice(0, 12)
    .join(" ");
}

export function stockSearchRequest(input: {
  query: string;
  orientation: StockSearchRequest["orientation"];
  pageSize?: number;
}): StockSearchRequest {
  return {
    query: input.query,
    orientation: input.orientation,
    minimumWidth: input.orientation === "portrait" ? 800 : 1080,
    minimumHeight: input.orientation === "portrait" ? 1200 : 720,
    pageSize: Math.min(40, Math.max(4, input.pageSize ?? 12)),
    safeSearch: true,
  };
}

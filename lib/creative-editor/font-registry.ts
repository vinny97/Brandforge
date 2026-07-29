import { z } from "zod";

const fontTokenSchema = z
  .object({
    id: z.string().regex(/^[a-z][a-z0-9.-]{1,63}$/),
    displayName: z.string().min(1).max(80),
    serverFontIdentifier: z.string().min(1).max(160),
    serverPathReference: z.string().max(240).nullable(),
    browserFontFamily: z.string().min(1).max(160),
    supportedWeights: z.array(z.number().int().min(100).max(900)).min(1),
    fallback: z.string().min(1).max(160),
    status: z.enum(["ACTIVE", "DISABLED"]),
    editorEligible: z.boolean(),
  })
  .strict();

export type FontToken = z.infer<typeof fontTokenSchema>;

const FONT_TOKENS = [
  {
    id: "system-arial",
    displayName: "Arial",
    serverFontIdentifier: "Arial",
    serverPathReference: null,
    browserFontFamily: "Arial, Helvetica, sans-serif",
    supportedWeights: [400, 700],
    fallback: "sans-serif",
    status: "ACTIVE",
    editorEligible: true,
  },
] satisfies FontToken[];

export const fontTokenRegistry = new Map(
  FONT_TOKENS.map((token) => [token.id, fontTokenSchema.parse(token)]),
);

export function requireFontToken(
  tokenId: string,
  options: { editor?: boolean; weight?: number } = {},
) {
  const token = fontTokenRegistry.get(tokenId);
  if (
    !token ||
    token.status !== "ACTIVE" ||
    (options.editor && !token.editorEligible)
  )
    throw new Error(`Font token ${tokenId} is not available.`);
  if (
    options.weight !== undefined &&
    !token.supportedWeights.includes(options.weight)
  )
    throw new Error(
      `Font token ${tokenId} does not support weight ${options.weight}.`,
    );
  return token;
}

export function editorFontTokens() {
  return [...fontTokenRegistry.values()]
    .filter((token) => token.status === "ACTIVE" && token.editorEligible)
    .map((token) => ({
      id: token.id,
      displayName: token.displayName,
      serverFontIdentifier: token.serverFontIdentifier,
      browserFontFamily: token.browserFontFamily,
      supportedWeights: token.supportedWeights,
      fallback: token.fallback,
      status: token.status,
      editorEligible: token.editorEligible,
    }));
}

export function fontTokenIdForServerIdentifier(identifier?: string) {
  const normalized = (identifier ?? "Arial").trim().toLowerCase();
  const token = [...fontTokenRegistry.values()].find(
    (candidate) =>
      candidate.status === "ACTIVE" &&
      candidate.serverFontIdentifier.toLowerCase() === normalized,
  );
  if (!token)
    throw new Error(
      `Server font ${identifier ?? "Arial"} has no approved font token.`,
    );
  return token.id;
}

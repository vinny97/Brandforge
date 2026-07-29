import "server-only";

import sharp from "sharp";

export type MeasuredTextFit = {
  lines: string[];
  overflow: boolean;
  fontSize: number;
  lineHeightPixels: number;
  width: number;
  height: number;
};

function escapeXml(value: string) {
  return value.replace(
    /[<>&'"]/g,
    (character) =>
      ({
        "<": "&lt;",
        ">": "&gt;",
        "&": "&amp;",
        "'": "&apos;",
        '"': "&quot;",
      })[character]!,
  );
}

async function measureLine(input: {
  value: string;
  font: string;
  fontSize: number;
  weight: number;
  letterSpacing: number;
}) {
  if (!input.value) return { width: 0, height: 0 };
  const tracking =
    input.letterSpacing === 0
      ? ""
      : ` letter-spacing="${input.letterSpacing}"`;
  const svg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg"><text x="0" y="${input.fontSize}" font-family="${escapeXml(input.font)}" font-size="${input.fontSize}" font-weight="${input.weight}"${tracking}>${escapeXml(input.value)}</text></svg>`,
  );
  const metadata = await sharp(svg).metadata();
  return { width: metadata.width ?? 0, height: metadata.height ?? 0 };
}

async function splitOversizedWord(input: {
  word: string;
  maximumWidth: number;
  font: string;
  fontSize: number;
  weight: number;
  letterSpacing: number;
}) {
  const tokens: string[] = [];
  let token = "";
  for (const character of input.word) {
    const candidate = `${token}${character}`;
    const measured = await measureLine({ ...input, value: candidate });
    if (token && measured.width > input.maximumWidth) {
      tokens.push(token);
      token = character;
    } else {
      token = candidate;
    }
  }
  if (token) tokens.push(token);
  return tokens;
}

async function measureAtFontSize(input: {
  value: string;
  font: string;
  fontSize: number;
  weight: number;
  letterSpacing: number;
  maximumWidth: number;
  maximumLines: number;
  lineHeight: number;
}): Promise<MeasuredTextFit> {
  const words = input.value.trim().split(/\s+/).filter(Boolean);
  if (!words.length)
    return {
      lines: [],
      overflow: false,
      fontSize: input.fontSize,
      lineHeightPixels: input.fontSize * input.lineHeight,
      width: 0,
      height: 0,
    };
  const tokens: string[] = [];
  for (const word of words) {
    const measured = await measureLine({ ...input, value: word });
    tokens.push(
      ...(measured.width <= input.maximumWidth
        ? [word]
        : await splitOversizedWord({ ...input, word })),
    );
  }
  const lines: string[] = [];
  let line = "";
  for (const token of tokens) {
    const candidate = line ? `${line} ${token}` : token;
    if (
      (await measureLine({ ...input, value: candidate })).width <=
      input.maximumWidth
    ) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = token;
  }
  if (line) lines.push(line);
  const visibleLines = lines.slice(0, input.maximumLines);
  const measuredLines = await Promise.all(
    visibleLines.map((value) => measureLine({ ...input, value })),
  );
  const glyphHeight = Math.max(0, ...measuredLines.map((item) => item.height));
  const lineHeightPixels = input.fontSize * input.lineHeight;
  return {
    lines: visibleLines,
    overflow: lines.length > input.maximumLines,
    fontSize: input.fontSize,
    lineHeightPixels,
    width: Math.max(0, ...measuredLines.map((item) => item.width)),
    height:
      visibleLines.length === 0
        ? 0
        : glyphHeight + (visibleLines.length - 1) * lineHeightPixels,
  };
}

export async function fitMeasuredText(input: {
  value: string;
  font: string;
  weight: number;
  letterSpacing?: number;
  maximumWidth: number;
  maximumHeight: number;
  maximumLines: number;
  minimumFontSize: number;
  maximumFontSize: number;
  lineHeight: number;
  overflowStrategy: "FAIL" | "FIT_WITHIN_LIMITS";
}) {
  let smallest: MeasuredTextFit | undefined;
  for (
    let fontSize = input.maximumFontSize;
    fontSize >= input.minimumFontSize;
    fontSize -= 1
  ) {
    const measured = await measureAtFontSize({
      ...input,
      fontSize,
      letterSpacing: input.letterSpacing ?? 0,
    });
    smallest = measured;
    if (
      !measured.overflow &&
      measured.width <= input.maximumWidth &&
      measured.height <= input.maximumHeight
    )
      return measured;
    if (input.overflowStrategy === "FAIL") break;
  }
  const failed = smallest ?? {
    lines: [],
    fontSize: input.minimumFontSize,
    lineHeightPixels: input.minimumFontSize * input.lineHeight,
    width: 0,
    height: 0,
    overflow: true,
  };
  return { ...failed, overflow: true };
}

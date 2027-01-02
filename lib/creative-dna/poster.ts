import type { CreativeDNAState } from "./schemas";
export function contrastInk(hex: string) {
  const channels = hex
    .slice(1)
    .match(/../g)!
    .map((x) => parseInt(x, 16) / 255)
    .map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4));
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722 >
    0.179
    ? "#000000"
    : "#ffffff";
}
export function fitText(
  text: string,
  width: number,
  height: number,
  max: number,
  measure: (s: string, size: number) => number,
) {
  for (let size = max; size >= 24; size -= 2) {
    const lines: string[] = [];
    for (const word of text.trim().split(/\s+/)) {
      const i = lines.length - 1;
      if (i >= 0 && measure(lines[i] + " " + word, size) <= width)
        lines[i] += " " + word;
      else lines.push(word);
    }
    if (
      lines.length * size * 1.12 <= height &&
      lines.every((l) => measure(l, size) <= width)
    )
      return { lines, size };
  }
  return null;
}
export function renderOptions(
  photo: HTMLImageElement,
  brand: string,
  headline: string,
  cta: string,
  dna: CreativeDNAState,
  colour: string,
) {
  const base = /^#[\da-f]{6}$/i.test(colour) ? colour : "#243832";
  const family =
    (
      {
        elegant_serif: "Georgia, serif",
        monospace_tech: "monospace",
        handwritten_human: "cursive",
        bold_display: "Impact, sans-serif",
      } as Record<string, string>
    )[dna.typography ?? ""] ?? "Arial, sans-serif";
  return ["Editorial", "Spotlight", "Split"]
    .map((name, index) => {
      const canvas = document.createElement("canvas");
      canvas.width = 1080;
      canvas.height = 1350;
      const c = canvas.getContext("2d")!;
      const bg = index === 0 ? "#faf6ef" : index === 1 ? base : "#191b20";
      const ink = contrastInk(bg);
      c.fillStyle = bg;
      c.fillRect(0, 0, 1080, 1350);
      const [x, y, w, h] = [
        [62, 120, 956, 680],
        [0, 530, 1080, 820],
        [460, 0, 620, 1350],
      ][index];
      const scale = Math.min(w / photo.naturalWidth, h / photo.naturalHeight);
      const pw = photo.naturalWidth * scale,
        ph = photo.naturalHeight * scale;
      c.drawImage(photo, x + (w - pw) / 2, y + (h - ph) / 2, pw, ph);
      c.fillStyle = ink;
      const width = index === 2 ? 368 : 950;
      const draw = (
        str: string,
        top: number,
        space: number,
        max: number,
        font: string,
        weight: number,
      ) => {
        const fontFor = (size: number) => weight + " " + size + "px " + font;
        const fitted = fitText(str, width, space, max, (s, n) => {
          c.font = fontFor(n);
          return c.measureText(s).width;
        });
        if (!fitted) return 0;
        c.font = fontFor(fitted.size);
        c.textBaseline = "middle";
        c.textAlign = index === 1 ? "center" : "left";
        fitted.lines.forEach((line, i) =>
          c.fillText(
            line,
            index === 1 ? 540 : index === 2 ? 46 : 64,
            top + (i + 0.5) * fitted.size * 1.12,
          ),
        );
        return fitted.size;
      };
      const brandSize = draw(brand, [20, 34, 62][index], 80, 32, "Arial", 600);
      const headlineSize = draw(
        headline,
        [838, 133, 300][index],
        [324, 280, 680][index],
        index === 2 ? 78 : 112,
        family,
        700,
      );
      const ctaSize = draw(cta, [1190, 430, 1070][index], 86, 36, "Arial", 600);
      const fits = !!(brandSize && headlineSize && ctaSize);
      const preferred =
        ["generous_whitespace", "center_focused", "structured_grids"][index] ===
        dna.composition;
      const score = fits
        ? Math.round(
            30 +
              Math.min(25, headlineSize / 4) +
              Math.min(25, (pw * ph) / 30000) +
              10 / Math.max(scale, 1) +
              (preferred ? 10 : 0),
          )
        : 0;
      return {
        name,
        canvas,
        score,
        fits,
        reason: !fits
          ? "Shorten the text to fit."
          : headlineSize +
            "px headline · " +
            Math.round((pw * ph) / 14580) +
            "% photo area" +
            (preferred ? " · preferred layout" : "") +
            (scale > 1.4 ? " · low resolution" : ""),
      };
    })
    .sort((a, b) => b.score - a.score);
}

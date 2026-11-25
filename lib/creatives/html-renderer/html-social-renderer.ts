import { chromium } from "playwright";
import { existsSync } from "node:fs";

import { editorialPhotoHeadlineHtml } from "./templates/editorial-photo-headline";
import { photoFirstContextHtml } from "./templates/photo-first-context";
import { fullBleedOverlayHtml } from "./templates/full-bleed-overlay";
import {
  editorialBrandHtml,
  conversationMomentHtml,
  foodSpotlightHtml,
  minimalBrandedPhotoHtml,
  photoOnlyHtml,
  simpleEducationalHtml,
} from "./templates/organic-feed";
import {
  processNotesHtml,
  typographyEditorialHtml,
} from "./templates/text-led";
import type {
  HtmlSocialRasterizer,
  HtmlSocialRenderInput,
  HtmlSocialRenderOutput,
  HtmlSocialRenderQa,
} from "./types";

const localChrome =
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

export class PlaywrightHtmlSocialRasterizer implements HtmlSocialRasterizer {
  async rasterize(input: {
    html: string;
    width: number;
    height: number;
    outputPath: string;
  }): Promise<HtmlSocialRenderQa> {
    const browserErrors: string[] = [];
    const executablePath =
      process.env.HTML_RENDERER_CHROME_PATH ??
      (process.platform === "darwin" && existsSync(localChrome)
        ? localChrome
        : undefined);
    const browser = await chromium.launch({
      headless: true,
      ...(executablePath ? { executablePath } : {}),
    });
    try {
      const page = await browser.newPage({
        viewport: { width: input.width, height: input.height },
        deviceScaleFactor: 1,
      });
      page.on("pageerror", (error) => browserErrors.push(error.message));
      page.on("console", (message) => {
        if (message.type() === "error") browserErrors.push(message.text());
      });
      await page.setContent(input.html, { waitUntil: "load" });
      await page.evaluate(async () => {
        const images = [...document.images];
        await Promise.all(
          images.map((image) => image.decode().catch(() => undefined)),
        );
        await document.fonts.ready;
      });
      const qa = await page.evaluate(() => {
        const canvas = document.querySelector<HTMLElement>(".social-post");
        const headline = document.querySelector<HTMLElement>(
          "[data-testid=headline]",
        );
        const brand = document.querySelector<HTMLElement>(
          "[data-testid=brand]",
        );
        const logo = document.querySelector<HTMLImageElement>(".brand-logo");
        const hero =
          document.querySelector<HTMLImageElement>("[data-testid=hero]");
        const body = document.querySelector<HTMLElement>(".body");
        const imageFrame = document.querySelector<HTMLElement>(".hero-frame");
        const critical = [canvas, headline, brand, body, imageFrame].filter(
          Boolean,
        ) as HTMLElement[];
        const canvasRect = canvas?.getBoundingClientRect();
        const withinCanvas =
          Boolean(canvasRect) &&
          critical.every((element) => {
            const rect = element.getBoundingClientRect();
            return (
              rect.left >= canvasRect!.left &&
              rect.top >= canvasRect!.top &&
              rect.right <= canvasRect!.right &&
              rect.bottom <= canvasRect!.bottom
            );
          });
        return {
          heroLoaded: hero
            ? hero.complete && hero.naturalWidth > 0
            : Boolean(document.querySelector("[data-testid=hero-fallback]")),
          logoOrBrandRendered: Boolean(
            (logo && logo.complete && logo.naturalWidth > 0) ||
            brand?.textContent?.trim(),
          ),
          headlineRendered: Boolean(
            headline &&
            headline.textContent?.trim() &&
            headline.getBoundingClientRect().height > 0,
          ),
          criticalElementsWithinCanvas: withinCanvas,
          textElementsWithinCanvas: withinCanvas,
          readableTypography: [headline, body]
            .filter(Boolean)
            .every((element) => {
              const fontSize = Number.parseFloat(
                getComputedStyle(element!).fontSize,
              );
              return fontSize >= 18;
            }),
          contentOverflow: Boolean(
            canvas &&
            (canvas.scrollHeight > canvas.clientHeight ||
              canvas.scrollWidth > canvas.clientWidth),
          ),
        };
      });
      await page.screenshot({
        path: input.outputPath,
        type: "png",
        clip: { x: 0, y: 0, width: input.width, height: input.height },
      });
      return { ...qa, browserErrors };
    } finally {
      await browser.close();
    }
  }
}

function htmlFor(input: HtmlSocialRenderInput) {
  if (
    input.templateId === "full-bleed-bottom-left-01" ||
    input.templateId === "full-bleed-top-left-01" ||
    input.templateId === "full-bleed-centered-01" ||
    input.templateId === "floating-glass-panel-01"
  )
    return fullBleedOverlayHtml(input);
  if (input.templateId === "editorial-photo-headline-01")
    return editorialPhotoHeadlineHtml(input);
  if (input.templateId === "photo-first-context-01")
    return photoFirstContextHtml(input);
  if (input.templateId === "photo-only-01") return photoOnlyHtml(input);
  if (input.templateId === "minimal-branded-photo-01")
    return minimalBrandedPhotoHtml(input);
  if (input.templateId === "editorial-brand-02")
    return editorialBrandHtml(input);
  if (input.templateId === "simple-educational-01")
    return simpleEducationalHtml(input);
  if (input.templateId === "food-spotlight-01") return foodSpotlightHtml(input);
  if (input.templateId === "conversation-moment-01")
    return conversationMomentHtml(input);
  if (input.templateId === "typography-editorial-01")
    return typographyEditorialHtml(input);
  if (input.templateId === "process-notes-01") return processNotesHtml(input);
  throw new Error(`Unsupported HTML social template: ${input.templateId}`);
}

export async function renderSocialCreative(
  input: HtmlSocialRenderInput,
  outputPath: string,
  rasterizer: HtmlSocialRasterizer = new PlaywrightHtmlSocialRasterizer(),
): Promise<HtmlSocialRenderOutput> {
  const startedAt = Date.now();
  try {
    if (input.width !== 1080 || input.height !== 1350)
      throw new Error(
        "The MVP renderer supports only 1080×1350 Instagram portrait output.",
      );
    const qa = await rasterizer.rasterize({
      html: htmlFor(input),
      width: input.width,
      height: input.height,
      outputPath,
    });
    const valid =
      qa.heroLoaded &&
      (input.brand.showMark === false || qa.logoOrBrandRendered) &&
      (!input.content.headline || qa.headlineRendered) &&
      qa.criticalElementsWithinCanvas &&
      qa.textElementsWithinCanvas &&
      qa.readableTypography &&
      !qa.contentOverflow &&
      qa.browserErrors.length === 0;
    return {
      success: valid,
      ...(valid ? { outputPath } : {}),
      width: input.width,
      height: input.height,
      templateId: input.templateId,
      renderTimeMs: Date.now() - startedAt,
      qa,
      ...(valid ? {} : { error: "HTML render QA failed." }),
    };
  } catch (error) {
    return {
      success: false,
      width: input.width,
      height: input.height,
      templateId: input.templateId,
      renderTimeMs: Date.now() - startedAt,
      error:
        error instanceof Error ? error.message : "Unknown HTML render failure.",
    };
  }
}

export { editorialPhotoHeadlineHtml } from "./templates/editorial-photo-headline";
export { photoFirstContextHtml } from "./templates/photo-first-context";
export { fullBleedOverlayHtml } from "./templates/full-bleed-overlay";
export { analyzeCreativeImage } from "./image-analysis";
export { selectOverlayComposition } from "./composition-selector";
export { resolveSafeTextPlacement } from "./safe-placement";
export { planOrganicFeedPresentations } from "./feed-presentation-planner";
export { creativeImageAnalysisSchema } from "./analysis-schema";
export { resolveBrandTypography } from "./brand-typography";
export {
  processNotesHtml,
  typographyEditorialHtml,
} from "./templates/text-led";
export {
  editorialBrandHtml,
  conversationMomentHtml,
  foodSpotlightHtml,
  minimalBrandedPhotoHtml,
  photoOnlyHtml,
  simpleEducationalHtml,
} from "./templates/organic-feed";
export type * from "./types";

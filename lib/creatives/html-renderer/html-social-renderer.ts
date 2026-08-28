import { chromium } from "playwright";

import { editorialPhotoHeadlineHtml } from "./templates/editorial-photo-headline";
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
    const browser = await chromium.launch({
      headless: true,
      executablePath: process.env.HTML_RENDERER_CHROME_PATH ?? localChrome,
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
        const critical = [canvas, headline, brand].filter(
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
  if (input.templateId === "editorial-photo-headline-01")
    return editorialPhotoHeadlineHtml(input);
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
      qa.logoOrBrandRendered &&
      qa.headlineRendered &&
      qa.criticalElementsWithinCanvas &&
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
export type * from "./types";

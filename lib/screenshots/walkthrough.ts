import { annotateScreenshot } from "./annotate-screenshot";
import { frameScreenshot } from "./frame-screenshot";
import type { ScreenshotAnnotation } from "./types";

export type ScreenshotWalkthroughStep = {
  message: string;
  annotations: ScreenshotAnnotation[];
  frame?: "browser" | "phone";
};

export async function createScreenshotWalkthrough(input: {
  bytes: Buffer;
  steps: ScreenshotWalkthroughStep[];
  accentColour?: string;
}) {
  if (input.steps.length < 1 || input.steps.length > 8)
    throw new Error("Screenshot walkthroughs support between 1 and 8 steps.");
  return Promise.all(
    input.steps.map(async (step, index) => {
      const annotated = await annotateScreenshot({
        bytes: input.bytes,
        annotations: step.annotations,
        colour: input.accentColour,
      });
      const rendered = await frameScreenshot({
        bytes: annotated,
        frame: step.frame ?? "browser",
      });
      return {
        index,
        message: step.message,
        bytes: rendered,
        width: 1080,
        height: 1920,
        mimeType: "image/png" as const,
      };
    }),
  );
}

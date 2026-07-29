export type QuickCreateStructuredRevision =
  | { kind: "REWRITE_COPY"; instructions?: string }
  | { kind: "CHANGE_IMAGE"; assetId: string }
  | { kind: "ANOTHER_DESIGN" }
  | { kind: "CHANGE_CTA"; callToAction: string };

const ordinalIndexes: Record<string, number> = {
  first: 0,
  second: 1,
  third: 2,
  fourth: 3,
  fifth: 4,
};

export function parseQuickCreateRevisionCommand(
  rawCommand: string,
  candidateAssetIds: string[],
): QuickCreateStructuredRevision {
  const command = rawCommand.trim();
  if (command.length < 3)
    throw new Error("Describe the change you want BrandForge to make.");
  if (/\bcarousel\b/i.test(command))
    throw new Error(
      "Quick Create cannot turn this image into a carousel yet. Open the full post to change formats.",
    );

  const cta = command.match(
    /^(?:please\s+)?(?:change|set|update)\s+(?:the\s+)?cta\s+(?:to|as)\s+(.+)$/i,
  )?.[1];
  if (cta) {
    const callToAction = cta.trim().replace(/[.!]+$/, "");
    if (callToAction.length < 2 || callToAction.length > 40)
      throw new Error(
        "The call to action must be between 2 and 40 characters.",
      );
    return { kind: "CHANGE_CTA", callToAction };
  }

  const imageChoice = command.match(
    /\b(?:use|choose|select|change to)\s+(?:the\s+)?(first|second|third|fourth|fifth|\d+)(?:st|nd|rd|th)?\s+(?:image|photo|asset)\b/i,
  )?.[1];
  if (imageChoice) {
    const index =
      ordinalIndexes[imageChoice.toLowerCase()] ??
      Number.parseInt(imageChoice, 10) - 1;
    const assetId = candidateAssetIds[index];
    if (!assetId)
      throw new Error("That image is not available in this Quick Create.");
    return { kind: "CHANGE_IMAGE", assetId };
  }

  if (
    /\b(?:another|different|new)\s+(?:design|layout|template)\b/i.test(command)
  )
    return { kind: "ANOTHER_DESIGN" };

  if (
    /\b(?:headline|caption|copy|wording|tone|shorter|longer|premium|friendly|formal|casual|rewrite)\b/i.test(
      command,
    )
  )
    return { kind: "REWRITE_COPY", instructions: command };

  if (/\b(?:image|photo|asset)\b/i.test(command))
    throw new Error("Choose an image from the media options below.");

  throw new Error(
    "Try asking to rewrite the copy, use a numbered image, change the CTA, or try another design.",
  );
}

const genericFamilies = new Set([
  "inherit",
  "initial",
  "sans-serif",
  "serif",
  "system-ui",
  "monospace",
  "cursive",
  "fantasy",
]);

function cleanFamily(value: string) {
  return value
    .replace(/!important/gi, "")
    .replace(/["']/g, "")
    .trim();
}

function firstUsableFamily(
  value: string,
  variables: Map<string, string>,
): string | undefined {
  const resolved = value.replace(
    /var\(\s*(--[a-z0-9-_]+)(?:\s*,\s*([^\)]+))?\s*\)/gi,
    (_, name: string, fallback: string | undefined) =>
      variables.get(name.toLowerCase()) ?? fallback ?? "",
  );
  return resolved
    .split(",")
    .map(cleanFamily)
    .find((family) => family && !genericFamilies.has(family.toLowerCase()));
}

function fontDeclaration(declarations: string, variables: Map<string, string>) {
  const family = declarations.match(/font-family\s*:\s*([^;}]+)/i)?.[1];
  if (family) return firstUsableFamily(family, variables);
  const shorthand = declarations.match(/(?:^|;)\s*font\s*:\s*([^;}]+)/i)?.[1];
  if (!shorthand) return undefined;
  const afterSize = shorthand.match(
    /(?:\d+(?:\.\d+)?(?:px|rem|em|pt|%)(?:\s*\/\s*[^\s]+)?\s+)(.+)$/i,
  )?.[1];
  return afterSize ? firstUsableFamily(afterSize, variables) : undefined;
}

function unique(values: Array<string | undefined>) {
  return [
    ...new Set(values.filter((value): value is string => Boolean(value))),
  ];
}

export function detectWebsiteTypography(input: {
  styleBlocks: string[];
  headingInlineStyles?: string[];
  bodyInlineStyles?: string[];
  linkedFontFamilies?: string[];
}) {
  const variables = new Map<string, string>();
  const css = input.styleBlocks.join("\n");
  for (const match of css.matchAll(/(--[a-z0-9-_]+)\s*:\s*([^;}]+)/gi))
    variables.set(match[1].toLowerCase(), match[2].trim());

  const headings: string[] = [];
  const body: string[] = [];
  const all: string[] = [];
  for (const rule of css.matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
    const selector = rule[1].trim();
    const family = fontDeclaration(rule[2], variables);
    if (!family) continue;
    all.push(family);
    if (
      /(?:^|[,\s>+~])(h[1-6])(?:$|[,\s.:#>+~])|heading|headline|hero-title|display-title/i.test(
        selector,
      )
    )
      headings.push(family);
    if (
      /(?:^|[,\s>+~])(body|html|p)(?:$|[,\s.:#>+~])|paragraph|body-copy|content-copy/i.test(
        selector,
      )
    )
      body.push(family);
  }

  for (const declarations of input.headingInlineStyles ?? []) {
    const family = fontDeclaration(declarations, variables);
    if (family) headings.push(family);
  }
  for (const declarations of input.bodyInlineStyles ?? []) {
    const family = fontDeclaration(declarations, variables);
    if (family) body.push(family);
  }

  const fonts = unique([
    ...headings,
    ...body,
    ...all,
    ...(input.linkedFontFamilies ?? []),
  ]);
  const headingFont = headings[0] ?? fonts[0];
  return {
    headingFont,
    bodyFont: body[0] ?? fonts.find((font) => font !== headingFont) ?? fonts[0],
    fonts,
  };
}

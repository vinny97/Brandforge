import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("app shell interactions", () => {
  it("keeps sidebar navigation scrollable while account controls remain visible", () => {
    const source = readFileSync(
      new URL("../../components/brandforge/app-shell.tsx", import.meta.url),
      "utf8",
    );

    expect(source).toContain("min-h-0 flex-1 overflow-y-auto");
    expect(source).toContain("<NotificationsMenu");
    expect(source).toContain("<AccountMenu");
    expect(source).toContain("relative z-50 hidden h-[72px]");
    expect(source).toContain("relative z-0 w-full");
  });

  it("keeps header dropdowns above dashboard content", () => {
    const source = readFileSync(
      new URL("../../components/brandforge/header-menus.tsx", import.meta.url),
      "utf8",
    );

    expect(source.match(/group relative z-\[60\]/g)).toHaveLength(2);
    expect(source.match(/absolute right-0 z-\[70\]/g)).toHaveLength(2);
  });
});

describe("OpenAI creative image request", () => {
  it("uses GPT Image output parameters and does not send the legacy response format", () => {
    const source = readFileSync(
      new URL("../../lib/ai/providers.ts", import.meta.url),
      "utf8",
    );

    expect(source).toContain('output_format: "png"');
    expect(source).not.toContain('response_format: "b64_json"');
    expect(source).toContain('"1024x1536"');
  });
});

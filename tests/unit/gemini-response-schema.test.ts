import { describe, expect, it } from "vitest";
import { z } from "zod";
import { toGeminiResponseSchema } from "@/lib/ai/gemini-client";

describe("toGeminiResponseSchema", () => {
  it("converts Zod string literal const fields to string enum", () => {
    const schema = z.toJSONSchema(
      z.object({
        mode: z.literal("INITIAL"),
        name: z.string(),
      }),
    );
    const gemini = toGeminiResponseSchema(schema);
    expect(gemini.type).toBe("OBJECT");
    const properties = gemini.properties as Record<string, Record<string, unknown>>;
    expect(properties.mode).toEqual({ type: "STRING", enum: ["INITIAL"] });
    expect(JSON.stringify(gemini)).not.toContain('"const"');
    expect(properties.name.type).toBe("STRING");
  });

  it("converts numeric const to INTEGER min/max (Gemini enum is string-only)", () => {
    const schema = z.toJSONSchema(
      z.object({
        version: z.literal(1),
      }),
    );
    const gemini = toGeminiResponseSchema(schema);
    const properties = gemini.properties as Record<string, Record<string, unknown>>;
    expect(properties.version).toEqual({
      type: "INTEGER",
      minimum: 1,
      maximum: 1,
    });
    expect(JSON.stringify(gemini)).not.toMatch(/"enum":\s*\[\s*1\s*\]/);
  });

  it("does not pass format/pattern fields through", () => {
    const gemini = toGeminiResponseSchema({
      type: "object",
      properties: {
        website: { type: "string", format: "uri", pattern: "^https" },
      },
    });
    const website = (gemini.properties as Record<string, Record<string, unknown>>)
      .website;
    expect(website).toEqual({ type: "STRING" });
  });

  it("strips minLength/maxLength and number bounds that explode Gemini state budget", () => {
    const gemini = toGeminiResponseSchema({
      type: "object",
      properties: {
        visualConcept: {
          type: "string",
          minLength: 1,
          maxLength: 1200,
        },
        confidence: {
          type: "number",
          minimum: 0,
          maximum: 1,
        },
      },
    });
    const properties = gemini.properties as Record<
      string,
      Record<string, unknown>
    >;
    expect(properties.visualConcept).toEqual({ type: "STRING" });
    expect(properties.confidence).toEqual({ type: "NUMBER" });
    expect(JSON.stringify(gemini)).not.toContain("minLength");
    expect(JSON.stringify(gemini)).not.toContain("maxLength");
  });

  it("strips additionalProperties and draft-2020 keywords", () => {
    const gemini = toGeminiResponseSchema({
      $schema: "https://json-schema.org/draft/2020-12/schema",
      type: "object",
      additionalProperties: false,
      exclusiveMinimum: 1,
      properties: {
        count: { type: "integer", const: 3 },
      },
      required: ["count"],
    });
    expect(gemini).toEqual({
      type: "OBJECT",
      properties: {
        count: { type: "INTEGER", minimum: 3, maximum: 3 },
      },
      required: ["count"],
    });
  });
});

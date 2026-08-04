import { describe, expect, it } from "vitest";
import { z } from "zod";
import { toGeminiResponseSchema } from "@/lib/ai/gemini-client";
import { creativeStrategySchema } from "@/lib/creatives/strategy/schema";

const FORBIDDEN = [
  "const",
  "$ref",
  "$defs",
  "definitions",
  "additionalProperties",
  "anyOf",
  "oneOf",
  "allOf",
  "not",
  "if",
  "then",
  "else",
  "prefixItems",
  "patternProperties",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "propertyNames",
  "unevaluatedProperties",
];

function collectIssues(node: unknown, path = "root"): string[] {
  const issues: string[] = [];
  if (!node || typeof node !== "object") return issues;
  if (Array.isArray(node)) {
    node.forEach((item, index) =>
      issues.push(...collectIssues(item, `${path}[${index}]`)),
    );
    return issues;
  }
  const record = node as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    if (FORBIDDEN.includes(key)) issues.push(`${path} has forbidden key "${key}"`);
  }
  if (Array.isArray(record.enum)) {
    for (const value of record.enum) {
      if (typeof value !== "string")
        issues.push(
          `${path}.enum non-string value ${JSON.stringify(value)} (type=${String(record.type)})`,
        );
    }
    if (record.type && record.type !== "STRING")
      issues.push(`${path} has enum with non-STRING type=${String(record.type)}`);
  }
  if (record.type === "NULL") issues.push(`${path} has type NULL`);
  // Gemini rejects unknown type names
  if (
    typeof record.type === "string" &&
    !["STRING", "NUMBER", "INTEGER", "BOOLEAN", "ARRAY", "OBJECT"].includes(
      record.type,
    )
  )
    issues.push(`${path} has unsupported type ${record.type}`);
  for (const [key, value] of Object.entries(record)) {
    if (key === "enum") continue;
    issues.push(...collectIssues(value, `${path}.${key}`));
  }
  return issues;
}

describe("Gemini schema audit for production structured outputs", () => {
  it("creative_strategy schema is Gemini-safe after sanitisation", () => {
    const raw = z.toJSONSchema(creativeStrategySchema);
    const gemini = toGeminiResponseSchema(raw);
    const issues = collectIssues(gemini);
    expect(issues, issues.join("\n")).toEqual([]);
    const properties = gemini.properties as Record<string, Record<string, unknown>>;
    // z.literal(1) must not become numeric enum
    expect(properties.version).toMatchObject({
      type: "INTEGER",
      minimum: 1,
      maximum: 1,
    });
    expect(properties.version.enum).toBeUndefined();
  });

  it("handles nullable numbers without forbidden keywords", () => {
    const schema = z.object({
      preferredSlideCount: z.number().int().min(1).max(10).nullable(),
      optionalNote: z.string().optional(),
    });
    const gemini = toGeminiResponseSchema(z.toJSONSchema(schema));
    expect(collectIssues(gemini)).toEqual([]);
  });

  it("handles string enums, booleans, and nested arrays", () => {
    const schema = z.object({
      role: z.enum(["none", "background", "illustration"]),
      allowed: z.boolean(),
      items: z.array(
        z.object({
          type: z.enum(["a", "b"]),
          description: z.string(),
        }),
      ),
    });
    const gemini = toGeminiResponseSchema(z.toJSONSchema(schema));
    expect(collectIssues(gemini)).toEqual([]);
    const properties = gemini.properties as Record<string, Record<string, unknown>>;
    expect(properties.role).toMatchObject({
      type: "STRING",
      enum: ["none", "background", "illustration"],
    });
  });
});

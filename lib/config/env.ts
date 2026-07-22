import { z } from "zod";

const serverEnvironmentSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  APP_URL: z.string().url().optional(),
  OPENAI_API_KEY: z.string().min(20).optional(),
  OPENAI_TEXT_MODEL: z.string().default("gpt-4.1-mini"),
  OPENAI_IMAGE_MODEL: z.string().default("gpt-image-1"),
  COMPOSIO_API_KEY: z.string().min(20).optional(),
  COMPOSIO_INSTAGRAM_AUTH_CONFIG_ID: z
    .string()
    .regex(/^ac_[A-Za-z0-9]+$/)
    .optional(),
  CRON_SECRET: z.string().min(20).optional(),
  SUPABASE_ASSET_BUCKET: z.string().default("brandforge-assets"),
  AI_MOCK_MODE: z.enum(["true", "false"]).default("false"),
  DAILY_FULL_GENERATION_LIMIT: z.coerce.number().int().positive().default(5),
  DAILY_COPY_REGENERATION_LIMIT: z.coerce.number().int().positive().default(10),
  DAILY_VISUAL_REGENERATION_LIMIT: z.coerce
    .number()
    .int()
    .positive()
    .default(10),
  MAX_UPLOAD_BYTES: z.coerce.number().int().positive().default(20_971_520),
});

export type ServerEnvironment = z.infer<typeof serverEnvironmentSchema>;

let cachedEnvironment: ServerEnvironment | undefined;

export function getServerEnvironment(): ServerEnvironment {
  if (cachedEnvironment) return cachedEnvironment;

  const parsed = serverEnvironmentSchema.safeParse(process.env);
  if (!parsed.success) {
    const missing = parsed.error.issues
      .map((issue) => issue.path.join("."))
      .join(", ");
    throw new Error(
      `BrandForge environment configuration is invalid: ${missing}`,
    );
  }

  if (parsed.data.AI_MOCK_MODE === "false" && !parsed.data.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY is required when AI_MOCK_MODE is false.");
  }

  cachedEnvironment = parsed.data;
  return parsed.data;
}

export function getPublicEnvironment() {
  const parsed = z
    .object({
      NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
      NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
    })
    .safeParse({
      NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    });

  if (!parsed.success)
    throw new Error("Supabase public environment variables are missing.");
  return parsed.data;
}

import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";

import {
  normalizeRendrKitTemplate,
  type UnifiedTemplate,
} from "./unified-registry";
import type {
  RendrKitQualification,
} from "./rendrkit-qualification";

const RENDRKIT_ENDPOINT = "https://api.rendrkit.dev/api/v1/templates";
export type RendrKitTemplateCache = {
  get(): Promise<UnifiedTemplate[]>;
  put(templates: UnifiedTemplate[]): Promise<void>;
};

/** Durable cache: sync jobs write here; normal resolver reads only APPROVED rows. */
export class SupabaseRendrKitTemplateCache implements RendrKitTemplateCache {
  async get() {
    const { data, error } = await createSupabaseAdminClient()
      .from("template_provider_cache")
      .select("normalized_template")
      .eq("provider", "RENDRKIT");
    if (error) throw error;
    return (data ?? []).map(
      (row) => row.normalized_template as UnifiedTemplate,
    );
  }
  async put(templates: UnifiedTemplate[]) {
    const client = createSupabaseAdminClient();
    const { error } = await client.from("template_provider_cache").upsert(
      templates.map((template) => ({
        provider: "RENDRKIT",
        provider_template_id: template.providerTemplateId ?? template.id,
        normalized_template: template,
        status: template.status,
        synced_at: new Date().toISOString(),
      })),
      { onConflict: "provider,provider_template_id" },
    );
    if (error) throw error;
  }
  async putQualification(input: {
    providerTemplateId: string;
    qualification: RendrKitQualification;
  }) {
    const { error } = await createSupabaseAdminClient()
      .from("template_provider_cache")
      .update({
        qualification_status: input.qualification.status,
        qualification_report: input.qualification,
      })
      .eq("provider", "RENDRKIT")
      .eq("provider_template_id", input.providerTemplateId);
    if (error) throw error;
  }
}

/** API sync is explicit; normal generation reads the cache and never refetches. */
export async function syncRendrKitTemplateCache(input: {
  apiKey: string;
  cache: RendrKitTemplateCache;
  fetcher?: typeof fetch;
}) {
  const response = await (input.fetcher ?? fetch)(RENDRKIT_ENDPOINT, {
    headers: { Authorization: `Bearer ${input.apiKey}` },
  });
  if (!response.ok)
    throw new Error(`RendrKit template sync failed (${response.status}).`);
  const payload = (await response.json()) as unknown;
  const rows = Array.isArray(payload)
    ? payload
    : payload &&
        typeof payload === "object" &&
        Array.isArray((payload as { templates?: unknown[] }).templates)
      ? (payload as { templates: unknown[] }).templates
      : [];
  const templates = rows
    .filter(
      (row): row is Record<string, unknown> =>
        Boolean(row) && typeof row === "object",
    )
    .map(normalizeRendrKitTemplate);
  await input.cache.put(templates);
  return templates;
}

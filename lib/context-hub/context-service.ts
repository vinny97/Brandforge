import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { readContextResult } from "./context-reader";
import type { ContextProvider, ContextResult } from "./types";

export class ContextService {
  constructor(
    private readonly database: SupabaseClient,
    private readonly providers: ContextProvider[] = [],
  ) {}

  async getContext(
    brandId: string,
    options?: { from?: Date; to?: Date; limit?: number },
  ): Promise<ContextResult> {
    return readContextResult(this.database, brandId, options);
  }

  async refresh(): Promise<Array<{ provider: string; ok: boolean }>> {
    return Promise.all(
      this.providers.map(async (provider) => {
        try {
          await provider.refresh();
          return { provider: provider.id, ok: true };
        } catch {
          return { provider: provider.id, ok: false };
        }
      }),
    );
  }
}

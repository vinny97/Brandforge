import "server-only";
import { createClient } from "@supabase/supabase-js";
import { getServerEnvironment } from "@/lib/config/env";

export function createSupabaseAdminClient() {
  const env = getServerEnvironment();
  return createClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: { autoRefreshToken: false, persistSession: false },
    },
  );
}

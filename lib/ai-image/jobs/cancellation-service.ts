import "server-only";

import { requireInternalTestAdmin } from "@/lib/internal-testing/access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { riverflowError } from "../errors";

export async function cancelRiverflowGeneration(input: {
  generationId: string;
  userId: string;
}) {
  await requireInternalTestAdmin(input.userId);
  const { data, error } = await createSupabaseAdminClient().rpc(
    "cancel_ai_image_generation",
    {
      p_generation_id: input.generationId,
      p_user_id: input.userId,
    },
  );
  if (error)
    throw riverflowError(
      "DATABASE_PERSISTENCE_FAILED",
      "The Riverflow generation could not be cancelled safely.",
      { retryable: true },
    );
  return Boolean(data);
}

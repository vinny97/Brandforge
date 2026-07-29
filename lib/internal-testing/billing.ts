import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { creditCost, type CreditAction } from "@/lib/billing/credit-costs";
import { getInternalTestWorkspaceForWorkspace } from "./access";

export const INTERNAL_TEST_CREDIT_ALLOWANCE = 100;

export async function isInternalTestWorkspace(workspaceId: string) {
  const testWorkspace = await getInternalTestWorkspaceForWorkspace(workspaceId);
  return Boolean(testWorkspace);
}

export async function reserveSimulatedCredits(input: {
  workspaceId: string;
  action: CreditAction;
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
}) {
  const testWorkspace = await getInternalTestWorkspaceForWorkspace(
    input.workspaceId,
  );
  if (!testWorkspace) return null;
  if (testWorkspace.status !== "ACTIVE")
    throw new Error("INTERNAL_TEST_WORKSPACE_ARCHIVED");
  const amount = creditCost(input.action);
  const database = createSupabaseAdminClient();
  const { data: existing, error: existingError } = await database
    .from("internal_test_credit_events")
    .select("id")
    .eq("idempotency_key", input.idempotencyKey)
    .maybeSingle();
  if (existingError) throw existingError;
  if (existing) return existing;
  const { data: chargedEvents, error: chargedEventsError } = await database
    .from("internal_test_credit_events")
    .select("amount,status")
    .eq("internal_test_workspace_id", testWorkspace.id)
    .in("status", ["RESERVED", "FINALIZED"]);
  if (chargedEventsError) throw chargedEventsError;
  const committed = (chargedEvents ?? []).reduce(
    (total, event) => total + Number(event.amount),
    0,
  );
  if (committed + amount > INTERNAL_TEST_CREDIT_ALLOWANCE)
    throw new Error("INTERNAL_TEST_CREDITS_EXHAUSTED");
  const { data, error } = await database
    .from("internal_test_credit_events")
    .insert({
      internal_test_workspace_id: testWorkspace.id,
      idempotency_key: input.idempotencyKey,
      event_type: "RESERVED",
      amount,
      action: input.action,
      status: "RESERVED",
      reason_code: "INTERNAL_TEST_SIMULATED_RESERVATION",
      metadata: input.metadata ?? {},
    })
    .select("id")
    .single();
  if (error) throw error;
  return data;
}

export async function settleSimulatedCredits(
  idempotencyKey: string,
  outcome: "FINALIZED" | "REVERSED",
  reason?: string,
) {
  const database = createSupabaseAdminClient();
  const { data: event, error } = await database
    .from("internal_test_credit_events")
    .select("id,status")
    .eq("idempotency_key", idempotencyKey)
    .maybeSingle();
  if (error) throw error;
  if (!event || event.status !== "RESERVED") return Boolean(event);
  const { error: updateError } = await database
    .from("internal_test_credit_events")
    .update({
      event_type: outcome,
      status: outcome,
      reason_code: reason ?? null,
    })
    .eq("id", event.id)
    .eq("status", "RESERVED");
  if (updateError) throw updateError;
  return true;
}

export async function getSimulatedCreditsUsed(internalTestWorkspaceId: string) {
  const { data, error } = await createSupabaseAdminClient()
    .from("internal_test_credit_events")
    .select("amount")
    .eq("internal_test_workspace_id", internalTestWorkspaceId)
    .eq("status", "FINALIZED");
  if (error) throw error;
  return (data ?? []).reduce((total, event) => total + Number(event.amount), 0);
}

export async function getSimulatedCreditBalance(
  internalTestWorkspaceId: string,
) {
  return Math.max(
    0,
    INTERNAL_TEST_CREDIT_ALLOWANCE -
      (await getSimulatedCreditsUsed(internalTestWorkspaceId)),
  );
}

export async function getSimulatedCreditBalanceForWorkspace(
  workspaceId: string,
) {
  const testWorkspace = await getInternalTestWorkspaceForWorkspace(workspaceId);
  if (!testWorkspace) return null;
  return getSimulatedCreditBalance(testWorkspace.id);
}

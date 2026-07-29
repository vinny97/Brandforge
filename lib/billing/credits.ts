import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { creditCost, type CreditAction } from "@/lib/billing/credit-costs";
import { PLAN_CONFIG, type PlanKey } from "@/lib/billing/plans";
import {
  isInternalTestWorkspace,
  getSimulatedCreditBalanceForWorkspace,
  reserveSimulatedCredits,
  settleSimulatedCredits,
} from "@/lib/internal-testing/billing";

export class InsufficientCreditsError extends Error {
  constructor() {
    super("This workspace does not have enough credits for that generation.");
    this.name = "InsufficientCreditsError";
  }
}

export async function ensureWorkspaceBilling(workspaceId: string) {
  if (await isInternalTestWorkspace(workspaceId)) return;
  const { error } = await createSupabaseAdminClient().rpc(
    "initialize_workspace_billing",
    { p_workspace_id: workspaceId },
  );
  if (error) throw error;
}

export async function getWorkspaceCreditBalance(workspaceId: string) {
  if (await isInternalTestWorkspace(workspaceId)) {
    const now = new Date();
    const remaining =
      (await getSimulatedCreditBalanceForWorkspace(workspaceId)) ?? 0;
    return {
      workspace_id: workspaceId,
      monthly_credits_remaining: remaining,
      purchased_credits_remaining: 0,
      monthly_credits_allowance: 100,
      billing_period_start: now.toISOString(),
      billing_period_end: now.toISOString(),
      internal_test: true,
    };
  }
  await ensureWorkspaceBilling(workspaceId);
  const admin = createSupabaseAdminClient();
  const { data, error } = await admin
    .from("workspace_credit_balances")
    .select("*")
    .eq("workspace_id", workspaceId)
    .single();
  if (error) throw error;
  if (new Date(data.billing_period_end).getTime() <= Date.now()) {
    const { data: subscription, error: subscriptionError } = await admin
      .from("billing_subscriptions")
      .select("plan")
      .eq("workspace_id", workspaceId)
      .maybeSingle();
    if (subscriptionError) throw subscriptionError;
    if (subscription?.plan === "FREE") {
      const periodStart = new Date(data.billing_period_end);
      const periodEnd = new Date(periodStart);
      periodEnd.setUTCMonth(periodEnd.getUTCMonth() + 1);
      await setPlanAllowance({
        workspaceId,
        plan: "FREE",
        periodStart: periodStart.toISOString(),
        periodEnd: periodEnd.toISOString(),
        idempotencyKey: `free-credit-period:${workspaceId}:${periodStart.toISOString()}`,
        reset: true,
      });
      return getWorkspaceCreditBalance(workspaceId);
    }
  }
  return data;
}

export async function reserveCredits(input: {
  workspaceId: string;
  userId: string;
  action: CreditAction;
  idempotencyKey: string;
  contentItemId?: string | null;
  metadata?: Record<string, unknown>;
}) {
  if (await isInternalTestWorkspace(input.workspaceId)) {
    return reserveSimulatedCredits(input);
  }
  await ensureWorkspaceBilling(input.workspaceId);
  const { data, error } = await createSupabaseAdminClient().rpc(
    "reserve_workspace_credits",
    {
      p_workspace_id: input.workspaceId,
      p_user_id: input.userId,
      p_action: input.action,
      p_amount: creditCost(input.action),
      p_content_item_id: input.contentItemId ?? null,
      p_idempotency_key: input.idempotencyKey,
      p_metadata: input.metadata ?? {},
    },
  );
  if (error) {
    if (error.message.includes("insufficient_credits"))
      throw new InsufficientCreditsError();
    throw error;
  }
  return data;
}

export async function finalizeCredits(idempotencyKey: string) {
  if (await settleSimulatedCredits(idempotencyKey, "FINALIZED")) return;
  const { error } = await createSupabaseAdminClient().rpc(
    "finalize_credit_reservation",
    { p_idempotency_key: idempotencyKey },
  );
  if (error) throw error;
}

export async function reverseCredits(
  idempotencyKey: string,
  reason = "Generation failed",
) {
  if (await settleSimulatedCredits(idempotencyKey, "REVERSED", reason)) return;
  const { error } = await createSupabaseAdminClient().rpc(
    "reverse_credit_reservation",
    { p_idempotency_key: idempotencyKey, p_reason: reason },
  );
  if (error) throw error;
}

export async function setPlanAllowance(input: {
  workspaceId: string;
  plan: PlanKey;
  periodStart: string;
  periodEnd: string;
  idempotencyKey: string;
  reset: boolean;
  allowance?: number;
}) {
  const { error } = await createSupabaseAdminClient().rpc(
    "set_workspace_plan_allowance",
    {
      p_workspace_id: input.workspaceId,
      p_plan: input.plan,
      p_allowance: input.allowance ?? PLAN_CONFIG[input.plan].monthlyCredits,
      p_period_start: input.periodStart,
      p_period_end: input.periodEnd,
      p_idempotency_key: input.idempotencyKey,
      p_reset: input.reset,
    },
  );
  if (error) throw error;
}

export async function grantPurchasedCredits(input: {
  workspaceId: string;
  credits: number;
  idempotencyKey: string;
  stripeCheckoutSessionId: string;
  metadata?: Record<string, unknown>;
}) {
  const { error } = await createSupabaseAdminClient().rpc(
    "grant_purchased_credits",
    {
      p_workspace_id: input.workspaceId,
      p_amount: input.credits,
      p_idempotency_key: input.idempotencyKey,
      p_checkout_session_id: input.stripeCheckoutSessionId,
      p_metadata: input.metadata ?? {},
    },
  );
  if (error) throw error;
}

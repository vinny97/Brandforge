import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { AppShell } from "@/components/brandforge/app-shell";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export default async function AuthenticatedLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  const workspace = membership?.workspaces as unknown as {
    name?: string;
  } | null;
  const { count: confirmedBrandCount } = membership
    ? await createSupabaseAdminClient()
        .from("brands")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", membership.workspace_id)
        .eq("onboarding_status", "COMPLETE")
    : { count: 0 };
  const { count: activeInstagramCount } = membership
    ? await createSupabaseAdminClient()
        .from("social_connections")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", membership.workspace_id)
        .eq("provider", "INSTAGRAM")
        .eq("status", "ACTIVE")
    : { count: 0 };
  const hasCompletedSetup = Boolean(
    confirmedBrandCount && activeInstagramCount,
  );
  return (
    <AppShell
      workspaceName={workspace?.name}
      userEmail={user.email}
      hasConfirmedBrand={hasCompletedSetup}
    >
      {children}
    </AppShell>
  );
}

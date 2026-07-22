import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { AppShell } from "@/components/brandforge/app-shell";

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
  return (
    <AppShell workspaceName={workspace?.name} userEmail={user.email}>
      {children}
    </AppShell>
  );
}

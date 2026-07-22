import { Camera, LockKeyhole } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ instagram?: string }>;
}) {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  const params = await searchParams;
  const { data: connections } = membership
    ? await createSupabaseAdminClient()
        .from("social_connections")
        .select("id, status, account_name, last_verified_at")
        .eq("workspace_id", membership.workspace_id)
        .eq("provider", "INSTAGRAM")
        .order("updated_at", { ascending: false })
    : { data: [] };
  const active = connections?.find(
    (connection) => connection.status === "ACTIVE",
  );

  return (
    <div className="max-w-3xl">
      <p className="eyebrow mb-3">Workspace</p>
      <h1 className="text-4xl font-semibold tracking-[-.05em]">Settings</h1>
      <Card className="mt-8 p-6">
        <p className="text-xs font-semibold uppercase tracking-wider text-[#77736b]">
          Signed in as
        </p>
        <p className="mt-2 font-semibold">{user.email}</p>
      </Card>

      <div className="mt-9">
        <h2 className="text-2xl font-semibold tracking-[-.04em]">
          Connections
        </h2>
        <p className="mt-2 text-sm text-[#6c6962]">
          Connect accounts securely now; publishing controls remain a separate
          approval step.
        </p>
      </div>
      {params.instagram === "failed" && (
        <p
          role="alert"
          className="mt-4 rounded-xl bg-[#fff1ed] px-4 py-3 text-sm text-[#9f3219]"
        >
          Instagram could not be verified. Confirm that it is a Business or
          Creator account managed through Meta.
        </p>
      )}
      {params.instagram === "active" && (
        <p
          role="status"
          className="mt-4 rounded-xl bg-[#e8f5e9] px-4 py-3 text-sm text-[#2e7d32]"
        >
          Instagram is connected and verified.
        </p>
      )}
      <Card className="mt-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex items-center gap-4">
            <span className="grid size-12 place-items-center rounded-2xl bg-[#f3e8ff] text-[#7e22ce]">
              <Camera />
            </span>
            <div>
              <h3 className="font-semibold">Instagram</h3>
              <p className="mt-1 text-sm text-[#77736b]">
                {active
                  ? `Connected as ${active.account_name || "a verified professional account"}`
                  : "Business and Creator accounts"}
              </p>
            </div>
          </div>
          {active ? (
            <span className="rounded-full bg-[#e8f5e9] px-4 py-2 text-sm font-semibold text-[#2e7d32]">
              Connected
            </span>
          ) : (
            <form
              action="/app/settings/connections/instagram/start"
              method="post"
            >
              <Button type="submit">Connect Instagram</Button>
            </form>
          )}
        </div>
        <div className="mt-5 flex items-start gap-3 border-t border-[#e5e2da] pt-5 text-xs leading-5 text-[#77736b]">
          <LockKeyhole className="mt-0.5 shrink-0" size={15} />
          <p>
            OAuth is hosted by Composio. BrandForge stores the connection
            identifier and account status only—not Meta access or refresh
            tokens.
          </p>
        </div>
      </Card>
    </div>
  );
}

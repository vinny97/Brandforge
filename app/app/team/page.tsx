import { ShieldCheck, UserRound } from "lucide-react";
import { requireUser } from "@/lib/auth/require-user";
import { getCurrentWorkspace } from "@/lib/auth/workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { Card } from "@/components/ui/card";

export default async function TeamPage() {
  const user = await requireUser();
  const membership = await getCurrentWorkspace(user.id);
  const admin = createSupabaseAdminClient();
  const { data: members } = membership
    ? await admin
        .from("workspace_members")
        .select("id,user_id,role,created_at")
        .eq("workspace_id", membership.workspace_id)
        .order("created_at")
    : { data: [] };
  const profileIds = (members ?? []).map((member) => member.user_id);
  const { data: profiles } = profileIds.length
    ? await admin
        .from("profiles")
        .select("id,display_name,avatar_url")
        .in("id", profileIds)
    : { data: [] };
  const people = await Promise.all(
    (members ?? []).map(async (member) => {
      const profile = profiles?.find((item) => item.id === member.user_id);
      const authUser =
        member.user_id === user.id
          ? user
          : (await admin.auth.admin.getUserById(member.user_id)).data.user;
      return {
        ...member,
        displayName:
          profile?.display_name ||
          authUser?.email?.split("@")[0] ||
          "Team member",
        email: authUser?.email || "Email unavailable",
      };
    }),
  );
  return (
    <div>
      <div>
        <p className="eyebrow mb-3">Workspace access</p>
        <h1 className="text-4xl font-semibold tracking-[-.05em]">Team</h1>
        <p className="mt-2 text-[#6c6962]">
          Everyone who can review, schedule or publish content in this
          workspace.
        </p>
      </div>
      <Card className="mt-8 overflow-hidden">
        <div className="hidden grid-cols-[minmax(0,1fr)_180px_120px] border-b border-[#e5e2da] bg-[#f7f6f2] px-6 py-4 text-[10px] font-bold uppercase tracking-[.15em] text-[#87827a] sm:grid">
          <span>Member</span>
          <span>Role</span>
          <span>Status</span>
        </div>
        {people.map((person) => (
          <div
            key={person.id}
            className="grid gap-4 border-b border-[#e5e2da] px-5 py-5 last:border-0 sm:grid-cols-[minmax(0,1fr)_180px_120px] sm:items-center sm:px-6"
          >
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#edeae3] text-[#605c55]">
                <UserRound size={19} />
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold">
                  {person.displayName}{" "}
                  {person.user_id === user.id && (
                    <span className="font-normal text-[#88837b]">(you)</span>
                  )}
                </p>
                <p className="mt-0.5 truncate text-sm text-[#77736b]">
                  {person.email}
                </p>
              </div>
            </div>
            <p className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck size={16} className="text-[#ff5c35]" />{" "}
              {person.role.charAt(0) + person.role.slice(1).toLowerCase()}
            </p>
            <span className="w-fit rounded-full bg-[#e5f3e8] px-3 py-1.5 text-xs font-semibold text-[#2d6b40]">
              Active
            </span>
          </div>
        ))}
      </Card>
      <p className="mt-4 max-w-2xl text-xs leading-5 text-[#77736b]">
        For this MVP, workspace membership is provisioned by an administrator.
        Every content action is still checked against the member’s role.
      </p>
    </div>
  );
}

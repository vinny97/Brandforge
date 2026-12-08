import { requireInternalAdmin } from "@/lib/brandforge/page-context";

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default async function InternalUsersPage() {
  const { database } = await requireInternalAdmin();
  const [
    { data: authData, error: authError },
    { data: members },
    { data: workspaces },
  ] = await Promise.all([
    database.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    database
      .from("workspace_members")
      .select("user_id,workspace_id,role,status,created_at")
      .order("created_at", { ascending: false }),
    database
      .from("workspaces")
      .select("id,name")
      .order("created_at", { ascending: false }),
  ]);

  const workspaceNames = new Map(
    (workspaces ?? []).map((workspace) => [workspace.id, workspace.name]),
  );
  const membershipsByUser = new Map<
    string,
    Array<{ workspace_id: string; role: string; status: string }>
  >();
  for (const member of members ?? []) {
    const current = membershipsByUser.get(member.user_id) ?? [];
    current.push(member);
    membershipsByUser.set(member.user_id, current);
  }

  const users = authData?.users ?? [];

  return (
    <div>
      <p className="text-sm font-bold uppercase tracking-wider text-[#ff7c5b]">
        Internal
      </p>
      <h1 className="mt-3 text-3xl font-semibold">Registered users</h1>
      <p className="mt-2 text-sm text-white/60">
        {authError
          ? "User records are temporarily unavailable."
          : `${users.length} registered account${users.length === 1 ? "" : "s"}.`}
      </p>

      <div className="mt-6 overflow-x-auto rounded-2xl border border-white/10 bg-white/[.03]">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-white/10 text-xs uppercase tracking-wider text-white/45">
            <tr>
              <th className="px-5 py-4 font-semibold">User</th>
              <th className="px-5 py-4 font-semibold">Status</th>
              <th className="px-5 py-4 font-semibold">Workspace access</th>
              <th className="px-5 py-4 font-semibold">Registered</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/10">
            {users.map((user) => {
              const memberships = membershipsByUser.get(user.id) ?? [];
              return (
                <tr key={user.id}>
                  <td className="px-5 py-4">
                    <p className="font-medium text-white">
                      {user.email ?? "Unknown email"}
                    </p>
                    <p className="mt-1 text-xs text-white/45">
                      {typeof user.user_metadata?.display_name === "string"
                        ? user.user_metadata.display_name
                        : user.id}
                    </p>
                  </td>
                  <td className="px-5 py-4 text-white/70">
                    {user.email_confirmed_at ? "Active" : "Invitation pending"}
                  </td>
                  <td className="px-5 py-4 text-white/70">
                    {memberships.length ? (
                      <ul className="space-y-1">
                        {memberships.map((membership) => (
                          <li
                            key={`${membership.workspace_id}-${membership.role}`}
                          >
                            {workspaceNames.get(membership.workspace_id) ??
                              "Deleted workspace"}
                            <span className="ml-2 text-xs text-white/45">
                              {membership.role.toLowerCase()} ·{" "}
                              {membership.status.toLowerCase()}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <span className="text-white/45">No workspace yet</span>
                    )}
                  </td>
                  <td className="px-5 py-4 text-white/70">
                    {formatDate(user.created_at)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!users.length && !authError ? (
          <p className="px-5 py-8 text-sm text-white/55">
            No registered users yet.
          </p>
        ) : null}
      </div>
    </div>
  );
}

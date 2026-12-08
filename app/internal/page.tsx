import { requireInternalAdmin } from "@/lib/brandforge/page-context";

export default async function InternalPage() {
  const { database } = await requireInternalAdmin();
  const [queued, failed, workers, workspaces, brands, posts, authUsers] =
    await Promise.all([
      database
        .from("generation_jobs")
        .select("id", { head: true, count: "exact" })
        .eq("status", "QUEUED"),
      database
        .from("generation_jobs")
        .select("id", { head: true, count: "exact" })
        .eq("status", "FAILED"),
      database
        .from("worker_heartbeats")
        .select("*")
        .order("heartbeat_at", { ascending: false }),
      database.from("workspaces").select("id", { head: true, count: "exact" }),
      database.from("brands").select("id", { head: true, count: "exact" }),
      database
        .from("social_posts")
        .select("id", { head: true, count: "exact" }),
      database.auth.admin.listUsers({ page: 1, perPage: 1000 }),
    ]);
  // Admin API pagination metadata is not present for an empty result, so use
  // the fetched first page for the compact overview card.
  const registeredUsers = authUsers.data?.users.length ?? 0;
  return (
    <div>
      <p className="text-sm font-bold uppercase tracking-wider text-[#ff7c5b]">
        Internal
      </p>
      <h1 className="mt-3 text-4xl font-semibold">BrandForge operations</h1>
      <div className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Registered users", registeredUsers],
          ["Workspaces", workspaces.count ?? 0],
          ["Brands", brands.count ?? 0],
          ["Posts", posts.count ?? 0],
          ["Queued jobs", queued.count ?? 0],
          ["Failed jobs", failed.count ?? 0],
          ["Workers", workers.data?.length ?? 0],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-2xl bg-white/5 p-6">
            <p className="text-sm text-white/50">{label}</p>
            <p className="mt-3 text-4xl font-semibold">{value}</p>
          </div>
        ))}
      </div>
      <div className="mt-8 flex flex-wrap gap-4 text-sm font-semibold">
        <a href="/internal/conversion-onboarding" className="text-[#ffb39f]">
          Conversion onboarding →
        </a>
        <a href="/internal/creative-intelligence" className="text-white/70">
          Creative intelligence →
        </a>
        <a href="/internal/users" className="text-white/70">
          Registered users →
        </a>
        <a href="/internal/jobs" className="text-white/70">
          Jobs →
        </a>
      </div>
    </div>
  );
}

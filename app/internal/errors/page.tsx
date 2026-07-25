import { requireInternalAdmin } from "@/lib/brandforge/page-context";

export default async function InternalErrorsPage() {
  const { database } = await requireInternalAdmin();
  const { data: errors } = await database
    .from("system_errors")
    .select("id,severity,category,message,resolved_at,created_at")
    .order("created_at", { ascending: false })
    .limit(100);
  return (
    <div>
      <h1 className="text-3xl font-semibold">System errors</h1>
      <div className="mt-6 grid gap-3">
        {errors?.map((error) => (
          <div key={error.id} className="rounded-xl bg-white/5 p-4">
            <div className="flex justify-between gap-4">
              <p className="font-semibold">{error.category}</p>
              <span className="text-xs">{error.severity}</span>
            </div>
            <p className="mt-2 text-sm text-white/60">{error.message}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

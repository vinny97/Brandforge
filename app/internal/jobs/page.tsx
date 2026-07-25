import Link from "next/link";
import { requireInternalAdmin } from "@/lib/brandforge/page-context";

export default async function InternalJobsPage() {
  const { database } = await requireInternalAdmin();
  const { data: jobs } = await database
    .from("generation_jobs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  return (
    <div>
      <h1 className="text-3xl font-semibold">Generation jobs</h1>
      <div className="mt-6 grid gap-2">
        {jobs?.map((job) => (
          <Link
            key={job.id}
            href={`/internal/jobs/${job.id}`}
            className="grid gap-2 rounded-xl bg-white/5 p-4 text-sm sm:grid-cols-[1fr_180px_140px]"
          >
            <span className="truncate font-mono">{job.id}</span>
            <span>{job.job_type}</span>
            <span className="font-semibold">{job.status}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}

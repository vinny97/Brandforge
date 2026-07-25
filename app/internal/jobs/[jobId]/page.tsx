import { notFound } from "next/navigation";
import { requireInternalAdmin } from "@/lib/brandforge/page-context";

export default async function InternalJobPage({
  params,
}: {
  params: Promise<{ jobId: string }>;
}) {
  const { database } = await requireInternalAdmin();
  const { jobId } = await params;
  const { data: job } = await database
    .from("generation_jobs")
    .select("*")
    .eq("id", jobId)
    .maybeSingle();
  if (!job) notFound();
  return (
    <div>
      <h1 className="text-3xl font-semibold">Job detail</h1>
      <pre className="mt-6 overflow-auto rounded-2xl bg-black/30 p-5 text-xs leading-6">
        {JSON.stringify(
          {
            ...job,
            internal_error_message: job.internal_error_message
              ? "[available in secure logs]"
              : null,
          },
          null,
          2,
        )}
      </pre>
    </div>
  );
}

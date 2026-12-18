import Link from "next/link";
import { requireInternalAdmin } from "@/lib/brandforge/page-context";

export default async function InternalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  await requireInternalAdmin();
  return (
    <div className="min-h-screen bg-[#151716] text-white">
      <header className="border-b border-white/10 px-6 py-4">
        <nav className="mx-auto flex max-w-7xl flex-wrap gap-5 text-sm font-semibold">
          <Link href="/internal">Operations</Link>
          <Link href="/internal/jobs">Jobs</Link>
          <Link href="/internal/users">Users</Link>
          <Link href="/internal/errors">Errors</Link>
          <Link href="/internal/usage">Usage</Link>
          <Link href="/internal/ai-usage">AI Usage &amp; Costs</Link>
          <Link href="/internal/system">System</Link>
          <Link href="/internal/creative-intelligence">
            Creative Intelligence
          </Link>
          <Link href="/internal/outreach">Outreach</Link>
          <Link href="/app/testing">Testing Centre</Link>
          <Link href="/app" className="ml-auto text-white/60">
            Back to app
          </Link>
        </nav>
      </header>
      <main className="mx-auto max-w-7xl p-6">{children}</main>
    </div>
  );
}

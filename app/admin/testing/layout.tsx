import Link from "next/link";
import { FlaskConical, ShieldCheck } from "lucide-react";

import { requireUser } from "@/lib/auth/require-user";
import { requireInternalTestAdmin } from "@/lib/internal-testing/access";

export default async function TestingCentreLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  await requireInternalTestAdmin(user.id);
  return (
    <div className="min-h-screen bg-[#f6f5f0] text-[#201f1b]">
      <header className="border-b border-[#dfddd5] bg-[#fbfaf7]">
        <nav className="mx-auto flex max-w-7xl items-center gap-5 px-5 py-4 text-sm font-semibold sm:px-8">
          <Link href="/admin/testing" className="flex items-center gap-2 text-[#2e2c27]"><FlaskConical size={18} className="text-[#ca573b]" /> Testing Centre</Link>
          <Link href="/admin/testing/new" className="text-[#6a655c] hover:text-[#201f1b]">New workspace</Link>
          <Link href="/internal" className="ml-auto flex items-center gap-2 text-[#6a655c] hover:text-[#201f1b]"><ShieldCheck size={16} /> Internal operations</Link>
        </nav>
      </header>
      <main className="mx-auto max-w-7xl p-5 sm:p-8">{children}</main>
    </div>
  );
}

import Link from "next/link";
import { BrandMark } from "./brand-mark";
import { signOut } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { AppNavigation } from "./app-navigation";

export function AppShell({
  workspaceName,
  userEmail,
  children,
}: {
  workspaceName?: string;
  userEmail?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#f6f5f0] lg:grid lg:grid-cols-[268px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-screen border-r border-[#dedcd5] bg-[#efeee9] p-5 lg:flex lg:flex-col">
        <BrandMark href="/app" />
        <div className="mt-7 flex items-center gap-3 rounded-2xl border border-[#d9d7d0] bg-white px-3 py-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#171716] text-sm font-bold text-white">
            {(workspaceName || "B").slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">
              {workspaceName || "No workspace yet"}
            </p>
            <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.13em] text-[#8b867e]">
              Brand workspace
            </p>
          </div>
        </div>
        <AppNavigation />
        <div className="mt-auto border-t border-[#d9d7d0] pt-4">
          <p className="truncate px-3 text-xs text-[#77736b]">{userEmail}</p>
          <form action={signOut} className="mt-2">
            <Button
              variant="ghost"
              className="w-full justify-start"
              type="submit"
            >
              Sign out
            </Button>
          </form>
        </div>
      </aside>
      <div>
        <header className="flex h-16 items-center justify-between border-b border-[#dedcd5] bg-[#f6f5f0]/95 px-4 lg:hidden">
          <BrandMark href="/app" />
          <Link
            href="/app/create"
            className="rounded-full bg-[#171716] px-4 py-2 text-sm font-semibold text-white"
          >
            Create
          </Link>
        </header>
        <div className="border-b border-[#dedcd5] bg-white px-3 py-2 lg:hidden">
          <AppNavigation mobile />
        </div>
        <main className="mx-auto w-full max-w-[1480px] p-4 sm:p-7 lg:p-9 xl:p-11">
          {children}
        </main>
      </div>
    </div>
  );
}

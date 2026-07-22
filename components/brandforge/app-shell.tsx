import Link from "next/link";
import {
  Home,
  WandSparkles,
  FolderKanban,
  Images,
  SwatchBook,
  Settings,
} from "lucide-react";
import { appNavigation } from "@/lib/config/product";
import { BrandMark } from "./brand-mark";
import { signOut } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";

const icons = [Home, WandSparkles, FolderKanban, Images, SwatchBook, Settings];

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
    <div className="min-h-screen bg-[#f6f5f0] lg:grid lg:grid-cols-[240px_1fr]">
      <aside className="hidden border-r border-[#dedcd5] bg-[#efeee9] p-5 lg:flex lg:flex-col">
        <BrandMark href="/app" />
        <div className="mt-8 rounded-xl border border-[#d9d7d0] bg-white px-3 py-3">
          <p className="truncate text-sm font-semibold">
            {workspaceName || "No workspace yet"}
          </p>
          <p className="mt-0.5 truncate text-xs text-[#77736b]">{userEmail}</p>
        </div>
        <nav className="mt-6 grid gap-1" aria-label="Application">
          {appNavigation.map((item, index) => {
            const Icon = icons[index];
            return (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-[#5f5c55] hover:bg-white hover:text-[#171716]"
              >
                <Icon size={18} />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <form action={signOut} className="mt-auto">
          <Button
            variant="ghost"
            className="w-full justify-start"
            type="submit"
          >
            Sign out
          </Button>
        </form>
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
          <nav className="flex gap-1 overflow-x-auto" aria-label="Application">
            {appNavigation.slice(0, 5).map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="shrink-0 rounded-full px-3 py-2 text-xs font-semibold text-[#64615a]"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
        <main className="mx-auto w-full max-w-[1320px] p-4 sm:p-7 lg:p-10">
          {children}
        </main>
      </div>
    </div>
  );
}

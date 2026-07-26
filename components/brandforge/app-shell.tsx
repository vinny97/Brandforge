import Link from "next/link";
import { Bell, Coins, Plus, Search, SlidersHorizontal } from "lucide-react";
import { BrandMark } from "./brand-mark";
import { signOut } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";
import { AppNavigation } from "./app-navigation";

export function AppShell({
  workspaceName,
  userEmail,
  hasConfirmedBrand,
  credits,
  brandKnowledgeV2,
  websiteIntelligenceV1,
  children,
}: {
  workspaceName?: string;
  userEmail?: string;
  hasConfirmedBrand: boolean;
  credits?: number;
  brandKnowledgeV2?: boolean;
  websiteIntelligenceV1?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="dashboard-shell min-h-screen lg:p-5">
      <div className="mx-auto min-h-screen max-w-[1760px] overflow-hidden bg-white lg:grid lg:grid-cols-[272px_minmax(0,1fr)] lg:rounded-[32px] lg:border lg:border-white/80 lg:shadow-[0_28px_80px_rgba(73,53,116,.13)]">
        <aside className="sticky top-0 hidden h-screen border-r border-[#ebe9f0] bg-[#fbfbfd] p-5 lg:flex lg:flex-col">
          <BrandMark href="/app" />
          <div className="mt-8 flex items-center gap-3 rounded-2xl border border-[#ebe9f0] bg-white px-3 py-3 shadow-[0_8px_24px_rgba(25,19,50,.035)]">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[#1d1d27] to-[#484452] text-sm font-bold text-white">
              {(workspaceName || "B").slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">
                {workspaceName || "No workspace yet"}
              </p>
              <p className="mt-0.5 text-[10px] font-bold uppercase tracking-[.13em] text-[#918e9c]">
                Brand workspace
              </p>
            </div>
          </div>
          <AppNavigation
            hasConfirmedBrand={hasConfirmedBrand}
            brandKnowledgeV2={brandKnowledgeV2}
            websiteIntelligenceV1={websiteIntelligenceV1}
          />
          {typeof credits === "number" && (
            <Link
              href="/app/settings/billing"
              className="mt-auto flex items-center justify-between rounded-2xl border border-[#e4d7f6] bg-[#f8f2ff] px-4 py-3 text-sm font-semibold text-[#5c347a]"
            >
              <span className="flex items-center gap-2">
                <Coins size={17} />
                Credits
              </span>
              <strong>{credits}</strong>
            </Link>
          )}
          <div
            className={`${typeof credits === "number" ? "mt-3" : "mt-auto"} border-t border-[#ebe9f0] pt-4`}
          >
            <p className="truncate px-3 text-xs text-[#777382]">{userEmail}</p>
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
        <div className="min-w-0 bg-[#fcfcfe]">
          <header className="hidden h-[82px] items-center justify-between border-b border-[#efedf3] bg-white/80 px-8 backdrop-blur lg:flex">
            <div className="flex w-full max-w-xl items-center gap-3 rounded-full bg-[#f6f5f8] px-4 py-3 text-sm text-[#817d8d]">
              <Search size={18} />
              <span className="flex-1">Search workspace</span>
              <kbd className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-[#5e5968]">
                ⌘ K
              </kbd>
            </div>
            <div className="ml-6 flex items-center gap-2">
              {typeof credits === "number" && (
                <Link
                  href="/app/settings/billing"
                  className="inline-flex items-center gap-2 rounded-full bg-[#f3e9ff] px-3 py-2 text-sm font-semibold text-[#5c347a]"
                >
                  <Coins size={16} />
                  {credits} credits
                </Link>
              )}
              <button
                className="grid size-10 place-items-center rounded-full bg-[#f6f5f8] text-[#35313e]"
                aria-label="Filter workspace"
              >
                <SlidersHorizontal size={18} />
              </button>
              <button
                className="grid size-10 place-items-center rounded-full bg-[#f6f5f8] text-[#35313e]"
                aria-label="Notifications"
              >
                <Bell size={18} />
              </button>
              <span className="grid size-10 place-items-center rounded-full bg-[#ece0ff] text-sm font-bold text-[#5c347a]">
                {(userEmail || "U").slice(0, 1).toUpperCase()}
              </span>
              <Link
                href={hasConfirmedBrand ? "/app/create" : "/app/onboarding"}
                className="ml-2 inline-flex items-center gap-2 rounded-full bg-[#201f29] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_8px_18px_rgba(31,29,40,.18)]"
              >
                <Plus size={16} />{" "}
                {hasConfirmedBrand ? "Create" : "Complete setup"}
              </Link>
            </div>
          </header>
          <header className="flex h-16 items-center justify-between border-b border-[#dedcd5] bg-[#f6f5f0]/95 px-4 lg:hidden">
            <BrandMark href="/app" />
            <Link
              href={hasConfirmedBrand ? "/app/create" : "/app/onboarding"}
              className="rounded-full bg-[#171716] px-4 py-2 text-sm font-semibold text-white"
            >
              {hasConfirmedBrand ? "Create" : "Setup"}
            </Link>
          </header>
          <div className="border-b border-[#dedcd5] bg-white px-3 py-2 lg:hidden">
            <AppNavigation
              mobile
              hasConfirmedBrand={hasConfirmedBrand}
              brandKnowledgeV2={brandKnowledgeV2}
              websiteIntelligenceV1={websiteIntelligenceV1}
            />
          </div>
          <main className="mx-auto w-full max-w-[1480px] p-4 sm:p-7 lg:p-8 xl:p-10">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}

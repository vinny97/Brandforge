import Link from "next/link";
import { Coins, Plus, Search, SlidersHorizontal } from "lucide-react";
import { signOut } from "@/app/actions/auth";
import { BrandMark } from "./brand-mark";
import { Button } from "@/components/ui/button";
import { AppNavigation } from "./app-navigation";
import {
  AccountMenu,
  NotificationsMenu,
  type HeaderNotification,
} from "./header-menus";

export function AppShell({
  workspaceName,
  userEmail,
  displayName,
  hasConfirmedBrand,
  credits,
  notifications,
  brandKnowledgeV2,
  websiteIntelligenceV1,
  children,
}: {
  workspaceName?: string;
  userEmail?: string;
  displayName?: string;
  hasConfirmedBrand: boolean;
  credits?: number;
  notifications?: HeaderNotification[];
  brandKnowledgeV2?: boolean;
  websiteIntelligenceV1?: boolean;
  children: React.ReactNode;
}) {
  return (
    <div className="dashboard-shell min-h-screen lg:h-screen lg:overflow-hidden">
      <div className="min-h-screen bg-white lg:grid lg:h-full lg:min-h-0 lg:grid-cols-[252px_minmax(0,1fr)]">
        <aside className="sticky top-0 hidden h-dvh min-h-0 overflow-hidden border-r border-[#ebe9f0] bg-[#fbfbfd] p-5 lg:flex lg:flex-col">
          <div className="shrink-0">
            <BrandMark href="/app" />
          </div>
          <div className="mt-8 flex shrink-0 items-center gap-3 rounded-2xl border border-[#ebe9f0] bg-white px-3 py-3 shadow-[0_8px_24px_rgba(25,19,50,.035)]">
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
          <div className="-mr-2 min-h-0 flex-1 overflow-y-auto pr-2">
            <AppNavigation
              hasConfirmedBrand={hasConfirmedBrand}
              brandKnowledgeV2={brandKnowledgeV2}
              websiteIntelligenceV1={websiteIntelligenceV1}
            />
          </div>
          <div className="shrink-0 bg-[#fbfbfd] pt-3">
            {typeof credits === "number" && (
              <Link
                href="/app/settings/billing"
                className="flex items-center justify-between rounded-2xl border border-[#e4d7f6] bg-[#f8f2ff] px-4 py-3 text-sm font-semibold text-[#5c347a]"
              >
                <span className="flex items-center gap-2">
                  <Coins size={17} />
                  Credits
                </span>
                <strong>{credits}</strong>
              </Link>
            )}
            <div className="mt-3 border-t border-[#ebe9f0] pt-4">
              <p className="truncate px-3 text-xs text-[#777382]">
                {userEmail}
              </p>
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
          </div>
        </aside>
        <div className="min-w-0 bg-[#fcfcfe] lg:flex lg:h-screen lg:min-h-0 lg:flex-col">
          <header className="hidden h-[72px] shrink-0 items-center justify-between border-b border-[#efedf3] bg-white/90 px-6 backdrop-blur lg:flex">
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
              <Link
                href="/app/settings"
                className="grid size-10 place-items-center rounded-full bg-[#f6f5f8] text-[#35313e]"
                aria-label="Workspace settings"
              >
                <SlidersHorizontal size={18} />
              </Link>
              <NotificationsMenu notifications={notifications ?? []} />
              <AccountMenu displayName={displayName} userEmail={userEmail} />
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
          <main className="w-full p-4 sm:p-5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:p-6">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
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
import {
  WorkspaceSwitcher,
  type WorkspaceSwitcherOption,
} from "./workspace-switcher";
import { QuickCreateProvider } from "@/components/quick-create/quick-create-provider";
import { QuickCreateTrigger } from "@/components/quick-create/quick-create-trigger";

export function AppShell({
  userEmail,
  displayName,
  hasConfirmedBrand,
  credits,
  notifications,
  isInternalTestAdmin = false,
  intelligenceEnabled = false,
  creativeIntelligenceEnabled = false,
  currentWorkspaceId,
  workspaceOptions = [],
  isCurrentWorkspaceInternalTest = false,
  canManageWorkspace = false,
  quickCreateEnabled = false,
  quickCreateInlineMediaEnabled = false,
  quickCreateProposalEnabled = false,
  quickCreateResultsEnabled = false,
  quickCreateFollowUpEnabled = false,
  children,
}: {
  userEmail?: string;
  displayName?: string;
  hasConfirmedBrand: boolean;
  credits?: number;
  notifications?: HeaderNotification[];
  isInternalTestAdmin?: boolean;
  intelligenceEnabled?: boolean;
  creativeIntelligenceEnabled?: boolean;
  currentWorkspaceId?: string;
  workspaceOptions?: WorkspaceSwitcherOption[];
  isCurrentWorkspaceInternalTest?: boolean;
  canManageWorkspace?: boolean;
  quickCreateEnabled?: boolean;
  quickCreateInlineMediaEnabled?: boolean;
  quickCreateProposalEnabled?: boolean;
  quickCreateResultsEnabled?: boolean;
  quickCreateFollowUpEnabled?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const isOnboarding = pathname.startsWith("/app/onboarding");
  const isStandaloneSetup =
    isOnboarding || pathname.startsWith("/app/subscribe");

  if (isStandaloneSetup) {
    return (
      <QuickCreateProvider
        enabled={quickCreateEnabled}
        inlineMediaEnabled={quickCreateInlineMediaEnabled}
        proposalEnabled={quickCreateProposalEnabled}
        resultsEnabled={quickCreateResultsEnabled}
        followUpEnabled={quickCreateFollowUpEnabled}
        workspaceId={currentWorkspaceId}
      >
        <div
          className={`relative flex min-h-dvh flex-col text-[#171716] ${
            isOnboarding ? "bg-transparent" : "bg-[#faf9f5]"
          }`}
        >
          {isOnboarding ? (
            <>
              {/* Decorative coastal backdrop — fixed so it stays while steps scroll */}
              <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 -z-20 bg-[#faf9f5] bg-cover bg-center bg-no-repeat"
                style={{
                  backgroundImage:
                    "url(/onboarding/coastal-sunset.webp)",
                }}
              />
              {/* Soft cream wash keeps headings, forms and copy readable over the art */}
              <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 -z-10 bg-gradient-to-b from-[#faf9f5]/88 via-[#faf9f5]/78 to-[#faf9f5]/90"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_at_50%_30%,rgba(250,249,245,0.35)_0%,rgba(250,249,245,0.72)_70%)]"
              />
            </>
          ) : null}
          {/* Compact setup chrome — keep form in view without a tall header */}
          <header
            className={`shrink-0 px-4 py-2.5 sm:px-6 ${
              isOnboarding
                ? "relative z-[1] bg-[#faf9f5]/55 backdrop-blur-[6px]"
                : ""
            }`}
          >
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
              <BrandMark href="/app/onboarding" />
              <form action={signOut}>
                <Button
                  variant="ghost"
                  type="submit"
                  className="h-9 px-3 text-sm text-[#6c6962]"
                >
                  Sign out
                </Button>
              </form>
            </div>
          </header>
          <main className="relative z-[1] flex min-h-0 flex-1 flex-col px-4 pb-6 pt-1 sm:px-6">
            {children}
          </main>
        </div>
      </QuickCreateProvider>
    );
  }

  return (
    <QuickCreateProvider
      enabled={quickCreateEnabled}
      inlineMediaEnabled={quickCreateInlineMediaEnabled}
      proposalEnabled={quickCreateProposalEnabled}
      resultsEnabled={quickCreateResultsEnabled}
      followUpEnabled={quickCreateFollowUpEnabled}
      workspaceId={currentWorkspaceId}
    >
      <div className="dashboard-shell min-h-screen lg:h-screen lg:overflow-hidden">
        <div className="min-h-screen bg-white lg:grid lg:h-full lg:min-h-0 lg:grid-cols-[252px_minmax(0,1fr)]">
          <aside className="sticky top-0 hidden h-dvh min-h-0 overflow-hidden border-r border-[#e4e1d9] bg-[#fbfaf6] p-5 lg:flex lg:flex-col">
            <div className="shrink-0">
              <BrandMark href="/app" />
              {isInternalTestAdmin && (
                <WorkspaceSwitcher
                  currentWorkspaceId={currentWorkspaceId}
                  workspaces={workspaceOptions}
                />
              )}
            </div>
            <div className="-mr-2 min-h-0 flex-1 overflow-y-auto pr-2">
              <AppNavigation
                isInternalTestAdmin={isInternalTestAdmin}
                intelligenceEnabled={intelligenceEnabled}
                creativeIntelligenceEnabled={creativeIntelligenceEnabled}
              />
            </div>
            <div className="shrink-0 bg-[#fbfaf6] pt-3">
              {typeof credits === "number" && (
                <Link
                  href={
                    isCurrentWorkspaceInternalTest
                      ? "/app/testing"
                      : "/app/settings/billing"
                  }
                  className="flex items-center justify-between rounded-2xl border border-[#ffd1c4] bg-[#fff4f0] px-4 py-3 text-sm font-semibold text-[#a43d25]"
                >
                  <span className="flex items-center gap-2">
                    <Coins size={17} />
                    {isCurrentWorkspaceInternalTest
                      ? "Test credits"
                      : "Credits"}
                  </span>
                  <strong>{credits}</strong>
                </Link>
              )}
              <div className="mt-3 border-t border-[#e4e1d9] pt-3">
                <AccountMenu
                  displayName={displayName}
                  userEmail={userEmail}
                  canManageWorkspace={canManageWorkspace}
                />
              </div>
            </div>
          </aside>
          <div className="min-w-0 bg-[#faf9f5] lg:flex lg:h-screen lg:min-h-0 lg:flex-col">
            <header className="relative z-50 hidden h-[72px] shrink-0 items-center justify-between overflow-visible border-b border-[#e4e1d9] bg-[#fbfaf6]/90 px-6 backdrop-blur lg:flex">
              <div className="flex w-full max-w-xl items-center gap-3 rounded-full bg-[#f1f0eb] px-4 py-3 text-sm text-[#77736b]">
                <Search size={18} />
                <span className="flex-1">Search workspace</span>
                <kbd className="rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-[#625f58]">
                  ⌘ K
                </kbd>
              </div>
              <div className="ml-6 flex items-center gap-2">
                {typeof credits === "number" && (
                  <Link
                    href={
                      isCurrentWorkspaceInternalTest
                        ? "/app/testing"
                        : "/app/settings/billing"
                    }
                    className="inline-flex items-center gap-2 rounded-full bg-[#fff0eb] px-3 py-2 text-sm font-semibold text-[#a43d25]"
                  >
                    <Coins size={16} />
                    {credits}{" "}
                    {isCurrentWorkspaceInternalTest
                      ? "test credits"
                      : "credits"}
                  </Link>
                )}
                <Link
                  href="/app/settings"
                  className="grid size-10 place-items-center rounded-full bg-[#f1f0eb] text-[#35332e]"
                  aria-label="Workspace settings"
                >
                  <SlidersHorizontal size={18} />
                </Link>
                <NotificationsMenu notifications={notifications ?? []} />
                <AccountMenu
                  displayName={displayName}
                  userEmail={userEmail}
                  canManageWorkspace={canManageWorkspace}
                />
                {hasConfirmedBrand &&
                quickCreateEnabled &&
                currentWorkspaceId ? (
                  <QuickCreateTrigger
                    context={{
                      workspaceId: currentWorkspaceId,
                      source: "HEADER",
                    }}
                    className="ml-2 inline-flex items-center gap-2 rounded-full bg-[#ff5c35] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_8px_18px_rgba(231,69,31,.22)] transition hover:bg-[#e7451f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff5c35]"
                  >
                    <Plus size={16} /> Create post
                  </QuickCreateTrigger>
                ) : (
                  <Link
                    href={hasConfirmedBrand ? "/app/create" : "/app/onboarding"}
                    className="ml-2 inline-flex items-center gap-2 rounded-full bg-[#ff5c35] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_8px_18px_rgba(231,69,31,.22)] transition hover:bg-[#e7451f]"
                  >
                    <Plus size={16} />{" "}
                    {hasConfirmedBrand ? "Create post" : "Complete setup"}
                  </Link>
                )}
              </div>
            </header>
            <header className="flex h-16 items-center justify-between border-b border-[#dedcd5] bg-[#f6f5f0]/95 px-4 lg:hidden">
              <BrandMark href="/app" />
              {hasConfirmedBrand && quickCreateEnabled && currentWorkspaceId ? (
                <QuickCreateTrigger
                  context={{
                    workspaceId: currentWorkspaceId,
                    source: "HEADER",
                  }}
                  className="rounded-full bg-[#171716] px-4 py-2 text-sm font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ff5c35]"
                >
                  Create post
                </QuickCreateTrigger>
              ) : (
                <Link
                  href={hasConfirmedBrand ? "/app/create" : "/app/onboarding"}
                  className="rounded-full bg-[#171716] px-4 py-2 text-sm font-semibold text-white"
                >
                  {hasConfirmedBrand ? "Create post" : "Setup"}
                </Link>
              )}
            </header>
            <div className="border-b border-[#dedcd5] bg-white px-3 py-2 lg:hidden">
              <AppNavigation
                mobile
                isInternalTestAdmin={isInternalTestAdmin}
                intelligenceEnabled={intelligenceEnabled}
                creativeIntelligenceEnabled={creativeIntelligenceEnabled}
              />
            </div>
            <main className="relative z-0 w-full p-4 sm:p-5 lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:p-6">
              {children}
            </main>
          </div>
        </div>
      </div>
    </QuickCreateProvider>
  );
}

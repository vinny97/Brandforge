"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Coins,
  MagnifyingGlass,
  Plus,
  SlidersHorizontal,
} from "@phosphor-icons/react";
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
  isAdmin = false,
  intelligenceEnabled = false,
  creativeIntelligenceEnabled = false,
  inboxEnabled = false,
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
  isAdmin?: boolean;
  intelligenceEnabled?: boolean;
  creativeIntelligenceEnabled?: boolean;
  inboxEnabled?: boolean;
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
        isAdmin={isAdmin}
      >
        <div
          className={`relative flex min-h-dvh flex-col text-[#171716] ${
            isOnboarding
              ? "bg-transparent sm:h-dvh sm:max-h-dvh sm:overflow-hidden"
              : "bg-[#faf9f5]"
          }`}
        >
          {isOnboarding ? (
            <>
              <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 -z-20 bg-[#fff4eb] bg-cover bg-center bg-no-repeat"
                style={{
                  backgroundImage: "url(/onboarding/sky-social.webp)",
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none fixed inset-0 -z-10 bg-gradient-to-b from-[#fff8f2]/50 via-[#fff8f2]/35 to-[#fff8f2]/65"
              />
            </>
          ) : null}
          {/* Single thin top bar — logo + sign out only (no second logo in step shell) */}
          <header className="relative z-[20] shrink-0 px-4 pb-2 pt-[calc(env(safe-area-inset-top)+0.75rem)] sm:px-6 sm:pt-3">
            <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
              <BrandMark href="/app/onboarding" />
              <form action={signOut}>
                <Button
                  variant="ghost"
                  type="submit"
                  className="h-10 px-3 text-xs font-semibold text-[#6c6962] sm:h-8 sm:px-2.5"
                >
                  Sign out
                </Button>
              </form>
            </div>
          </header>
          {/* Natural scroll on mobile and checkout; desktop onboarding delegates scroll to OnboardingShell */}
          <main
            className={`relative z-[1] flex min-h-0 flex-1 flex-col px-3.5 pb-[calc(env(safe-area-inset-bottom)+4.5rem)] pt-0 sm:px-6 sm:pb-4 ${
              isOnboarding ? "sm:overflow-hidden" : ""
            }`}
          >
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
      isAdmin={isAdmin}
    >
      <div className="dashboard-shell min-h-screen lg:h-screen lg:overflow-hidden">
        <div className="min-h-screen bg-[#FAF9F7] lg:grid lg:h-full lg:min-h-0 lg:grid-cols-[248px_minmax(0,1fr)]">
          <aside className="sticky top-0 z-40 hidden h-dvh min-h-0 overflow-visible border-r border-[#18181B]/[0.08] bg-[#F3F1EC] px-4 py-5 lg:flex lg:flex-col">
            <div className="shrink-0 px-1">
              <BrandMark href="/app" />
              {isInternalTestAdmin && (
                <WorkspaceSwitcher
                  currentWorkspaceId={currentWorkspaceId}
                  workspaces={workspaceOptions}
                />
              )}
            </div>
            <div className="-mr-1 min-h-0 flex-1 overflow-y-auto pr-1">
              <AppNavigation
                isInternalTestAdmin={isInternalTestAdmin}
                intelligenceEnabled={intelligenceEnabled}
                creativeIntelligenceEnabled={creativeIntelligenceEnabled}
                inboxEnabled={inboxEnabled}
              />
            </div>
            <div className="shrink-0 pt-3">
              {typeof credits === "number" && (
                <Link
                  href={
                    isCurrentWorkspaceInternalTest
                      ? "/app/testing"
                      : "/app/settings/billing"
                  }
                  className="flex items-center justify-between rounded-xl border border-[#18181B]/[0.08] bg-white px-3.5 py-2.5 text-[13px] font-medium text-[#18181B] transition-colors hover:border-[#18181B]/20"
                >
                  <span className="flex items-center gap-2 text-[#52525B]">
                    <Coins size={16} weight="duotone" className="text-[#EA5837]" />
                    {isCurrentWorkspaceInternalTest
                      ? "Test credits"
                      : "Credits"}
                  </span>
                  <span className="font-semibold tabular-nums text-[#18181B]">
                    {credits}
                  </span>
                </Link>
              )}
              <div className="mt-3 border-t border-[#18181B]/[0.08] pt-3">
                <AccountMenu
                  displayName={displayName}
                  userEmail={userEmail}
                  canManageWorkspace={canManageWorkspace}
                />
              </div>
            </div>
          </aside>
          <div className="min-w-0 bg-[#FAF9F7] lg:flex lg:h-screen lg:min-h-0 lg:flex-col">
            <header className="relative z-50 hidden h-16 shrink-0 items-center justify-between overflow-visible border-b border-[#18181B]/[0.08] bg-[#FAF9F7] px-6 lg:flex">
              <div className="flex w-full max-w-md items-center gap-2.5 rounded-lg border border-[#18181B]/[0.09] bg-white px-3 py-2 text-sm text-[#71717A]">
                <MagnifyingGlass size={16} />
                <span className="flex-1 text-[13px]">Search</span>
                <kbd className="rounded border border-[#18181B]/10 bg-[#FAF9F7] px-1.5 py-0.5 text-[11px] font-medium text-[#71717A]">
                  ⌘K
                </kbd>
              </div>
              <div className="ml-6 flex items-center gap-2">
                <Link
                  href="/app/settings"
                  className="grid size-9 place-items-center rounded-lg border border-[#18181B]/[0.09] bg-white text-[#52525B] transition-colors hover:text-[#18181B]"
                  aria-label="Workspace settings"
                >
                  <SlidersHorizontal size={16} />
                </Link>
                <NotificationsMenu notifications={notifications ?? []} />
                {hasConfirmedBrand &&
                quickCreateEnabled &&
                currentWorkspaceId ? (
                  <QuickCreateTrigger
                    context={{
                      workspaceId: currentWorkspaceId,
                      source: "HEADER",
                    }}
                    className="ml-1 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#EA5837] px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#D44828] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA5837]"
                  >
                    <Plus size={15} weight="bold" /> Create post
                  </QuickCreateTrigger>
                ) : (
                  <Link
                    href={hasConfirmedBrand ? "/app/create" : "/app/onboarding"}
                    className="ml-1 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#EA5837] px-3.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#D44828]"
                  >
                    <Plus size={15} weight="bold" />{" "}
                    {hasConfirmedBrand ? "Create post" : "Complete setup"}
                  </Link>
                )}
              </div>
            </header>
            <header className="flex h-14 items-center justify-between border-b border-[#18181B]/[0.08] bg-[#FAF9F7] px-4 lg:hidden">
              <BrandMark href="/app" />
              {hasConfirmedBrand && quickCreateEnabled && currentWorkspaceId ? (
                <QuickCreateTrigger
                  context={{
                    workspaceId: currentWorkspaceId,
                    source: "HEADER",
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#EA5837] px-3.5 text-xs font-semibold text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EA5837]"
                >
                  <Plus size={14} weight="bold" /> Create post
                </QuickCreateTrigger>
              ) : (
                <Link
                  href={hasConfirmedBrand ? "/app/create" : "/app/onboarding"}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#EA5837] px-3.5 text-xs font-semibold text-white"
                >
                  <Plus size={14} weight="bold" />{" "}
                  {hasConfirmedBrand ? "Create post" : "Setup"}
                </Link>
              )}
            </header>
            <div className="border-b border-[#18181B]/[0.08] bg-white px-3 py-2 lg:hidden">
              <AppNavigation
                mobile
                isInternalTestAdmin={isInternalTestAdmin}
                intelligenceEnabled={intelligenceEnabled}
                creativeIntelligenceEnabled={creativeIntelligenceEnabled}
                inboxEnabled={inboxEnabled}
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

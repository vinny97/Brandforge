"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarBlank,
  ChartLineUp,
  CircleNotch,
  Compass,
  Flask,
  House,
  Layout,
  Lightbulb,
  Lightning,
  Megaphone,
  PlugsConnected,
  Stack,
  Swatches,
  Tray,
  UserCircle,
  UsersThree,
} from "@phosphor-icons/react";
import { appNavigation } from "@/lib/config/product";

const icons = {
  home: House,
  autopilot: Lightning,
  calendar: CalendarBlank,
  posts: Stack,
  brand: Swatches,
  settings: PlugsConnected,
  team: UsersThree,
  ideas: Lightbulb,
  campaigns: Megaphone,
  testing: Flask,
  intelligence: ChartLineUp,
  inspiration: Compass,
  account: UserCircle,
  templates: Layout,
  inbox: Tray,
};

function isActive(pathname: string, href: string) {
  if (href === "/app") return pathname === href;
  if (href === "/app/library")
    return (
      pathname.startsWith("/app/library") ||
      pathname.startsWith("/app/projects")
    );
  return pathname.startsWith(href);
}

export function AppNavigation({
  mobile = false,
  isInternalTestAdmin = false,
  intelligenceEnabled = false,
  creativeIntelligenceEnabled = false,
  inboxEnabled = false,
}: {
  mobile?: boolean;
  isInternalTestAdmin?: boolean;
  intelligenceEnabled?: boolean;
  creativeIntelligenceEnabled?: boolean;
  inboxEnabled?: boolean;
}) {
  const pathname = usePathname();
  const [pendingNav, setPendingNav] = useState<{
    href: string;
    from: string;
  } | null>(null);
  const pendingHref = pendingNav?.from === pathname ? pendingNav.href : null;

  function handleNavigate(href: string) {
    if (href !== pathname) {
      setPendingNav({ href, from: pathname });
    }
  }

  if (mobile)
    return (
      <nav className="flex gap-1 overflow-x-auto" aria-label="Application">
        {[
          ...appNavigation
            .filter(
              (item) =>
                (intelligenceEnabled || item.icon !== "intelligence") &&
                (creativeIntelligenceEnabled || item.icon !== "inspiration") &&
                (inboxEnabled || item.icon !== "inbox"),
            )
            .slice(0, 5),
          ...(isInternalTestAdmin
            ? [
                {
                  href: "/app/testing",
                  label: "Testing",
                  icon: "testing",
                  section: "main" as const,
                },
              ]
            : []),
        ].map((item) => {
          const active = pendingHref
            ? pendingHref === item.href
            : isActive(pathname, item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => handleNavigate(item.href)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? "bg-[#18181B] text-white"
                  : "text-[#52525B] hover:text-[#18181B]"
              }`}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    );

  return (
    <nav className="mt-5" aria-label="Application">
      {(["main", "business", "settings"] as const).map((section, idx) => (
        <div key={section} className={idx === 0 ? "mb-5" : "mt-5"}>
          <p className="mb-1.5 px-2.5 text-xs font-medium text-[#71717A]">
            {section === "main"
              ? "Workspace"
              : section === "business"
                ? "Business"
                : "Settings"}
          </p>
          <div className="grid gap-0.5">
            {[
              ...appNavigation.filter(
                (item) =>
                  (intelligenceEnabled || item.icon !== "intelligence") &&
                  (creativeIntelligenceEnabled || item.icon !== "inspiration") &&
                  (inboxEnabled || item.icon !== "inbox"),
              ),
              ...(isInternalTestAdmin
                ? [
                    {
                      href: "/app/testing",
                      label: "Testing Centre",
                      icon: "testing",
                      section: "business" as const,
                    },
                    {
                      href: "/app/admin/template-references",
                      label: "Template Library",
                      icon: "templates",
                      section: "business" as const,
                    },
                    {
                      href: "/app/admin/instagram-templates",
                      label: "Instagram Templates",
                      icon: "templates",
                      section: "business" as const,
                    },
                  ]
                : []),
            ]
              .filter((item) => item.section === section)
              .map((item) => {
                const Icon = icons[item.icon as keyof typeof icons];
                const isPending = pendingHref === item.href;
                const active = pendingHref
                  ? isPending
                  : isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => handleNavigate(item.href)}
                    className={`flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] font-medium transition-colors ${
                      active
                        ? "bg-white text-[#18181B] shadow-[0_1px_2px_rgba(24,24,27,0.06)] ring-1 ring-[#18181B]/[0.08]"
                        : "text-[#52525B] hover:bg-white/60 hover:text-[#18181B]"
                    }`}
                  >
                    <Icon
                      size={17}
                      weight={active ? "duotone" : "regular"}
                      className={
                        active
                          ? "shrink-0 text-[#EA5837]"
                          : "shrink-0 text-[#71717A]"
                      }
                    />
                    <span className="truncate">{item.label}</span>
                    {isPending && (
                      <CircleNotch
                        size={14}
                        className="ml-auto shrink-0 animate-spin text-[#EA5837]"
                      />
                    )}
                  </Link>
                );
              })}
          </div>
        </div>
      ))}
    </nav>
  );
}

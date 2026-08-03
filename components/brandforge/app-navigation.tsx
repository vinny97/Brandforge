"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  FolderOpen,
  Home,
  Lightbulb,
  LayoutTemplate,
  Megaphone,
  FlaskConical,
  Palette,
  PlugZap,
  UsersRound,
  Zap,
  Sparkles,
  UserRound,
} from "lucide-react";
import { appNavigation } from "@/lib/config/product";

const icons = {
  home: Home,
  autopilot: Zap,
  calendar: CalendarDays,
  posts: FolderOpen,
  brand: Palette,
  settings: PlugZap,
  team: UsersRound,
  ideas: Lightbulb,
  campaigns: Megaphone,
  testing: FlaskConical,
  intelligence: Sparkles,
  inspiration: Sparkles,
  account: UserRound,
  templates: LayoutTemplate,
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
}: {
  mobile?: boolean;
  isInternalTestAdmin?: boolean;
  intelligenceEnabled?: boolean;
  creativeIntelligenceEnabled?: boolean;
}) {
  const pathname = usePathname();
  if (mobile)
    return (
      <nav className="flex gap-1 overflow-x-auto" aria-label="Application">
        {[
          ...appNavigation
            .filter(
              (item) =>
                (intelligenceEnabled || item.icon !== "intelligence") &&
                (creativeIntelligenceEnabled || item.icon !== "inspiration"),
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
        ].map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`shrink-0 rounded-full px-3 py-2 text-xs font-semibold ${isActive(pathname, item.href) ? "bg-[#171716] text-white" : "text-[#64615a]"}`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    );

  return (
    <nav className="mt-7" aria-label="Application">
      {(["main", "business", "settings"] as const).map((section) => (
        <div key={section} className="mb-6">
          <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-[#a19dab]">
            {section === "main"
              ? "Workspace"
              : section === "business"
                ? "Business"
                : "Settings"}
          </p>
          <div className="grid gap-1">
            {[
              ...appNavigation.filter(
                (item) =>
                  (intelligenceEnabled || item.icon !== "intelligence") &&
                  (creativeIntelligenceEnabled || item.icon !== "inspiration"),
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
                  ]
                : []),
            ]
              .filter((item) => item.section === section)
              .map((item) => {
                const Icon = icons[item.icon as keyof typeof icons];
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${active ? "bg-[#181816] text-white shadow-[0_8px_18px_rgba(24,24,22,.14)]" : "text-[#716e66] hover:bg-white hover:text-[#181816]"}`}
                  >
                    {active && (
                      <span className="absolute inset-y-2 -left-5 w-1 rounded-r-full bg-[#ff5c35]" />
                    )}
                    <Icon size={18} strokeWidth={active ? 2.3 : 1.8} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
          </div>
        </div>
      ))}
    </nav>
  );
}

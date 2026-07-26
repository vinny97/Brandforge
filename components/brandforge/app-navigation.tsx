"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  CalendarDays,
  BrainCircuit,
  ChartNoAxesCombined,
  FolderOpen,
  Home,
  Lightbulb,
  Megaphone,
  Palette,
  PlugZap,
  Sparkles,
  UsersRound,
  ScanSearch,
} from "lucide-react";
import { appNavigation } from "@/lib/config/product";

const icons = {
  home: Home,
  calendar: CalendarDays,
  posts: FolderOpen,
  create: Sparkles,
  brand: Palette,
  settings: PlugZap,
  team: UsersRound,
  ideas: Lightbulb,
  campaigns: Megaphone,
  brain: BrainCircuit,
  intelligence: ChartNoAxesCombined,
  websiteIntelligence: ScanSearch,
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
  hasConfirmedBrand,
  brandKnowledgeV2 = false,
  websiteIntelligenceV1 = false,
}: {
  mobile?: boolean;
  hasConfirmedBrand: boolean;
  brandKnowledgeV2?: boolean;
  websiteIntelligenceV1?: boolean;
}) {
  const pathname = usePathname();
  if (mobile)
    return (
      <nav className="flex gap-1 overflow-x-auto" aria-label="Application">
        {appNavigation.slice(0, 5).map((item) => (
          <Link
            key={item.href}
            href={
              item.href === "/app/create" && !hasConfirmedBrand
                ? "/app/onboarding"
                : item.href
            }
            className={`shrink-0 rounded-full px-3 py-2 text-xs font-semibold ${isActive(pathname, item.href) ? "bg-[#171716] text-white" : "text-[#64615a]"}`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    );

  return (
    <nav className="mt-7" aria-label="Application">
      {(["main", "business"] as const).map((section) => (
        <div key={section} className="mb-6">
          <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-[#a19dab]">
            {section === "main" ? "Workspace" : "Business"}
          </p>
          <div className="grid gap-1">
            {appNavigation
              .filter(
                (item) =>
                  item.section === section &&
                  (!("feature" in item) ||
                    (item.feature === "brandKnowledgeV2" && brandKnowledgeV2) ||
                    (item.feature === "websiteIntelligenceV1" &&
                      websiteIntelligenceV1)),
              )
              .map((item) => {
                const Icon = icons[item.icon];
                const active = isActive(pathname, item.href);
                return (
                  <Link
                    key={item.href}
                    href={
                      item.href === "/app/create" && !hasConfirmedBrand
                        ? "/app/onboarding"
                        : item.href
                    }
                    className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${active ? "bg-[#20202a] text-white shadow-[0_8px_18px_rgba(31,29,40,.16)]" : "text-[#74707d] hover:bg-white hover:text-[#201f29]"}`}
                  >
                    {active && (
                      <span className="absolute inset-y-2 -left-5 w-1 rounded-r-full bg-[#c487ff]" />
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

"use client";

import { Bot, Info, Layers3 } from "lucide-react";

export type MobileEditorTab = "LAYERS" | "INFO" | "ASK";

export function MobileEditorTabs({
  active,
  onChange,
}: {
  active: MobileEditorTab | null;
  onChange: (tab: MobileEditorTab | null) => void;
}) {
  const tabs = [
    { id: "LAYERS" as const, label: "Layers", icon: Layers3 },
    { id: "INFO" as const, label: "Info", icon: Info },
    { id: "ASK" as const, label: "Ask", icon: Bot },
  ];
  return (
    <nav
      aria-label="Editor panels"
      className="fixed inset-x-3 bottom-3 z-40 flex rounded-2xl border border-[#dedbd3] bg-white/95 p-1.5 shadow-[0_15px_45px_rgba(24,24,22,.18)] backdrop-blur lg:hidden"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        return (
          <button
            type="button"
            key={tab.id}
            aria-pressed={active === tab.id}
            onClick={() => onChange(active === tab.id ? null : tab.id)}
            className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5c35] ${
              active === tab.id ? "bg-[#171716] text-white" : "text-[#66635c]"
            }`}
          >
            <Icon size={16} />
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}

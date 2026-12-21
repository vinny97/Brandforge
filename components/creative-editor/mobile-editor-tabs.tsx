"use client";

import { ChatTeardropText, Info, Stack } from "@phosphor-icons/react";

export type MobileEditorTab = "LAYERS" | "INFO" | "ASK";

export function MobileEditorTabs({
  active,
  onChange,
}: {
  active: MobileEditorTab | null;
  onChange: (tab: MobileEditorTab | null) => void;
}) {
  const tabs = [
    { id: "LAYERS" as const, label: "Layers", icon: Stack },
    { id: "INFO" as const, label: "Info", icon: Info },
    { id: "ASK" as const, label: "Ask", icon: ChatTeardropText },
  ];
  return (
    <nav
      aria-label="Editor panels"
      className="fixed inset-x-3 bottom-3 z-40 flex gap-1 rounded-2xl border border-[rgba(24,24,27,0.12)] bg-white p-1.5 shadow-lg lg:hidden"
    >
      {tabs.map((tab) => {
        const Icon = tab.icon;
        const isActive = active === tab.id;
        return (
          <button
            type="button"
            key={tab.id}
            aria-pressed={isActive}
            onClick={() => onChange(isActive ? null : tab.id)}
            className={`flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5837] ${
              isActive
                ? "bg-[#18181B] text-white"
                : "text-[#52525B] hover:bg-[#FAF9F7] hover:text-[#18181B]"
            }`}
          >
            <Icon size={17} weight={isActive ? "duotone" : "regular"} />
            {tab.label}
          </button>
        );
      })}
    </nav>
  );
}

"use client";

import { useRef } from "react";
import { Building2 } from "lucide-react";
import { switchWorkspace } from "@/app/actions/workspaces";

export type WorkspaceSwitcherOption = {
  id: string;
  name: string;
  isInternalTest: boolean;
};

export function WorkspaceSwitcher({
  currentWorkspaceId,
  workspaces,
}: {
  currentWorkspaceId?: string;
  workspaces: WorkspaceSwitcherOption[];
}) {
  const formRef = useRef<HTMLFormElement>(null);
  if (!workspaces.length) return null;

  return (
    <form ref={formRef} action={switchWorkspace} className="mt-5">
      <label
        htmlFor="active-workspace"
        className="mb-2 block px-1 text-[10px] font-bold uppercase tracking-[.16em] text-[#8b867d]"
      >
        Active workspace
      </label>
      <div className="relative">
        <Building2
          size={16}
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#7a756d]"
        />
        <select
          id="active-workspace"
          name="workspaceId"
          value={currentWorkspaceId}
          onChange={() => formRef.current?.requestSubmit()}
          className="h-11 w-full appearance-none rounded-xl border border-[#ded9d1] bg-white pl-9 pr-8 text-sm font-semibold text-[#34322e]"
          aria-label="Switch active workspace"
        >
          {workspaces.map((workspace) => (
            <option key={workspace.id} value={workspace.id}>
              {workspace.isInternalTest ? "Test · " : ""}
              {workspace.name}
            </option>
          ))}
        </select>
      </div>
    </form>
  );
}

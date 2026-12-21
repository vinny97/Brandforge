"use client";

import Link from "next/link";
import {
  ArrowClockwise,
  ArrowCounterClockwise,
  ArrowLeft,
  ArrowsOutSimple,
  GitDiff,
  Minus,
  Plus,
} from "@phosphor-icons/react";

import { Button } from "@/components/ui/button";

export function EditorToolbar({
  projectId,
  title,
  versionNumber,
  zoom,
  onZoomOut,
  onZoomIn,
  onFit,
  onReset,
  directManipulation,
  dirty,
  autosave,
  saveState,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  saveEnabled,
  canSave,
  saveBusy,
  onSave,
}: {
  projectId: string;
  title: string;
  versionNumber: number;
  zoom: number;
  onZoomOut: () => void;
  onZoomIn: () => void;
  onFit: () => void;
  onReset: () => void;
  directManipulation: boolean;
  dirty: boolean;
  autosave?: boolean;
  saveState?: "SAVED" | "DIRTY" | "SAVING" | "OFFLINE" | "FAILED" | "CONFLICT";
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  saveEnabled?: boolean;
  canSave?: boolean;
  saveBusy?: boolean;
  onSave?: () => void;
}) {
  const statusText =
    saveState === "SAVING"
      ? "Saving…"
      : saveState === "OFFLINE"
        ? "Offline changes"
        : saveState === "FAILED"
          ? "Save failed"
          : saveState === "CONFLICT"
            ? "Conflict detected"
            : saveState === "DIRTY"
              ? "Unsaved changes"
              : autosave
                ? "Saved"
                : directManipulation
                  ? "Changes stay in this session"
                  : "Structured preview";

  const statusTone =
    saveState === "FAILED" || saveState === "CONFLICT"
      ? "bg-[#DC2626]"
      : saveState === "OFFLINE" || saveState === "DIRTY"
        ? "bg-[#EA5837]"
        : saveState === "SAVING"
          ? "bg-[#D97706]"
          : "bg-[#16A34A]";

  return (
    <header className="flex min-h-14 items-center gap-3 border-b border-[rgba(24,24,27,0.09)] bg-white px-3 sm:px-4">
      <Link
        href={`/app/projects/${projectId}`}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-lg border border-transparent text-[#52525B] transition-colors hover:border-[rgba(24,24,27,0.09)] hover:bg-[#FAF9F7] hover:text-[#18181B] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5837]"
        aria-label="Back to project"
      >
        <ArrowLeft size={18} weight="regular" />
      </Link>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h1 className="truncate text-[15px] font-semibold tracking-[-0.015em] text-[#18181B]">
            {title}
          </h1>
          <span
            className={`hidden items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium sm:inline-flex ${
              directManipulation
                ? dirty
                  ? "border-[#EA5837]/25 bg-[#FFF3EF] text-[#D44828]"
                  : "border-[rgba(24,24,27,0.09)] bg-[#FAF9F7] text-[#52525B]"
                : "border-[rgba(24,24,27,0.09)] bg-[#F3F1EC] text-[#71717A]"
            }`}
          >
            {directManipulation
              ? dirty
                ? "Edited preview"
                : "Editable"
              : "Read-only"}
          </span>
        </div>
        <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#71717A] tabular-nums">
          <span>Version {versionNumber}</span>
          <span aria-hidden="true" className="text-[#D4D4D8]">
            ·
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className={`size-1.5 rounded-full ${statusTone}`}
            />
            <span>{statusText}</span>
          </span>
        </p>
      </div>

      {autosave ? (
        <div
          className="flex items-center gap-0.5 rounded-lg border border-[rgba(24,24,27,0.09)] bg-[#FAF9F7] p-0.5"
          aria-label="Edit history"
        >
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="size-8 rounded-md p-0 text-[#52525B] hover:bg-white hover:text-[#18181B]"
            disabled={!canUndo}
            onClick={onUndo}
            aria-label="Undo"
          >
            <ArrowCounterClockwise size={16} weight="regular" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="size-8 rounded-md p-0 text-[#52525B] hover:bg-white hover:text-[#18181B]"
            disabled={!canRedo}
            onClick={onRedo}
            aria-label="Redo"
          >
            <ArrowClockwise size={16} weight="regular" />
          </Button>
        </div>
      ) : null}

      <div
        className="hidden items-center gap-0.5 rounded-lg border border-[rgba(24,24,27,0.09)] bg-[#FAF9F7] p-0.5 sm:flex"
        aria-label="Canvas zoom controls"
      >
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="size-8 rounded-md p-0 text-[#52525B] hover:bg-white hover:text-[#18181B]"
          onClick={onZoomOut}
          aria-label="Zoom out"
        >
          <Minus size={15} weight="regular" />
        </Button>
        <button
          type="button"
          onClick={onReset}
          className="min-w-14 rounded-md px-2 py-1 text-xs font-medium text-[#18181B] tabular-nums transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5837]"
          aria-label={`Reset zoom. Current zoom ${Math.round(zoom * 100)} percent`}
        >
          {Math.round(zoom * 100)}%
        </button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="size-8 rounded-md p-0 text-[#52525B] hover:bg-white hover:text-[#18181B]"
          onClick={onZoomIn}
          aria-label="Zoom in"
        >
          <Plus size={15} weight="regular" />
        </Button>
        <div
          aria-hidden="true"
          className="mx-0.5 h-4 w-px bg-[rgba(24,24,27,0.09)]"
        />
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="size-8 rounded-md p-0 text-[#52525B] hover:bg-white hover:text-[#18181B]"
          onClick={onFit}
          aria-label="Fit canvas to view"
        >
          <ArrowsOutSimple size={15} weight="regular" />
        </Button>
      </div>

      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled
        className="hidden h-9 rounded-lg px-3 text-xs font-medium text-[#71717A] md:inline-flex"
      >
        <GitDiff size={16} weight="regular" /> Compare
      </Button>

      <Button
        type="button"
        size="sm"
        disabled={!saveEnabled || !canSave || saveBusy}
        onClick={onSave}
        className="h-9 rounded-lg bg-[#EA5837] px-4 text-xs font-semibold text-white hover:bg-[#D44828] disabled:bg-[#18181B]/10 disabled:text-[#71717A] disabled:opacity-100"
      >
        {saveBusy ? "Rendering…" : "Save changes"}
      </Button>
    </header>
  );
}

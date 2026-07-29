"use client";

import Link from "next/link";
import {
  ArrowLeft,
  GitCompareArrows,
  Maximize2,
  Minus,
  Plus,
} from "lucide-react";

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
}) {
  return (
    <header className="flex min-h-16 items-center gap-3 border-b border-[#dedbd3] bg-white px-3 sm:px-4">
      <Link
        href={`/app/projects/${projectId}`}
        className="inline-flex size-11 shrink-0 items-center justify-center rounded-full text-[#514e48] hover:bg-[#f3f1ec] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5c35]"
        aria-label="Back to project"
      >
        <ArrowLeft size={19} />
      </Link>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h1 className="truncate text-sm font-semibold sm:text-base">
            {title}
          </h1>
          <span className="hidden rounded-full bg-[#eef7ef] px-2 py-1 text-[10px] font-bold uppercase tracking-[.08em] text-[#347341] sm:inline">
            {directManipulation
              ? dirty
                ? "Edited preview"
                : "Editable"
              : "Read-only"}
          </span>
        </div>
        <p className="text-[11px] text-[#817e76]">
          Version {versionNumber} ·{" "}
          {directManipulation
            ? "Changes stay in this session"
            : "Structured preview"}
        </p>
      </div>
      <div
        className="hidden items-center rounded-full border border-[#dedbd3] bg-[#faf9f6] p-1 sm:flex"
        aria-label="Canvas zoom controls"
      >
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="size-9 p-0"
          onClick={onZoomOut}
          aria-label="Zoom out"
        >
          <Minus size={16} />
        </Button>
        <button
          type="button"
          onClick={onReset}
          className="min-w-16 rounded-lg px-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ff5c35]"
          aria-label={`Reset zoom. Current zoom ${Math.round(zoom * 100)} percent`}
        >
          {Math.round(zoom * 100)}%
        </button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="size-9 p-0"
          onClick={onZoomIn}
          aria-label="Zoom in"
        >
          <Plus size={16} />
        </Button>
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="size-9 p-0"
          onClick={onFit}
          aria-label="Fit canvas to view"
        >
          <Maximize2 size={15} />
        </Button>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        disabled
        className="hidden md:inline-flex"
      >
        <GitCompareArrows size={16} /> Compare
      </Button>
      <Button type="button" size="sm" disabled>
        Save
      </Button>
    </header>
  );
}

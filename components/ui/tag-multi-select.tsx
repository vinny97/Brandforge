"use client";

import { useCallback, useId, useMemo, useState, type KeyboardEvent } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

function normalizeTag(value: string) {
  return value.replace(/\s+/g, " ").trim();
}

function uniqueTags(values: string[]) {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of values) {
    const tag = normalizeTag(raw);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(tag);
  }
  return result;
}

export function TagMultiSelect({
  id,
  name,
  label,
  defaultTags = [],
  suggestions = [],
  placeholder = "Type and press Enter",
  hint,
  maxTags = 12,
  className,
}: {
  id?: string;
  name: string;
  label?: string;
  defaultTags?: string[];
  /** Optional chips the user can click to add quickly. */
  suggestions?: string[];
  placeholder?: string;
  hint?: string;
  maxTags?: number;
  className?: string;
}) {
  const reactId = useId();
  const inputId = id ?? `${name}-${reactId}`;
  const [tags, setTags] = useState(() => uniqueTags(defaultTags).slice(0, maxTags));
  const [draft, setDraft] = useState("");

  const suggestionPool = useMemo(
    () =>
      uniqueTags(suggestions).filter(
        (item) => !tags.some((tag) => tag.toLowerCase() === item.toLowerCase()),
      ),
    [suggestions, tags],
  );

  const commit = useCallback(
    (raw: string) => {
      const next = uniqueTags([...tags, ...raw.split(/[,;\n]+/)]).slice(0, maxTags);
      setTags(next);
      setDraft("");
    },
    [maxTags, tags],
  );

  const remove = useCallback((index: number) => {
    setTags((current) => current.filter((_, i) => i !== index));
  }, []);

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      if (draft.trim()) commit(draft);
      return;
    }
    if (event.key === "Backspace" && !draft && tags.length) {
      event.preventDefault();
      remove(tags.length - 1);
    }
  };

  return (
    <div className={cn("grid gap-2", className)}>
      {label ? (
        <label htmlFor={inputId} className="text-sm font-semibold text-[#292824]">
          {label}
        </label>
      ) : null}
      <div
        className={cn(
          "min-h-12 w-full rounded-xl border border-[#d9d7d0] bg-white px-3 py-2 shadow-[0_1px_0_rgba(0,0,0,.02)]",
          "focus-within:border-[#171716] focus-within:ring-2 focus-within:ring-[#171716]/10",
        )}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {tags.map((tag, index) => (
            <span
              key={`${tag.toLowerCase()}-${index}`}
              className="inline-flex max-w-full items-center gap-1 rounded-full border border-[#e4e1d9] bg-[#f7f5f0] py-1 pl-2.5 pr-1.5 text-xs font-medium text-[#2a2430] sm:px-2.5"
            >
              <span className="truncate">{tag}</span>
              <button
                type="button"
                onClick={() => remove(index)}
                className="grid size-6 shrink-0 place-items-center rounded-full text-[#74606A] hover:bg-[#ebe7df] hover:text-[#2a2430] sm:size-4"
                aria-label={`Remove ${tag}`}
              >
                <X size={12} strokeWidth={2.5} />
              </button>
            </span>
          ))}
          <div className="flex min-w-[10rem] flex-1 items-center gap-1.5">
            <input
              id={inputId}
              type="text"
              enterKeyHint="done"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={onKeyDown}
              onBlur={() => {
                if (draft.trim()) commit(draft);
              }}
              placeholder={tags.length ? "" : placeholder}
              className="min-w-0 flex-1 border-0 bg-transparent py-1 text-base text-[#171716] outline-none placeholder:text-[#9a978f] sm:text-[15px]"
              autoComplete="off"
            />
            {draft.trim().length > 0 ? (
              <button
                type="button"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => commit(draft)}
                disabled={tags.length >= maxTags}
                className="shrink-0 rounded-full bg-[#171716] px-3 py-1 text-xs font-semibold text-white disabled:opacity-40"
              >
                Add
              </button>
            ) : null}
          </div>
        </div>
      </div>
      {/* Server actions read this as a newline-separated list. */}
      <input type="hidden" name={name} value={tags.join("\n")} />
      {suggestionPool.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {suggestionPool.slice(0, 8).map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => commit(item)}
              disabled={tags.length >= maxTags}
              className="rounded-full border border-dashed border-[#d9d7d0] bg-white px-2.5 py-1 text-xs font-medium text-[#5c574f] transition hover:border-[#b8a4c9] hover:bg-[#faf7fc] hover:text-[#2a2430] disabled:opacity-40"
            >
              + {item}
            </button>
          ))}
        </div>
      ) : null}
      {hint ? <p className="text-xs leading-5 text-[#74606A]">{hint}</p> : null}
    </div>
  );
}

"use client";

import { useState } from "react";

const PRESETS = [
  [3, "Light", "Recommended for most businesses"],
  [5, "Growth", "Stay consistently visible"],
  [7, "Daily", "Maximum visibility"],
] as const;

export function CadenceSelector({
  defaultPostsPerWeek,
}: {
  defaultPostsPerWeek: number;
}) {
  const isPreset = [3, 5, 7].includes(defaultPostsPerWeek);
  const [preset, setPreset] = useState<string>(
    isPreset ? String(defaultPostsPerWeek) : "",
  );
  const [custom, setCustom] = useState<string>(
    !isPreset && defaultPostsPerWeek >= 1 && defaultPostsPerWeek <= 7
      ? String(defaultPostsPerWeek)
      : "",
  );

  const selectedValue = custom || preset;

  return (
    <>
      <input type="hidden" name="postsPerWeek" value={selectedValue} />
      {PRESETS.map(([value, title, detail]) => {
        const checked = preset === String(value) && !custom;
        return (
          <label
            key={String(value)}
            className="flex cursor-pointer items-center justify-between rounded-2xl border border-[#ded9e1] p-5 has-[:checked]:border-[#ff5c35] has-[:checked]:bg-[#fff7f4]"
          >
            <span>
              <strong className="block text-lg">{title}</strong>
              <span className="mt-1 block text-sm text-[#6c6962]">
                {detail}
              </span>
            </span>
            <span className="text-right">
              <input
                className="accent-[#ff5c35]"
                type="radio"
                name="cadencePreset"
                value={String(value)}
                checked={checked}
                onChange={() => {
                  setPreset(String(value));
                  setCustom("");
                }}
              />
              <span className="ml-2 text-sm font-semibold">
                {value} posts/week
              </span>
            </span>
          </label>
        );
      })}
      <label
        className={`flex cursor-pointer items-center justify-between rounded-2xl border p-5 ${
          custom
            ? "border-[#ff5c35] bg-[#fff7f4]"
            : "border-[#ded9e1]"
        }`}
      >
        <span>
          <strong className="block text-lg">Custom</strong>
          <span className="mt-1 block text-sm text-[#6c6962]">
            Choose the pace that fits your business.
          </span>
        </span>
        <select
          aria-label="Custom posts per week"
          value={custom}
          onChange={(event) => {
            const next = event.target.value;
            setCustom(next);
            if (next) setPreset("");
          }}
          className="h-10 rounded-lg border border-[#d9d4df] bg-white px-3"
        >
          <option value="">Choose</option>
          {[1, 2, 3, 4, 5, 6, 7].map((count) => (
            <option key={count} value={count}>
              {count} posts/week
            </option>
          ))}
        </select>
      </label>
    </>
  );
}

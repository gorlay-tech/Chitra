"use client";

import type { SceneResolution } from "@/lib/types";

export function ResolutionToggle({
  value,
  onChange,
  compact = false,
}: {
  value: SceneResolution;
  onChange: (value: SceneResolution) => void;
  compact?: boolean;
}) {
  return (
    <div className="inline-flex rounded-lg border border-white/15 bg-zinc-900 p-0.5">
      <button
        type="button"
        className={`rounded-md px-2 py-1 text-left ${
          value === "480p" ? "bg-amber-300 text-black" : "text-zinc-300 hover:text-white"
        }`}
        onClick={() => onChange("480p")}
      >
        <span className="block text-xs font-semibold">Draft 480p</span>
        {compact ? null : (
          <span className="block text-[10px] opacity-80">Fast · 2 credits/sec</span>
        )}
      </button>
      <button
        type="button"
        className={`rounded-md px-2 py-1 text-left ${
          value === "1080p" ? "bg-amber-300 text-black" : "text-zinc-300 hover:text-white"
        }`}
        onClick={() => onChange("1080p")}
      >
        <span className="block text-xs font-semibold">Final 1080p</span>
        {compact ? null : (
          <span className="block text-[10px] opacity-80">Cinema · 8 credits/sec</span>
        )}
      </button>
    </div>
  );
}

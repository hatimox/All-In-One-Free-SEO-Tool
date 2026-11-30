"use client";

import { useTransition } from "react";
import { Crosshair, GraduationCap, Zap } from "lucide-react";
import { setUiMode } from "@/app/settings/ui-actions";
import type { UiMode } from "@/ext/ui/focus-nav"; // ext: focus

export function ModeToggle({ mode }: { mode: UiMode }) {
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-card/60 p-0.5 backdrop-blur">
      {/* ext: focus */}
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(() => setUiMode("focus"))}
        className={
          mode === "focus"
            ? "inline-flex items-center gap-1 rounded-md bg-sky-500/15 px-2 py-1 text-[11px] font-medium text-sky-300 ring-1 ring-inset ring-sky-500/30"
            : "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:bg-white/5 hover:text-foreground"
        }
        title="Focus mode — keyword research and the core tools only"
      >
        <Crosshair className="size-3" />
        Focus
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(() => setUiMode("guided"))}
        className={
          mode === "guided"
            ? "inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-1 text-[11px] font-medium text-emerald-300 ring-1 ring-inset ring-emerald-500/30"
            : "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:bg-white/5 hover:text-foreground"
        }
        title="Guided mode — explanations and beginner cues"
      >
        <GraduationCap className="size-3" />
        Guided
      </button>
      <button
        type="button"
        disabled={pending}
        onClick={() => startTransition(() => setUiMode("pro"))}
        className={
          mode === "pro"
            ? "inline-flex items-center gap-1 rounded-md bg-violet-500/15 px-2 py-1 text-[11px] font-medium text-violet-300 ring-1 ring-inset ring-violet-500/30"
            : "inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-muted-foreground hover:bg-white/5 hover:text-foreground"
        }
        title="Pro mode — dense data, no hand-holding"
      >
        <Zap className="size-3" />
        Pro
      </button>
    </div>
  );
}

"use client";

import { useCallback, useState } from "react";
import type { GameState } from "@/lib/types";
import { shareText } from "@/lib/stats";
import { track } from "@/lib/analytics";

/**
 * "Copy result", or "Share" on a phone — the emoji card that makes a daily puzzle spreadable.
 *
 * Two things it deliberately does not do:
 *   - It never names a car, so a posted result cannot spoil the day's grid.
 *   - It uses no `alert()` or `confirm()`. On the (rare) clipboard failure it
 *     reveals the text in a pre-selected textarea instead, so there is always
 *     a way to get the card out by hand.
 *
 * The phone's own share menu is used only on touch devices. `navigator.share`
 * also exists in desktop Chrome on Windows, where copying is what people want.
 */
const canShare = () =>
  typeof navigator.share === "function" && window.matchMedia("(pointer: coarse)").matches;

export default function ShareResult({ state }: { state: GameState }) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  // Safe on first render: the game is loaded with ssr: false.
  const [phone] = useState(canShare);
  const text = shareText(state);

  const handleShare = useCallback(async () => {
    track("result_shared", { date: state.date });

    if (phone) {
      try {
        // The link is already in the text; passing `url` too would post it twice.
        await navigator.share({ text });
        return;
      } catch (error) {
        // Closing the menu is a choice, not a failure. Anything else falls back to copying.
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      track("result_copied", { date: state.date });
      setStatus("copied");
      window.setTimeout(() => setStatus("idle"), 2200);
    } catch {
      track("copy_fallback", { date: state.date });
      setStatus("manual");
    }
  }, [text, state.date, phone]);

  return (
    <div className="flex w-full flex-col items-center gap-2">
      <button onClick={handleShare} className="btn-hazard px-5 py-2 text-sm">
        {status === "copied" ? "Copied!" : phone ? "Share" : "Copy result"}
      </button>

      {status === "manual" && (
        <textarea
          readOnly
          rows={7}
          value={text}
          onFocus={(e) => e.currentTarget.select()}
          autoFocus
          aria-label="Your result — select and copy"
          className="w-full max-w-xs rounded-lg border border-asphalt-600 bg-asphalt-900 p-2 text-center font-mono text-xs text-ink"
        />
      )}
    </div>
  );
}

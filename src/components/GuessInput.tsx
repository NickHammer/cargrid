"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { searchNameplates, nameplateLabel } from "@/lib/cars";
import type { Nameplate } from "@/lib/types";

interface Props {
  onSelect: (nameplate: Nameplate) => void;
  /** Nameplate keys already on the board — a nameplate is used up whole. */
  usedNameplates: ReadonlySet<string>;
}

export default function GuessInput({ onSelect, usedNameplates }: Props) {
  const [query, setQuery] = useState("");
  const [highlighted, setHighlighted] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const results = useMemo(
    () => searchNameplates(query, usedNameplates),
    [query, usedNameplates]
  );

  // A stale index can outlive the list it pointed into — clamp at use.
  const activeIndex = Math.min(highlighted, Math.max(results.length - 1, 0));

  // The list scrolls inside itself, so the highlighted row can sit outside the
  // visible part of it. Without this, ArrowDown walks on invisibly and the
  // selection appears stuck on the last row the player can see.
  useEffect(() => {
    listRef.current?.children[activeIndex]?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, results]);

  // Clearing the box closes the list, which would otherwise cover the message
  // saying why the guess was wrong.
  function choose(np: Nameplate) {
    setQuery("");
    setHighlighted(0);
    onSelect(np);
  }

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlighted(Math.min(activeIndex + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlighted(Math.max(activeIndex - 1, 0));
    } else if (e.key === "Enter" && results[activeIndex]) {
      choose(results[activeIndex]);
    }
  }

  return (
    // The list floats over whatever is below the input instead of taking up room
    // in the modal, so the modal keeps one size and place while the results
    // change on every keystroke. `.guess-list` caps its height to what is left
    // of the window, so it scrolls inside itself rather than leaving the screen.
    <div className="relative w-full shrink-0">
      <input
        autoFocus
        type="text"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setHighlighted(0);
        }}
        onKeyDown={handleKey}
        placeholder="Search make and model…"
        className="w-full shrink-0 rounded-lg border border-gray-600 bg-gray-800 px-4 py-3 text-white placeholder-gray-500 outline-none focus:border-amber-500 focus:ring-1 focus:ring-amber-500"
      />
      {results.length > 0 && (
        <ul
          ref={listRef}
          // Keeps the cursor in the search box when a row is clicked.
          onMouseDown={(e) => e.preventDefault()}
          className="guess-list absolute inset-x-0 top-full z-10 mt-1 overflow-y-auto overscroll-contain rounded-lg border border-gray-600 bg-gray-900 shadow-xl"
        >
          {results.map((np, i) => (
            <li
              key={np.key}
              onClick={() => choose(np)}
              className={`cursor-pointer px-4 py-2.5 text-sm transition-colors ${
                i === activeIndex
                  ? "bg-amber-500 text-gray-950"
                  : "text-gray-200 hover:bg-gray-700"
              }`}
            >
              {nameplateLabel(np)}
            </li>
          ))}
        </ul>
      )}
      {query.length >= 2 && results.length === 0 && (
        <p className="absolute inset-x-0 top-full mt-2 bg-[var(--paper)] text-sm text-gray-500">No matching cars found.</p>
      )}
    </div>
  );
}

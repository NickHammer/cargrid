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

  function handleKey(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlighted(Math.min(activeIndex + 1, results.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlighted(Math.max(activeIndex - 1, 0));
    } else if (e.key === "Enter" && results[activeIndex]) {
      onSelect(results[activeIndex]);
    }
  }

  return (
    // A column rather than a positioned dropdown. The list used to be
    // `absolute`, which took it out of the modal's flow and let it run off the
    // bottom of the window — worse while the "try another car" notice was up,
    // because that pushed the input down and took the list with it. In flow,
    // the list gets whatever height the panel has left and scrolls inside
    // itself, so nothing can leave the screen and the notice appearing just
    // shortens the list instead of moving it.
    <div className="flex min-h-0 w-full flex-1 flex-col">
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
          className="mt-1 min-h-0 flex-1 overflow-y-auto overscroll-contain rounded-lg border border-gray-600 bg-gray-900 shadow-xl"
        >
          {results.map((np, i) => (
            <li
              key={np.key}
              onClick={() => onSelect(np)}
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
        <p className="mt-2 shrink-0 text-sm text-gray-500">No matching cars found.</p>
      )}
    </div>
  );
}

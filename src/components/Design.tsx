"use client";

import { useEffect, useSyncExternalStore } from "react";
import Link from "next/link";
import "./designs.css";

const designs = { sheet: "Contact Sheet", pit: "Pit Lane", tower: "Timing Tower", original: "Original" };
export type Design = keyof typeof designs;
const preference = "cargrid-design";

function readDesign(): Design {
  try {
    const value = new URLSearchParams(location.search).get("design") ?? localStorage.getItem(preference);
    if (value && Object.hasOwn(designs, value)) return value as Design;
  } catch {}
  return "sheet";
}

function subscribe(update: () => void) {
  window.addEventListener(preference, update);
  window.addEventListener("popstate", update);
  window.addEventListener("storage", update);
  return () => {
    window.removeEventListener(preference, update);
    window.removeEventListener("popstate", update);
    window.removeEventListener("storage", update);
  };
}

export function useDesign() {
  const design = useSyncExternalStore(subscribe, readDesign, (): Design => "sheet");
  useEffect(() => {
    // Carry a direct preview URL through ordinary internal links.
    if (readDesign() === design && new URLSearchParams(location.search).has("design")) {
      try { localStorage.setItem(preference, design); } catch {}
    }
  }, [design]);
  return design;
}

export function DesignPicker({ design }: { design: Design }) {
  return <select aria-label="Preview design" className="design-choice" value={design} onChange={e => {
    const url = new URL(location.href);
    url.searchParams.set("design", e.target.value);
    history.replaceState(history.state, "", url);
    window.dispatchEvent(new Event(preference));
  }}>
    {Object.entries(designs).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
  </select>;
}

export function Directory({ children }: { children: React.ReactNode }) {
  const design = useDesign();
  if (design === "original") return children;
  return <div data-design={design} className="lab directory">
    <header className="mast">
      <Link className="wordmark" href="/" aria-label="CarGrid home">Car<span>Grid</span></Link>
      <DesignPicker design={design} />
    </header>
    {children}
  </div>;
}

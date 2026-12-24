"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { allNameplates, getCarById } from "@/lib/cars";
import { allGrids } from "@/lib/grids";
import { collectModels } from "@/lib/activity";
import { localDateString } from "@/lib/date";
import { peekGameState } from "@/lib/storage";
import type { Car, GameState } from "@/lib/types";
import { solvedCount } from "@/lib/game";
import HowToPlay from "./HowToPlay";
import ShareResult from "./ShareResult";

const designs = { sheet: "Contact Sheet", pit: "Pit Lane", tower: "Timing Tower", original: "Original" };
export type Design = keyof typeof designs;
const preference = "cargrid-design";
export function initialDesign(): Design {
  try {
    const value = new URLSearchParams(location.search).get("design") ?? localStorage.getItem(preference);
    if (value && Object.hasOwn(designs, value)) return value as Design;
  } catch {}
  return "sheet";
}

export function DesignPicker({ design, change }: { design: Design; change: (value: Design) => void }) {
  return <select aria-label="Preview design" className="design-choice" value={design} onChange={e => {
    const value = e.target.value as Design;
    change(value);
    try { localStorage.setItem(preference, value); } catch {}
    const url = new URL(location.href);
    url.searchParams.set("design", value);
    history.replaceState(history.state, "", url);
  }}>
    {Object.entries(designs).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
  </select>;
}

function* savedBoards(current: GameState) {
  const today = localDateString();
  for (const grid of allGrids) {
    if (grid.date > today) break;
    yield peekGameState(grid.date, grid.id);
  }
  yield current;
}

function Garage({ state }: { state: GameState }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [cars, setCars] = useState<[string, Car][]>([]);
  const [query, setQuery] = useState("");
  const filtered = cars.filter(([name]) => name.toLowerCase().includes(query.trim().toLowerCase()));
  return <>
    <button className="garage-link" onClick={() => {
      setCars(collectModels(savedBoards(state), getCarById));
      setQuery("");
      dialog.current?.showModal();
    }}>
      <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M2 21V7l10-5 10 5v14M6 21V10h12v11M6 14h12M6 18h12"/></svg>
      My garage
    </button>
    <dialog className="garage" ref={dialog} aria-labelledby="garage-title">
      <button className="float-right px-3 text-2xl" aria-label="Close garage" onClick={() => dialog.current?.close()}>×</button>
      <h2 className="font-display text-2xl" id="garage-title">My garage</h2>
      <p className="my-2 text-sm">{cars.length} / {allNameplates.length.toLocaleString("en-US")} models collected on this browser</p>
      {cars.length === 0 ? <p>Solve a square on a daily or archive grid to park your first car here.</p> :
        <input type="search" aria-label="Search your garage" value={query} placeholder="Filter by make or model" onChange={e => setQuery(e.target.value)} />}
      {cars.length > 0 && filtered.length === 0 && <p>No matching cars.</p>}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {filtered.map(([name, car]) => <figure key={name}>
          {car.image_url && <Image src={car.image_url} width={640} height={420} className="aspect-[3/2] w-full object-cover" alt="" />}
          <figcaption className="mt-1 text-sm font-semibold">{name}</figcaption>
        </figure>)}
      </div>
    </dialog>
  </>;
}

export function Masthead({ state, design, change }: { state: GameState; design: Design; change: (d: Design) => void }) {
  return <header className="mast">
    <h1>Car<span>Grid</span></h1>
    <Garage state={state} />
    <HowToPlay />
    <DesignPicker design={design} change={change} />
  </header>;
}

function Week({ played }: { played: boolean }) {
  const today = localDateString();
  const monday = new Date(today + "T12:00:00");
  monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
  const days = Array.from("MTWTFSS", (letter, i) => {
    const day = new Date(monday);
    day.setDate(day.getDate() + i);
    const date = localDateString(day);
    let active = date === today && played;
    try { active ||= !!localStorage.getItem("cargrid-played-" + date); } catch {}
    return <span key={date} className={active ? "played" : ""} aria-current={date === today ? "date" : undefined}
      aria-label={date + (active ? ", played" : "")} title={date}>{letter}</span>;
  });
  return <div className="week"><b>This week</b><div>{days}</div></div>;
}

// Side elevation drawn for the edition masthead.
function Coupe() {
  return <svg className="coupe" aria-hidden="true" viewBox="0 0 320 102" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
    <path d="M1 94h318M4 86h36m49 0h142m48 0h38" opacity=".45"/>
    <path fill="currentColor" d="M10 72l4-16 9-7 48-11 46-21q12-6 46-5l29 2q15 1 59 28l40 8 13 9 6 15-4 4-27 3a25 25 0 0 0-49 0H89a25 25 0 0 0-49 0l-29-5z"/>
    <g fill="var(--paper)" stroke="none"><path d="M87 39l35-18q8-4 31-4l-7 22zm67 0 6-22 27 2q13 0 48 22zM17 56l30-5-10 7-22 2zm263-5 15 5 6 6-17-3z"/></g>
    <path stroke="var(--paper)" d="M96 73h129m-81-29-3 25 63 1 10-25M100 48h124m-75 5h12m-51 1-9 9m17-9-9 9m17-9-9 9" strokeWidth="1"/>
    {[65,255].map(x => <g key={x} transform={`translate(${x} 74)`}>
      <circle r="20" strokeWidth="5"/><circle r="14"/><circle r="4" fill="currentColor"/>
      {[0,36,72,108,144].map(a => <path key={a} transform={`rotate(${a})`} d="M0-14V14"/>)}
    </g>)}
  </svg>;
}

export function ScoreRail({ state, archive, finished, stats, played }: {
  state: GameState; archive: boolean; finished: boolean; stats: () => void; played: boolean;
}) {
  const solved = solvedCount(state);
  const issue = allGrids.findIndex(g => g.id === state.gridId) + 1;
  const date = new Date(state.date + "T12:00:00").toLocaleDateString("en-US", {month:"short", day:"numeric", year:"numeric"});
  return <aside className="score-rail">
    <div className="edition"><span>№ {String(issue).padStart(3, "0")}</span>{date}</div>
    <div className="rail-heading">
    <h2>{archive ? "Archive" : "Daily Grid"}<em>.</em></h2>
    <Coupe />
    <div className="score-pair" role="status">
      <div><strong>{solved}<small>/9</small></strong> Solved</div>
      <div><strong>{9-state.guessesUsed}</strong> Guesses left</div>
    </div>
    </div>
    <div className="attempts" aria-label={state.guessesUsed + " guesses used"}>
      {Array.from({length:9}, (_,i) => <span key={i} className={i < state.guessesUsed ? "spent" : ""}>{i+1}</span>)}
    </div>
    {finished ? <div className="finish">
      <ShareResult state={state} />
      <button onClick={stats}>Stats</button>
      {archive ? <Link href="/">Play today’s grid →</Link> : <p>Next grid at midnight</p>}
    </div> : <p className="instruction">Pick a square. Name a car that fits both clues.</p>}
    <Week played={played} />
  </aside>;
}

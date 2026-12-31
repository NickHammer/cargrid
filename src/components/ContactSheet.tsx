"use client";

import { useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { allNameplates, getCarById } from "@/lib/cars";
import { allGrids, getGridForDate } from "@/lib/grids";
import { collectModels } from "@/lib/activity";
import { localDateString, formatDisplayDate, weekDates } from "@/lib/date";
import { peekGameState } from "@/lib/storage";
import type { Car, GameState } from "@/lib/types";
import { extraCount, solvedCount, type Phase } from "@/lib/game";
import { nicheTotal, MAX_NICHE } from "@/lib/niche";
import HowToPlay from "./HowToPlay";
import ThemeToggle from "./ThemeToggle";
import ShareResult from "./ShareResult";

import { useDailyRollover } from "@/lib/useDailyRollover";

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

export function Masthead({ state }: { state: GameState }) {
  return <header className="mast">
    <h1>Car<span>Grid</span></h1>
    <Garage state={state} />
    <HowToPlay />
    <ThemeToggle />
  </header>;
}

function Week({ played, board }: { played: boolean; board: string }) {
  const [today, setToday] = useState(localDateString);
  useDailyRollover(today, setToday);
  const days = weekDates(today).map((date, i) => {
    const day = new Date(date + "T12:00:00").toLocaleDateString("en-US", { weekday: "long" });
    const letter = "MTWTFSS"[i];
    let active = date === today && played && board === today;
    try { active ||= !!localStorage.getItem("cargrid-played-" + date); } catch {}
    const available = date <= today && getGridForDate(date);
    const label = day + ", " + formatDisplayDate(date) + (active ? ", played" : "");
    const props = {
      className: active ? "played" : "",
      title: label,
      "aria-label": label,
      "aria-current": date === board ? "page" as const : undefined,
    };
    if (available && date !== board) {
      return <Link key={date} {...props} href={date === today ? "/" : "/archive/" + date}>{letter}</Link>;
    }
    return <span key={date} {...props} aria-disabled={!available}>{letter}</span>;
  });
  return <nav className="week" aria-label="This week's grids"><b>This week</b><div>{days}</div></nav>;
}

// Shared canvas and ground line keep the wheels aligned between editions.
function EditionCar({ archive }: { archive: boolean }) {
  return <svg className="edition-car" aria-hidden="true" viewBox="0 0 320 102" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round">
    <path d="M1 96h318M12 89h23m55 0h130m53 0h31" opacity=".4"/>
    {archive ? <Suv /> : <Coupe />}
  </svg>;
}

function Suv() {
  return <>
    {/* Roof rails, rear-mounted spare and a short, upright hood. */}
    <path d="M49 11V5h128v6M78 5v6m70-6v6" strokeWidth="3"/>
    <rect x="9" y="27" width="14" height="37" rx="4" fill="currentColor"/>
    <path fill="currentColor" d="M17 68v-7h5V33l5-20q1-3 6-3h151q7 0 11 5l23 20 71 5q8 1 8 8v13h9v9l-33 3-9-21h-36l-10 21H95L85 52H49L39 73Z"/>
    <g fill="var(--paper)" stroke="none">
      <path d="M33 16h51v22H30zm58 0h48v22H91zm55 0h36l24 22h-60z"/>
      <path d="M22 42h7v11h-7zm265 3h11v9h-11zM99 46h11v3H99zm52 0h11v3h-11z"/>
    </g>
    <path stroke="var(--paper)" strokeWidth="1.3" d="M32 41h255M90 42l10 25h102V42m-60 0v25M99 70h116m-174 0 7-20h38l9 20m125 0 7-20h38l8 20"/>
    <rect x="196" y="30" width="12" height="9" rx="2" fill="currentColor"/>
    {[67,246].map(x => <g key={x} transform={`translate(${x} 74)`}>
      <circle r="17.5" strokeWidth="9"/>
      <circle r="10" strokeWidth="2"/>
      <circle r="4" fill="currentColor"/>
      {[0,60,120].map(a => <path key={a} transform={`rotate(${a})`} d="M0-10V10" strokeWidth="3"/>)}
    </g>)}
  </>;
}

function Coupe() {
  return <>
    {/* Kicked-up tail, fastback roof and a long bonnet sloping to the right. */}
    <path fill="currentColor" d="M12 65V40l-5-7h20l5 5 58-23Q99 11 124 11h12q12 0 24 7l38 24q55 1 88 11l19 9 4 9-4 5 6 3h-40a26 26 0 1 0-51 0H87a26 26 0 1 0-51 0L9 72v-6Z"/>
    <g fill="var(--paper)" stroke="none">
      <path d="M58 39l34-18q5-3 13-3l-6 22zm49 1 6-23h22q11 0 21 7l28 18z"/>
      <path d="M12 44h10v9H12zm0 13h18v2H12zm264-4 13 2 15 8-17-2zm9 16h24v3h-24z"/>
    </g>
    <path stroke="var(--paper)" d="M98 44q-4 12 3 28h72q6-5 5-26M92 76h122M104 49h13M87 45l129 2m-20 7-5 9m11-9-5 9m11-9-5 9" strokeWidth="1.4"/>
    <path fill="currentColor" d="M175 42l-7-7q-1-3 8-2l3 9z"/>
    {[61.5,245.5].map(x => <g key={x} transform={`translate(${x} 74)`}>
      <circle r="20" strokeWidth="5"/><circle r="14"/><circle r="4" fill="currentColor"/>
      {[0,36,72,108,144].map(a => <path key={a} transform={`rotate(${a})`} d="M0-14V14"/>)}
    </g>)}
  </>;
}

export function ScoreRail({ state, archive, phase, stats, played, keepGoing, showAnswers }: {
  state: GameState; archive: boolean; phase: Phase; stats: () => void; played: boolean;
  keepGoing: () => void; showAnswers: () => void;
}) {
  const solved = solvedCount(state);
  const extra = extraCount(state);
  const issue = allGrids.findIndex(g => g.id === state.gridId) + 1;
  const date = new Date(state.date + "T12:00:00").toLocaleDateString("en-US", {month:"short", day:"numeric", year:"numeric"});
  return <aside className="score-rail">
    <div className="edition"><span>№ {String(issue).padStart(3, "0")}</span>{date}</div>
    <div className="rail-heading">
    <h2>{archive ? "Archive" : "Daily Grid"}<em>.</em></h2>
    <EditionCar archive={archive} />
    <div className="score-pair" role="status">
      <div><strong>{solved}<small>/9</small></strong> Solved</div>
      <div><strong>{nicheTotal(state, getCarById)}<small>/{MAX_NICHE}</small></strong> Niche</div>
      <div><strong>{9-state.guessesUsed}</strong> Guesses left</div>
    </div>
    </div>
    {phase !== "playing" ? <div className="finish">
      {phase === "choice" && <div className="after">
        <span>Score locked at {solved}/9. Keep going?</span>
        <button className="btn-hazard" onClick={keepGoing}>Keep going</button>
        <button onClick={showAnswers}>Show answers</button>
      </div>}
      {phase === "extra" && <div className="after">
        <span>Score locked at {solved}/9. Guesses are free.</span></div>}
      {phase === "done" && extra > 0 && <div className="after"><span>Score {solved}/9, plus {extra} found after.</span></div>}
      <ShareResult state={state} />
      {phase === "extra" && <button onClick={showAnswers}>Show answers</button>}
      <button onClick={stats}>Stats</button>
      {phase === "done" && (archive ? <Link href="/">Play today’s grid →</Link> : <p>Next grid at midnight</p>)}
    </div> : <p className="instruction">Pick a square. Name a car that fits both clues.</p>}
    <Week played={played} board={state.date} />
  </aside>;
}

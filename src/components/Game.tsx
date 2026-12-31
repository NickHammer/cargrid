"use client";

import { useState, useMemo, useCallback, useEffect, useRef } from "react";
import Link from "next/link";
import SiteFooter from "@/components/SiteFooter";
import ShareResult from "@/components/ShareResult";
import Grid from "./Grid";
import GuessInput from "./GuessInput";
import type { GameState, Nameplate } from "@/lib/types";
import {
  applyGuess,
  boardPhase,
  extraCount,
  isValidAnswer,
  isGameOver,
  resolveAnswer,
  usedNameplateKeys,
  solvedCount,
  accuracyPercent,
  MAX_GUESSES,
} from "@/lib/game";
import { allCars, getCarById } from "@/lib/cars";
import { nameplateKey } from "@/lib/nameplates.mjs";
import { MAX_NICHE, nicheTier, nicheTotal, rarestFind } from "@/lib/niche";
import { getGridForDate } from "@/lib/grids";
import { loadGameState, saveGameState } from "@/lib/storage";
import { loadStats } from "@/lib/stats";
import { localDateString, formatDisplayDate } from "@/lib/date";
import { track } from "@/lib/analytics";
import { useDailyRollover } from "@/lib/useDailyRollover";
import { Masthead, ScoreRail } from "./ContactSheet";
import { explainMiss, recordPlay } from "@/lib/activity";

const design = "sheet";

interface Props {
  /** Omitted for today's puzzle; set by the archive routes. */
  date?: string;
  /** Archive plays get a way back to today. */
  isArchive?: boolean;
}

export default function Game({ date: dateProp, isArchive = false }: Props) {
  // This component is loaded with ssr:false, so localStorage and the local
  // clock are both available on first render — no mount effect needed.
  const [date, setDate] = useState(() => dateProp ?? localDateString());

  const [played, setPlayed] = useState("");
  const [statsDate, setStatsDate] = useState("");
  const [miss, setMiss] = useState("");
  const [pendingDate, setPendingDate] = useState<string | null>(null);
  const isFuture = date > localDateString();
  const grid = useMemo(() => (isFuture ? null : getGridForDate(date)), [date, isFuture]);

  const [state, setState] = useState<GameState | null>(() =>
    grid ? loadGameState(date, grid.id) : null
  );
  const [selectedCell, setSelectedCell] = useState<{ row: number; col: number } | null>(null);
  const [lastResult, setLastResult] = useState<"correct" | "incorrect" | null>(null);

  // "Not quite — try another car" used to sit there until the player picked a
  // different square, and while it was up it pushed the guess input down and
  // took the results list with it, off the bottom of the window. It says one
  // thing and has said it within a few seconds.
  // `guessesUsed` is in the deps, not decoration: two wrong guesses in a row
  // leave `lastResult` on "incorrect" the whole time, so without a value that
  // actually changes the effect would not re-run and the second notice would
  // inherit whatever was left of the first one's 3.5s.
  const guessesUsed = (state?.guessesUsed ?? 0) + (state?.extraGuesses ?? 0);
  useEffect(() => {
    if (lastResult !== "incorrect") return;
    const t = setTimeout(() => setLastResult(null), 3500);
    return () => clearTimeout(t);
  }, [lastResult, guessesUsed]);

  // Nameplate keys, not car ids: a nameplate is used up whole, so guessing
  // "Honda Civic" takes all eleven Civics off the board rather than leaving ten
  // of them to fill a second cell.
  const usedNameplates = useMemo(
    () => (state ? usedNameplateKeys(state, getCarById) : new Set<string>()),
    [state]
  );

  const gameOver = !!state && isGameOver(state);
  const phase = state ? boardPhase(state) : "playing";
  const guessing = phase === "playing" || phase === "extra";

  const showResults = gameOver && statsDate === date;
  function closeResults() {
    setStatsDate("");
  }

  // One example answer per empty cell, so a 6/9 tells you what you missed. Only
  // once the board is done: it would spoil the squares of a player who keeps going.
  const reveals = useMemo(() => {
    if (!grid || phase !== "done") return undefined;
    // Tracked by nameplate so the reveal cannot name one car twice — the board
    // it is describing could not have been filled that way either.
    const taken = new Set(usedNameplates);
    return grid.rows.flatMap((row, r) =>
      grid.columns.map((colParam, c) => {
        if (state?.cells[3*r+c].carId) return null;
        const hit = allCars.find(
          (car) => !taken.has(nameplateKey(car)) && isValidAnswer(car, row, colParam)
        );
        if (!hit) return null;
        taken.add(nameplateKey(hit));
        return nameplateKey(hit);
      })
    );
  }, [grid, phase, usedNameplates, state]);

  /** Move the board to another date, loading whatever is saved for it. */
  const switchToDate = useCallback((next: string) => {
    const nextGrid = getGridForDate(next);
    setDate(next);
    setState(nextGrid ? loadGameState(next, nextGrid.id) : null);
    setSelectedCell(null);
    setLastResult(null);
    setPendingDate(null);
  }, []);

  // At local midnight: swap straight to the new grid if this one is finished or
  // untouched, but never yank the board away from a game in progress — show a
  // banner and let the player decide.
  const handleNewDay = useCallback(
    (next: string) => {
      const inProgress = !!state && state.guessesUsed > 0 && guessing;
      if (inProgress) {
        setPendingDate(next);
        track("rollover_prompted", { from: date, to: next });
      } else {
        switchToDate(next);
      }
    },
    [state, guessing, switchToDate, date]
  );

  // Archive routes are pinned to their date and must not roll over.
  useDailyRollover(date, handleNewDay, !dateProp);

  // One per board so completion rate has a denominator. Keyed on the date so a
  // midnight rollover counts as opening a new grid, not a re-render.
  const opened = useRef<string | null>(null);
  useEffect(() => {
    if (!grid || opened.current === date) return;
    opened.current = date;
    track(isArchive ? "archive_opened" : "grid_opened", {
      date,
      resumed: (state?.guessesUsed ?? 0) > 0,
    });
  }, [date, grid, isArchive, state]);

  // All-time stats, derived from the finished boards already in localStorage.
  // Only read once the board is over, because that is the only place they are
  // shown — and reading on every render would scan storage nine times a game.
  // `date` is in the deps on purpose, though loadStats() does not read it:
  // finishing one archive board and then opening another already-finished one
  // leaves `gameOver` true the whole time, and without `date` the panel would
  // still be showing the stats from before the first board was counted.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const stats = useMemo(() => (gameOver ? loadStats() : null), [gameOver, date]);

  const keepGoing = useCallback(() => {
    if (!state) return;
    const next = { ...state, extraGuesses: 0 };
    setState(next);
    saveGameState(next);
    track("keep_going", { date, solved: solvedCount(state), is_archive: isArchive });
  }, [state, date, isArchive]);

  const showAnswers = useCallback(() => {
    if (!state) return;
    const next = { ...state, revealed: true };
    setState(next);
    saveGameState(next);
    setSelectedCell(null);
    track("answers_shown", { date, extra_solved: extraCount(state), is_archive: isArchive });
  }, [state, date, isArchive]);

  const handleCellClick = useCallback((row: number, col: number) => {
    setSelectedCell({ row, col });
    setLastResult(null);
  }, []);

  const handleGuess = useCallback(
    (nameplate: Nameplate) => {
      if (!grid || !state || !selectedCell) return;
      // The autocomplete already hides used nameplates; this guards the state
      // update itself so one nameplate can never occupy two cells.
      if (usedNameplates.has(nameplate.key)) return;

      const { row, col } = selectedCell;
      // A guess is Make + Model, so it is right if ANY generation of that
      // nameplate answers the square. The cell still stores the id of the
      // generation that filled it, which is what keeps saved boards readable.
      const answer = resolveAnswer(nameplate, grid.rows[row], grid.columns[col]);
      const correct = answer !== null;
      const today = localDateString();
      if (!isArchive && date === today) setPlayed(date);
      try {
        const activity = recordPlay(localStorage, date, today, isArchive, design);
        if (activity) {
          track("daily_play", { date, design });
          if (activity.previousDesign) {
            track("next_day_play", { date: activity.yesterday, design: activity.previousDesign });
          }
        }
      } catch { /* Storage access itself can be blocked. */ }
      if (!correct) {
        setMiss(explainMiss(nameplate, [grid.rows[row], grid.columns[col]]));
      }

      const newState = applyGuess(state, row * 3 + col, answer?.id ?? null);

      setState(newState);
      saveGameState(newState);
      setLastResult(correct ? "correct" : "incorrect");
      const next = boardPhase(newState);
      if (correct || next === "choice" || next === "done") setSelectedCell(null);

      // Extra guesses stay out of the fairness and completion numbers below,
      // which describe the nine scored guesses.
      if (isGameOver(state)) {
        if (next === "done") {
          track("extra_completed", { date, extra_guesses: newState.extraGuesses ?? 0, is_archive: isArchive });
        }
        return;
      }

      // Which cells people get right, and what they guess when wrong, is what
      // tells us whether a grid was fair. Cell is reported as a position, not
      // the answer, so the beacon never carries the solution.
      track(correct ? "guess_correct" : "guess_incorrect", {
        date,
        cell: `${row}-${col}`,
        row_label: grid.rows[row].label,
        col_label: grid.columns[col].label,
        guess_number: newState.guessesUsed,
        is_archive: isArchive,
      });

      if (isGameOver(newState)) {
        const solved = solvedCount(newState);
        track("grid_completed", {
          design,
          date,
          solved,
          guesses_used: newState.guessesUsed,
          perfect: solved === 9,
          niche: nicheTotal(newState, getCarById),
          is_archive: isArchive,
        });
      }
    },
    [grid, state, selectedCell, usedNameplates, date, isArchive]
  );

  const handleCloseModal = useCallback(() => {
    setSelectedCell(null);
    setLastResult(null);
  }, []);

  if (!grid || !state) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background px-4 text-center">
        <p className="text-lg font-semibold text-ink">
          {isFuture ? "That grid has not opened yet" : `No grid scheduled for ${date}`}
        </p>
        <p className="max-w-sm text-sm text-ink-dim">
          {isFuture
            ? "Come back when the day arrives."
            : "The puzzle schedule does not cover this date."}
        </p>
        <Link href="/" className="text-sm font-medium text-hazard-400 hover:underline">
          Play today&apos;s grid
        </Link>
      </div>
    );
  }

  const solved = solvedCount(state);
  const rarest = rarestFind(state, getCarById);
  const extraSolved = extraCount(state);
  const guessesLeft = MAX_GUESSES - state.guessesUsed;
  const activeRow = selectedCell ? grid.rows[selectedCell.row] : null;
  const activeCol = selectedCell ? grid.columns[selectedCell.col] : null;

  return (
    <div className="contact-sheet">
      <Masthead state={state} />
      <main className="spread">
        <ScoreRail state={state} archive={isArchive} phase={phase}
          keepGoing={keepGoing} showAnswers={showAnswers}
          stats={() => setStatsDate(date)} played={played === localDateString()} />
        {pendingDate && (
          <div className="col-span-full row-start-1 mb-3 flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-xl border border-hazard-500/40 bg-hazard-500/10 px-4 py-2 text-center text-sm">
            <span className="text-hazard-400">
              A new grid is ready for {formatDisplayDate(pendingDate)}.
            </span>
            <button
              onClick={() => switchToDate(pendingDate)}
              className="btn-hazard px-3 py-1 text-xs"
            >
              Play it
            </button>
          </div>
        )}

        <Grid
          layout={grid}
          cells={state.cells}
          selectedCell={selectedCell}
          locked={!guessing}
          onCellClick={handleCellClick}
          reveals={reveals}
        />

      </main>

      <SiteFooter current={isArchive ? "archive" : "today"} compact />

      {showResults && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
          onClick={(e) => e.target === e.currentTarget && closeResults()}
        >
          <div className="panel relative flex max-h-[90dvh] w-full max-w-sm flex-col items-center gap-3 overflow-y-auto px-5 py-4 text-center shadow-2xl">
            <button
              onClick={closeResults}
              className="absolute right-3 top-3 rounded-lg p-1 text-ink-faint transition-colors hover:text-ink"
              aria-label="Close results"
            >
              ✕
            </button>
            <div>
              <p className="font-display text-xl uppercase">
                {solved === 9 ? (
                  <span className="text-hazard-400">
                    Perfect!
                  </span>
                ) : (
                  <span className="text-ink">{solved}/9 solved</span>
                )}
              </p>
              <p className="mt-0.5 text-sm text-ink-dim">
                {state.guessesUsed} guess{state.guessesUsed !== 1 ? "es" : ""}
                {state.guessesUsed > 0 && <> · {accuracyPercent(state)}% accuracy</>}
              </p>
              {extraSolved > 0 && (
                <p className="text-sm text-ink-dim">+{extraSolved} found after your {MAX_GUESSES} guesses</p>
              )}
              <p className="mt-2 text-sm font-semibold text-ink">
                Niche score {nicheTotal(state, getCarById)}/{MAX_NICHE}
              </p>
              {rarest && (
                <p className="text-sm text-ink-dim">
                  Rarest find: {nameplateKey(rarest)} ({nicheTier(rarest)})
                </p>
              )}
            </div>

            <ShareResult state={state} />

            {stats && stats.played > 0 && (
              <>
                <div className="checker-rule w-full" />
                <div className="flex w-full items-start justify-between gap-2">
                  <Stat label="Played" value={String(stats.played)} />
                  <Stat label="Solve rate" value={`${stats.solveRate}%`} />
                  <Stat
                    label="Streak"
                    value={String(stats.currentStreak)}
                    tone={stats.currentStreak > 0 ? "text-go-400" : "text-ink"}
                  />
                  <Stat label="Best" value={String(stats.bestStreak)} />
                  <Stat
                    label="Perfect"
                    value={String(stats.perfect)}
                    tone={stats.perfect > 0 ? "text-hazard-400" : "text-ink"}
                  />
                </div>
              </>
            )}

            <p className="text-xs text-ink-faint">
              {isArchive ? (
                <Link href="/" className="text-hazard-400 hover:text-hazard-500">
                  Play today&apos;s grid
                </Link>
              ) : (
                "New grid tomorrow"
              )}
            </p>
          </div>
        </div>
      )}

      {/* Guess modal */}
      {selectedCell && guessing && (
        <div
          className="search-overlay fixed inset-0 z-50 flex items-start justify-center bg-black/60 p-4 backdrop-blur-sm"
          onKeyDown={e => { if (e.key === "Escape") handleCloseModal(); }}
          onClick={(e) => e.target === e.currentTarget && handleCloseModal()}
        >
          <div className="panel flex w-full max-w-md flex-col p-6 shadow-2xl">
            <div className="mb-4 flex shrink-0 items-start justify-between">
              <div>
                <p className="text-xs font-medium uppercase tracking-widest text-ink-faint">
                  Find a car that is…
                </p>
                <p className="font-display mt-1 text-lg text-ink">
                  <span className="text-hazard-400">{activeRow?.label}</span>
                  {" × "}
                  <span className="text-hazard-400">{activeCol?.label}</span>
                </p>
              </div>
              <button
                onClick={handleCloseModal}
                className="ml-4 rounded-lg p-1 text-ink-faint transition-colors hover:text-ink"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            <GuessInput onSelect={handleGuess} usedNameplates={usedNameplates} />

            {/* Always there, so a wrong guess does not resize the modal. */}
            <div role="status" className="mt-3 flex min-h-14 items-center text-sm text-stop-400">
              {lastResult === "incorrect" && (
                <p className="w-full rounded-lg border border-stop-400/30 bg-stop-400/10 px-3 py-2">{miss}</p>
              )}
            </div>

            <p className="mt-3 shrink-0 text-center text-xs text-ink-faint">
              {phase === "extra"
                ? "Unlimited guesses. Your score is locked."
                : `${guessesLeft} guess${guessesLeft !== 1 ? "es" : ""} remaining`}
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, tone = "text-ink" }: { label: string; value: string; tone?: string }) {
  return (
    <div className="text-center leading-tight">
      <div className={`text-sm font-bold sm:text-base ${tone}`}>{value}</div>
      <div className="text-[10px] uppercase tracking-wide text-ink-faint">{label}</div>
    </div>
  );
}

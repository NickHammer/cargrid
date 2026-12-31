import type { Car, GridParameter, GameState, Nameplate } from "./types";
import { MATCH } from "./parameters.mjs";
import { nameplateKey, firstAnswering } from "./nameplates.mjs";

export const MAX_GUESSES = 9;

export function carMatchesParameter(car: Car, param: GridParameter): boolean {
  return MATCH[param.type](car, param.value);
}

export function isValidAnswer(
  car: Car,
  rowParam: GridParameter,
  colParam: GridParameter
): boolean {
  return carMatchesParameter(car, rowParam) && carMatchesParameter(car, colParam);
}

/**
 * Which generation of a guessed nameplate answers this square, or null if none
 * does.
 *
 * **One record has to satisfy both axes.** It is not enough for a 1983 Civic to
 * be a hatchback and a 2006 Civic to be front-wheel-drive — "Honda Civic" only
 * answers `Hatchback x FWD` if some single Civic is both. Resolving per record
 * rather than unioning the nameplate's fields is what keeps the puzzle honest.
 *
 * The lowest qualifying generation wins. That is cosmetic rather than
 * meaningful: a nameplate is consumed whole when it is used, so the generation
 * picked here cannot change what remains available for the other eight squares.
 * It only has to be deterministic, so that replaying an archived board shows
 * the same photo it showed the first time.
 *
 * The rule itself lives in `firstAnswering` (nameplates.mjs) so the test runner
 * can reach it without loading the TypeScript module graph.
 */
export function resolveAnswer(
  nameplate: Nameplate,
  rowParam: GridParameter,
  colParam: GridParameter
): Car | null {
  return firstAnswering(nameplate.cars, rowParam, colParam);
}

/**
 * The nameplates already on the board.
 *
 * A cell stores the id of the generation that filled it — the saved-game shape
 * is unchanged, so boards saved before guessing became nameplate-level still
 * load — so the keys are derived by looking each id back up. An id that no
 * longer resolves is skipped rather than throwing: a car can leave the catalog
 * between sessions by being parked for want of a photo, and a stale archive
 * entry must not break the board it is on.
 *
 * Takes the lookup as an argument so this stays free of the car dataset and can
 * be tested against a fixture.
 */
export function usedNameplateKeys(
  state: GameState,
  getCar: (id: string) => Car | undefined
): Set<string> {
  const keys = new Set<string>();
  for (const cell of state.cells) {
    if (!cell.carId) continue;
    const car = getCar(cell.carId);
    if (car) keys.add(nameplateKey(car));
  }
  return keys;
}

export function isGameOver(state: GameState): boolean {
  return (
    state.guessesUsed >= MAX_GUESSES || state.cells.every((c) => c.solved)
  );
}

/**
 * Where a board is.
 *
 * - playing: the nine scored guesses
 * - choice: they are spent and squares are empty; keep going or see answers
 * - extra: still guessing, for no score
 * - done: every square filled, or the answers were shown
 *
 * The example answers appear only in "done", because they would give away the
 * squares someone is still working on.
 */
export type Phase = "playing" | "choice" | "extra" | "done";

export function boardPhase(state: GameState): Phase {
  if (!isGameOver(state)) return "playing";
  if (state.revealed || state.cells.every((c) => c.solved || c.carId)) return "done";
  return state.extraGuesses === undefined ? "choice" : "extra";
}

/**
 * The board after a guess; `carId` is null for a wrong one.
 *
 * A car found after the nine guesses is stored with `solved: false`. Everything
 * that counts a result (score, niche points, stats, share text, archive list)
 * reads `solved`, so the official result cannot move once the game is over.
 */
export function applyGuess(state: GameState, index: number, carId: string | null): GameState {
  const extra = isGameOver(state);
  return {
    ...state,
    cells: state.cells.map((cell, i) => (i === index && carId ? { solved: !extra, carId } : cell)),
    ...(extra
      ? { extraGuesses: (state.extraGuesses ?? 0) + 1 }
      : { guessesUsed: state.guessesUsed + 1 }),
  };
}

/** Squares filled after the nine guesses. */
export function extraCount(state: GameState): number {
  return state.cells.filter((c) => !c.solved && c.carId).length;
}

export function solvedCount(state: GameState): number {
  return state.cells.filter((c) => c.solved).length;
}

export function accuracyPercent(state: GameState): number {
  if (state.guessesUsed === 0) return 0;
  return Math.round((solvedCount(state) / state.guessesUsed) * 100);
}

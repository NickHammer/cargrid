import type { Car, GameState } from "./types";
import { nameplateKey } from "./nameplates.mjs";
import nicheData from "../../data/niche.json" with { type: "json" };

/**
 * Niche score: 1 point for a car everyone knows, up to 5 for a deep cut.
 *
 * data/niche.json lists every nameplate under its points. The tiers come from
 * Wikipedia page views, so they measure how well known a car is, not what other
 * players picked: there is no server to count picks.
 *
 * Nothing is saved for this. Points are looked up from the car already stored
 * in each solved cell, so boards finished before the score existed have one too.
 */
export const NICHE_TIERS = ["Everyone knows it", "Well known", "Enthusiast", "Niche", "Deep cut"];
export const MAX_NICHE = 9 * NICHE_TIERS.length;

const points = new Map<string, number>();
for (const [tier, names] of Object.entries(nicheData)) {
  for (const name of names) points.set(name, Number(tier));
}

/** An unlisted car scores the middle tier. The curation tests keep the list complete. */
export function nichePoints(car: Car): number {
  return points.get(nameplateKey(car)) ?? 3;
}

export function nicheTier(car: Car): string {
  return NICHE_TIERS[nichePoints(car) - 1];
}

export function solvedCars(state: GameState, getCar: (id: string) => Car | undefined): Car[] {
  return state.cells.flatMap((cell) => (cell.solved && cell.carId && getCar(cell.carId)) || []);
}

export function nicheTotal(state: GameState, getCar: (id: string) => Car | undefined): number {
  return solvedCars(state, getCar).reduce((sum, car) => sum + nichePoints(car), 0);
}

/** The highest-scoring car on the board; the first one wins a tie. */
export function rarestFind(state: GameState, getCar: (id: string) => Car | undefined): Car | null {
  return solvedCars(state, getCar).reduce<Car | null>(
    (best, car) => (!best || nichePoints(car) > nichePoints(best) ? car : best), null);
}

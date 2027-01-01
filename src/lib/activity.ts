import type { Car, GameState, GridParameter, Nameplate } from "./types";
import { nameplateKey } from "./nameplates.mjs";
import { MATCH } from "./parameters.mjs";

export function collectModels(boards: Iterable<GameState | null>, lookup: (id: string) => Car | undefined) {
  const cars = new Map<string, Car>();
  for (const board of boards) {
    if (!Array.isArray(board?.cells)) continue;
    for (const cell of board.cells) {
      const car = cell?.carId && lookup(cell.carId);
      if (car) cars.set(nameplateKey(car), car);
    }
  }
  return Array.from(cars.entries()).sort(([a], [b]) => a.localeCompare(b));
}

export function explainMiss(nameplate: Nameplate, axes: GridParameter[]) {
  const missing = axes.filter(axis => !nameplate.cars.some(car => MATCH[axis.type](car, axis.value)));
  if (missing.length) return nameplate.key + " doesn’t match " + missing.map(axis => axis.label).join(" or ") + ".";
  // One generation has both clues, so the engine is from another decade.
  if (nameplate.cars.some(car => axes.every(axis => MATCH[axis.type](car, axis.value)))) {
    const decade = axes.find(axis => axis.type === "decade"), engine = axes.find(axis => axis !== decade);
    return `${nameplate.key} wasn’t sold with ${engine?.label} in the ${decade?.label}.`;
  }
  return nameplate.key + " matches each clue in different generations.";
}

// One local marker per live play date. Returning after a missed day starts a new pair.
export function recordPlay(storage: Pick<Storage, "getItem" | "setItem">, date: string, today: string, archive: boolean, design: string) {
  if (archive || date !== today) return null;
  const key = "cargrid-played-";
  try {
    if (storage.getItem(key + date)) return null;
    const previous = new Date(date + "T00:00:00Z");
    previous.setUTCDate(previous.getUTCDate() - 1);
    const yesterday = previous.toISOString().slice(0, 10);
    const previousDesign = storage.getItem(key + yesterday);
    storage.setItem(key + date, design);
    return { yesterday, previousDesign };
  } catch {
    return null;
  }
}

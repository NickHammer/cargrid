import type { Car, Nameplate } from "./types";
import { foldText, groupByNameplate, matchRank } from "./nameplates.mjs";
// The import attribute is required by Node, which the Next build also accepts.
// Without it this module can only be loaded by the bundler, and the search the
// whole dropdown depends on cannot be exercised by a test.
import carsData from "../../data/cars.json" with { type: "json" };
import renamedIds from "../../data/renamed-ids.json" with { type: "json" };

export const allCars: Car[] = carsData as Car[];

/**
 * Every nameplate in the game, ordered as cars.json is and each one's
 * generations ordered within it. Built once at module load: the old
 * per-keystroke search rebuilt a match string for all 1,000 records on every
 * character typed.
 */
export const allNameplates: Nameplate[] = [...groupByNameplate(allCars)].map(
  ([key, cars]) => {
    const { make, model } = cars.find((car) => !car.nameplate) ?? cars[0];
    return { key, make, model, cars };
  },
);

/**
 * Everything a query may match against, folded across the whole nameplate.
 * Aliases are included so common names ("Miata", "Mazda3", "Bug") find the car
 * even when only one generation carries the alias, and a space-stripped copy is
 * appended so "mazda3" matches a model stored as "3".
 */
function searchText(np: Nameplate): string {
  const names = [np.key, ...np.cars.flatMap((car) => car.aliases ?? [])];
  return foldText([...names, ...names.map((n) => n.replace(/\s+/g, ""))].join(" "));
}

/**
 * The same car under its other badges: "acura integra" for the Honda Integra.
 *
 * One car sold under two badges with one model name is one record, listed under
 * its home brand, so without this the name on half its bumpers found nothing.
 */
function badgeNames(np: Nameplate): string[] {
  const models = new Set([np.model, ...np.cars.flatMap((car) => car.aliases ?? [])]);
  const badges = new Set(np.cars.flatMap((car) => car.brands).filter((b) => b !== np.make));
  return [...badges].flatMap((b) => [...models].map((m) => foldText(`${b} ${m}`)));
}

const searchIndex = allNameplates.map((np) => ({
  np,
  text: searchText(np),
  badges: badgeNames(np),
  otherBrands: [...new Set(np.cars.flatMap((car) => car.brands))].map((b) => `${foldText(b)} `),
}));

const MAX_RESULTS = 10;

/**
 * Up to ten nameplates matching the query — one row per make+model, never one
 * per generation.
 *
 * The de-duplication is the point, not a tidy-up. While results were records,
 * the cap was applied *after* filtering, so a nameplate with more generations
 * than the cap swallowed the whole list: typing "civic" returned ten Honda
 * Civics and typing "skyline" ten Nissan Skylines, pushing every other match
 * out of the dropdown. That got worse with every generation added, and 2,664
 * records are still staged.
 *
 * `exclude` holds the nameplates already on the board, and is applied *before*
 * the cap for the same reason: filtering afterwards would let up to nine used
 * answers eat nine of the ten slots.
 *
 * Results are ranked rather than taken in catalog order, because a nameplate
 * could otherwise be buried under its own variants: typing the exact words
 * "Mitsubishi Lancer" put the Lancer ninth, below seven Lancer Evolutions and
 * a Lancer EX. Short model names had it worse — "ES", "CT", "Z" and "3" are
 * substrings of dozens of other names, so the car actually called that did not
 * make the ten at all.
 */
export function searchNameplates(query: string, exclude?: ReadonlySet<string>): Nameplate[] {
  const q = foldText(query).trim();
  if (q.length < 2) return [];
  const hits: { np: Nameplate; rank: number; order: number }[] = [];
  searchIndex.forEach((entry, order) => {
    if (exclude?.has(entry.np.key)) return;
    if (entry.text.includes(q)) {
      hits.push({
        np: entry.np,
        rank: matchRank(entry.np.key, entry.np.model, entry.text, q),
        order,
      });
      return;
    }
    // Only once some of the model is typed. Brand is a live grid parameter, so
    // "acura" alone must not list every Honda that counts as one.
    if (!entry.otherBrands.some((b) => q.startsWith(b) && q.length > b.length)) return;
    if (entry.badges.includes(q)) hits.push({ np: entry.np, rank: 4, order });
    else if (entry.badges.some((b) => b.startsWith(q))) hits.push({ np: entry.np, rank: 3, order });
  });
  // Ties keep catalog order, so the list is stable between keystrokes.
  hits.sort((a, b) => b.rank - a.rank || a.order - b.order);
  return hits.slice(0, MAX_RESULTS).map((hit) => hit.np);
}

/** Saved boards keep the id a car had that day, so an old id still finds it. */
export function getCarById(id: string): Car | undefined {
  const current = (renamedIds as Record<string, string>)[id] ?? id;
  return allCars.find((car) => car.id === current);
}

/**
 * What the player sees in the dropdown: make and model, nothing else.
 *
 * No production years, because Decade is a live grid parameter and printing the
 * span would hand over the answer. No generation number either — that was the
 * previous compromise and it was worse than both alternatives, because it asked
 * the player to choose between eleven identical-looking Civics with nothing to
 * choose on. A guess is Make + Model, so the label is Make + Model, and
 * `resolveAnswer` works out which generation was meant.
 */
export function nameplateLabel(np: Nameplate): string {
  return np.key;
}

/**
 * Compare the model year named in each published photo's Commons filename
 * against that record's production span. Read-only; prints a report.
 *
 *   node scripts/audit-image-years.mjs
 *
 * Why this exists. Neither review pass can catch a photo of the WRONG
 * GENERATION of the right car: the filename names the right make and model,
 * and the car looks like the right car. Six such errors were live in the
 * catalog until 2026-11-11, every one off by exactly one generation —
 * `nissan-skyline-g3` (the 1968-72 C10) held a Prince S54 from the generation
 * before it, and `nissan-skyline-g4` (the C110) held the C10 that belongs to
 * g3. They surfaced only by accident, when a later wave drew the same file as
 * an older record and the duplicate-source test collided on it.
 *
 * EXPECT FALSE POSITIVES and check every hit by eye before rejecting anything.
 * The first four-digit number in a filename is usually the model year, but it
 * can just as easily be a venue ("2014 Škoda Museum"), an event ("Rétromobile
 * 2018", "Paris - Bonhams 2016"), an engine size ("Crown 1900 Deluxe") or the
 * model name itself ("Peugeot 2008"). On the first run, 11 of 17 hits were
 * false alarms. A trailing date is when the photo was taken, not the car's
 * year, which is why only the first token is read.
 */
import { readFileSync } from "node:fs";

const root = new URL("..", import.meta.url);
const read = (p) => JSON.parse(readFileSync(new URL(p, root), "utf8"));

const cars = read("data/cars.json");
const credits = read("data/image-credits.json");

/** The Commons file name, which is what carries the year — not `file`. */
function commonsName(credit) {
  const url = credit?.source ?? "";
  const at = url.indexOf("File:");
  return at < 0 ? url : decodeURIComponent(url.slice(at + 5)).replace(/_/g, " ");
}

const SLACK = 1; // model year vs calendar year labelling

const hits = [];
for (const car of cars) {
  const credit = credits[car.id];
  if (!credit?.verified) continue;
  const file = commonsName(credit);
  const found = file.match(/\b(18[5-9]\d|19\d{2}|20[0-2]\d)\b/);
  if (!found) continue;
  const year = Number(found[1]);
  const end = car.production_end ?? new Date().getFullYear();
  if (year >= car.production_start - SLACK && year <= end + SLACK) continue;
  hits.push({
    id: car.id,
    make: car.make,
    span: `${car.production_start}-${car.production_end ?? "now"}`,
    year,
    file,
    off: year < car.production_start ? car.production_start - year : year - end,
  });
}

hits.sort((a, b) => b.off - a.off);
console.log(
  `${hits.length} of ${cars.length} published photos name a year outside the record's span`,
);
console.log("Check each by eye — most are venues, events, engine sizes or model names.\n");
for (const h of hits) {
  console.log(`  ${String(h.off).padStart(3)}y  ${h.id.padEnd(32)} rec ${h.span.padEnd(11)} file says ${h.year}`);
  console.log(`        ${h.file}`);
}
if (hits.length) {
  const byMake = new Map();
  for (const h of hits) byMake.set(h.make, (byMake.get(h.make) ?? 0) + 1);
  console.log(
    "\nby make: " +
      [...byMake].sort((a, b) => b[1] - a[1]).map(([m, n]) => `${m} ${n}`).join(", "),
  );
}

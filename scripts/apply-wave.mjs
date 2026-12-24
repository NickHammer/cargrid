/**
 * Merges reviewed decisions for staged records, all or nothing.
 *
 *   node scripts/apply-wave.mjs --check <decisions.json>...   # report only
 *   node scripts/apply-wave.mjs <decisions.json>...
 *
 * decisions.json: { photos: {id: "Commons file.jpg"}, nophoto: {id: why},
 *                   drop: {id: why}, fix: {id: {field: value}} }
 *
 * Kept records move from cargrid-import.json to needs-photo.json with the fix
 * applied and the photo pinned. Nothing reaches cars.json here: that happens in
 * park-imageless-cars.mjs --restore, once the photo is downloaded and verified.
 *   CARS_PATH=data/incoming/needs-photo.json node scripts/fetch-car-images.mjs <ids>
 */
import { readFileSync, writeFileSync } from "node:fs";
import { validateCar } from "./lib/curation.mjs";
import { deriveDecades, derivePowerRanges } from "./derive-fields.mjs";

const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const write = (f, d) => writeFileSync(f, JSON.stringify(d, null, 2) + "\n");
const STAGE = "data/incoming/cargrid-import.json";
const PARKED = "data/incoming/needs-photo.json";
const PINS = "data/curation/pinned-files.json";

const check = process.argv.includes("--check");
const files = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const [staged, parked, pins, live] = [STAGE, PARKED, PINS, "data/cars.json"].map(read);
const byId = new Map(staged.map((c) => [c.id, c]));
const taken = new Set([...live, ...parked].map((c) => c.id));
const nameOwner = new Map([...live, ...parked].map((c) => [`${c.make}|${c.model}|${c.generation}`, c.id]));

const errors = [];
const done = new Set();
const fetchIds = [];
for (const file of files) {
  const { photos = {}, nophoto = {}, drop = {}, fix = {} } = read(file);
  const groups = [photos, nophoto, drop].map(Object.keys);
  const ids = groups.flat();
  const makes = new Set();
  for (const id of ids) {
    if (!byId.has(id)) errors.push(`${id}: not staged`);
    else makes.add(byId.get(id).make);
    if (done.has(id)) errors.push(`${id}: decided twice`);
    done.add(id);
  }
  // A brand is reviewed whole, so a record nobody mentioned was missed.
  for (const c of staged) if (makes.has(c.make) && !done.has(c.id)) errors.push(`${c.id}: no decision`);
  for (const id of Object.keys(fix)) if (!ids.includes(id)) errors.push(`${id}: fixed but not decided`);
  for (const id of [...groups[0], ...groups[1]]) {
    const car = byId.get(id);
    if (!car) continue;
    for (const [field, value] of Object.entries(fix[id] ?? {})) {
      if (["id", "decades", "power_output_ranges", "image_url"].includes(field)) errors.push(`${id}: may not set ${field}`);
      else if (!(field in car) && !["aliases", "nameplate"].includes(field)) errors.push(`${id}: unknown field ${field}`);
      else car[field] = value;
    }
    car.decades = deriveDecades(car.production_start, car.production_end);
    car.power_output_ranges = derivePowerRanges(car.power_output_hp_min, car.power_output_hp_max);
    errors.push(...validateCar(car).map((e) => `${id}: ${e}`));
    if (taken.has(id)) errors.push(`${id}: id already in use`);
    const name = `${car.make}|${car.model}|${car.generation}`;
    if (nameOwner.has(name)) errors.push(`${id}: same name and generation as ${nameOwner.get(name)}`);
    nameOwner.set(name, id);
    parked.push(car);
    if (photos[id]) {
      pins.pins[id] = photos[id];
      fetchIds.push(id);
    }
  }
  console.log(`${file}: ${groups[0].length} with photo, ${groups[1].length} without, ${groups[2].length} dropped, ${Object.keys(fix).length} fixed`);
}
const byFile = new Map();
for (const id of fetchIds) {
  const f = pins.pins[id];
  if (byFile.has(f)) errors.push(`${id}: same photo as ${byFile.get(f)}`);
  byFile.set(f, id);
}
if (errors.length) {
  console.error(`${errors.length} problem(s), nothing written:\n${errors.join("\n")}`);
  process.exit(1);
}
if (!check) {
  write(STAGE, staged.filter((c) => !done.has(c.id)));
  write(PARKED, parked.sort((a, b) => a.id.localeCompare(b.id)));
  write(PINS, pins);
  console.log(`moved. To download:\n${fetchIds.join(" ")}`);
}

import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {
  MATCH,
  answersSquare,
  VALUES,
  labelFor,
  nameplateKey,
  groupByNameplate,
  firstAnswering,
  hasDistinctSolution,
  countNameplates,
  matchRank,
  foldText,
} from "./grid-params.mjs";
import { canonicalMakeName } from "./make-names.mjs";
import { prepareBatch, validateCar, coverage, validateSchedule } from "./lib/curation.mjs";
import { reviewImageLicense } from "./lib/image-license.mjs";
import { parseCsv } from "./lib/csv.mjs";
import { versionClash, versionPairs } from "./lib/versions.mjs";
import { searchNameplates } from "../src/lib/cars.ts";
import { collectModels, explainMiss, recordPlay } from "../src/lib/activity.ts";
import { weekDates } from "../src/lib/date.ts";
import { applyGuess, boardPhase, extraCount, isGameOver, solvedCount, usedNameplateKeys } from "../src/lib/game.ts";
import { nichePoints, nicheTotal, rarestFind } from "../src/lib/niche.ts";

test("searching a brand lists every one of its cars", () => {
  for (const make of ["Porsche", "Ford"]) {
    const found = new Set(searchNameplates(make).map((np) => np.key));
    const missing = cars.filter((c) => c.make === make).map((c) => c.nameplate ?? `${c.make} ${c.model}`).filter((n) => !found.has(n));
    assert.deepEqual([...new Set(missing)], []);
  }
});

test("every nameplate has exactly one niche tier", () => {
  const read = f => JSON.parse(fs.readFileSync(new URL("../data/" + f, import.meta.url), "utf8"));
  const tiers = read("niche.json");
  assert.deepEqual(Object.keys(tiers), ["1", "2", "3", "4", "5"]);
  const listed = Object.values(tiers).flat();
  const names = new Set(groupByNameplate(read("cars.json")).keys());
  assert.deepEqual(listed.filter((n, i) => listed.indexOf(n) !== i), [], "listed twice in data/niche.json");
  assert.deepEqual([...names].filter(n => !listed.includes(n)), [], "add these to a tier in data/niche.json");
  assert.deepEqual(listed.filter(n => !names.has(n)), [], "in data/niche.json but not in the game");
});

// Different cars that only borrow a famous name, so their points stand alone.
const OWN_CAR = new Set([
  "Toyota Celica Camry",
  "Ford Bronco Sport",
  "Ford Mustang Mach-E",
  "Ford Transit Connect",
  "Land Rover Range Rover Velar",
  "Mercedes-AMG GT 4-Door Coupé",
  "Mitsubishi Eclipse Cross",
  "Mitsubishi Pajero iO / Pinin",
  "Toyota Prius v",
  "Toyota Prius c / Aqua",
  "BMW 6 Series Gran Turismo",
  "Chrysler 300 Letter Series",
  "Citroën C4 Cactus",
  "Fiat 124 Spider",
  "Fiat 500 Topolino",
  "Ford Bronco II",
  "Ford Explorer Sport Trac",
  "Lincoln Continental Mark II",
  "Lincoln Continental Mark III",
  "Lincoln Continental Mark IV",
  "Lincoln Continental Mark V",
  "Lincoln Continental Mark VI",
  "Mercedes-Benz 190 SL",
  "Oldsmobile Cutlass Ciera",
  "Oldsmobile Cutlass Calais",
  "Volkswagen Atlas Cross Sport",
  "Alpina B8 4.6",
  "Buick Electra E5",
  "Ford Ka Plus",
  "Jeep Wagoneer S",
  "Lotus Europa S",
  "Suzuki Grand Vitara (India)",
  "Suzuki Grand Vitara XL-7",
]);

test("a version of a car scores at most one point above the main car", () => {
  const tiers = JSON.parse(fs.readFileSync(new URL("../data/niche.json", import.meta.url), "utf8"));
  const points = new Map(Object.entries(tiers).flatMap(([p, names]) => names.map(n => [n, Number(p)])));
  assert.deepEqual([...OWN_CAR].filter(n => !points.has(n)), [], "no longer in the game");
  const over = [];
  for (const [name, p] of points) {
    if (OWN_CAR.has(name)) continue;
    for (const [main, q] of points) {
      if ((name.startsWith(main + " ") || name.startsWith(main + "-")) && p > q + 1) over.push(`${name} ${p}, ${main} ${q}`);
    }
  }
  assert.deepEqual(over, [], "lower these, or add a truly different car to OWN_CAR");
});

test("niche score counts solved squares only and ignores cars that left the game", () => {
  const cars = { a: { make: "Ford", model: "Mustang" }, b: { make: "Spyker", model: "C4" } };
  const cell = (carId, solved = true) => ({ carId, solved });
  const state = { cells: [cell("a"), cell("b"), cell("gone"), cell(null, false)] };
  assert.equal(nichePoints(cars.a), 1);
  assert.equal(nichePoints(cars.b), 5);
  assert.equal(nicheTotal(state, id => cars[id]), 6);
  assert.equal(rarestFind(state, id => cars[id]), cars.b);
  assert.equal(rarestFind({ cells: [cell(null, false)] }, id => cars[id]), null);
});

test("keeping going after nine guesses fills the board without touching the score", () => {
  const cars = Object.fromEntries("abcdefghi".split("").map(id => [id, { make: "Test", model: id }]));
  const get = id => cars[id];
  let s = { cells: Array.from({ length: 9 }, () => ({ solved: false, carId: null })), guessesUsed: 0 };
  for (let i = 0; i < 6; i++) s = applyGuess(s, i, "abcdef"[i]);
  for (let i = 0; i < 3; i++) { assert.equal(boardPhase(s), "playing"); s = applyGuess(s, 6, null); }
  assert.equal(boardPhase(s), "choice");
  assert.equal(boardPhase({ ...s, revealed: true }), "done");
  const niche = nicheTotal(s, get);
  s = { ...s, extraGuesses: 0 };
  assert.equal(boardPhase(s), "extra");
  s = applyGuess(applyGuess(s, 6, null), 6, "g");
  assert.ok(usedNameplateKeys(s, get).has("Test g"), "an extra car cannot be used twice");
  assert.equal(boardPhase(s), "extra");
  s = applyGuess(applyGuess(s, 7, "h"), 8, "i");
  assert.equal(boardPhase(s), "done");
  assert.deepEqual([solvedCount(s), s.guessesUsed, s.extraGuesses, extraCount(s), nicheTotal(s, get)], [6, 9, 4, 3, niche]);
  assert.ok(isGameOver(s));
  let perfect = { ...s, cells: s.cells.map(() => ({ solved: false, carId: null })), guessesUsed: 0, extraGuesses: undefined };
  for (let i = 0; i < 9; i++) perfect = applyGuess(perfect, i, "abcdefghi"[i]);
  assert.equal(boardPhase(perfect), "done", "a perfect board has nothing left to offer");
});

test("weekly navigation starts Monday and keeps Sunday in the same week", () => {
  const days = weekDates("2026-12-24");
  assert.deepEqual(days.filter(d => d < "2026-12-24"), ["2026-12-21", "2026-12-22", "2026-12-23"]);
  assert.deepEqual(weekDates("2026-12-27"), days);
  assert.equal(weekDates("2026-12-28")[6], "2027-01-03");
  assert.equal(weekDates("2026-11-01")[0], "2026-10-26");
});

test("daily play counts once, across year boundaries, excluding stale and archive guesses", () => {
  const seen = new Map();
  const storage = { getItem: k => seen.get(k) ?? null, setItem: (k,v) => seen.set(k,v) };
  const first = "2026-12-31", next = "2027-01-01";
  assert.equal(recordPlay(storage, first, first, true, "pit"), null);
  assert.equal(recordPlay(storage, first, next, false, "pit"), null);
  assert.equal(recordPlay(storage, first, first, false, "sheet").previousDesign, null);
  assert.equal(recordPlay(storage, first, first, false, "tower"), null);
  assert.deepEqual(recordPlay(storage, next, next, false, "pit"), { yesterday: first, previousDesign: "sheet" });
  assert.equal(recordPlay(storage, "2027-01-03", "2027-01-03", false, "pit").previousDesign, null);
  assert.equal(recordPlay({ getItem() { throw Error(); } }, first, first, false, "pit"), null);
});

test("garage counts found models across boards once and skips stale IDs", () => {
  const models = { a: {make:"Test", model:"One"}, b: {make:"Test", model:"One"}, c: {make:"Test", model:"Two"} };
  const board = (carId, solved = true) => ({cells:[{carId, solved}]});
  assert.deepEqual(collectModels([null, board("a"), board("b"), board(null,false), board("gone")], id => models[id]),
    [["Test One", models.b]]);
  // Found after the nine guesses: no score, but still a car the player found.
  assert.equal(collectModels([board("c",false)], id => models[id]).length, 1);
});

test("incorrect guesses distinguish absent clues from different generations", () => {
  const np = { key:"Test One", cars:[{decades:["1980s"],drivetrain:["FWD"]},{decades:["2010s"],drivetrain:["RWD"]}] };
  const decade = {type:"decade", value:"1980s", label:"1980s"};
  assert.match(explainMiss(np, [decade, {type:"drivetrain",value:"RWD"}]), /different generations/);
  assert.equal(explainMiss(np, [decade, {type:"drivetrain",value:"AWD",label:"AWD"}]), "Test One doesn’t match AWD.");
});

const cars = JSON.parse(fs.readFileSync(new URL("../data/cars.json", import.meta.url), "utf8"));
const base = { ...cars[0] };
delete base.powertrains;
delete base.engine_position;
const record = () => ({ carId: base.id, status: "approved", scope: "launch", market: "Global", reviewedAt: "2026-10-23", facts: { powertrains: [{ name: "Test launch engine", displacement_cc: 1998, cylinders: 4, aspiration: "Turbocharged" }] }, evidence: { powertrains: [{ url: "https://example.com/launch-specs", note: "Fixture source for the test launch engine." }] } });
const batch = (r) => ({ schemaVersion: 1, id: "test-batch", records: [r] });

test("unapproved discovery records cannot leak into published cars", () => {
  const result = prepareBatch([base], batch({ status: "candidate", car: { id: "unverified" } }));
  assert.deepEqual(result.cars, [base]);
  assert.equal(result.skipped, 1);
  assert.equal(result.provenance.length, 0);
});

test("approval requires field-specific evidence, explicit scope, market and review date", () => {
  for (const edit of [
    (r) => { r.evidence = {}; },
    (r) => { r.evidence.powertrains[0].url = "javascript:bad"; },
    (r) => { r.evidence.powertrains[0].note = ""; },
    (r) => { r.facts.engine_position = "Mid-engine"; },
    (r) => { r.market = ""; },
    (r) => { r.scope = "entire production run"; },
    (r) => { r.reviewedAt = "2999-01-01"; },
  ]) {
    const r = record(); edit(r);
    assert.throws(() => prepareBatch([base], batch(r)));
  }
});

test("publishing is idempotent, retains evidence and leaves input data untouched", () => {
  const r = record();
  const first = prepareBatch([base], batch(r));
  assert.equal(first.enriched, 1);
  assert.equal(first.provenance.length, 1);
  assert.equal(base.powertrains, undefined);
  const again = prepareBatch(first.cars, batch(r), first.provenance);
  assert.equal(again.enriched, 0);
  assert.deepEqual(again.cars, first.cars);
  assert.equal(again.provenance.length, 1);
});

test("conflicting, unsupported, unknown-car and duplicate records are rejected", () => {
  const r = record();
  assert.throws(() => prepareBatch([{ ...base, powertrains: [{ name: "Different" }] }], batch(r)), /conflicting/);
  assert.throws(() => prepareBatch([], batch(r)), /unknown car/);
  assert.throws(() => prepareBatch([base], { ...batch(r), records: [r, r] }), /duplicate/);
  const bad = record(); bad.facts.powertrains[0].displacement_cc = -1;
  assert.throws(() => prepareBatch([base], batch(bad)), /displacement/);
});

test("new car additions require complete validated records and cannot overwrite existing cars", () => {
  const r = record();
  delete r.facts;
  r.car = { ...base, id: "test-launch-g1", generation: 1, image_url: "" };
  r.carId = r.car.id;
  r.evidence = Object.fromEntries(Object.keys(r.car).filter((f) => !["id", "decades", "power_output_ranges", "image_url"].includes(f)).map((f) => [f, [{ url: "https://example.com/spec", note: `Source for ${f}` }]]));
  const result = prepareBatch([base], batch(r));
  assert.equal(result.added, 1);
  const missing = structuredClone(r); delete missing.car.drivetrain;
  assert.throws(() => prepareBatch([base], batch(missing)), /drivetrain/);
  const changed = structuredClone(r); changed.car.model = "Different model";
  assert.throws(() => prepareBatch(result.cars, batch(changed)), /cannot be replaced/);
});

test("numeric displacement buckets have exact nonoverlapping boundaries", () => {
  for (const [cc, expected] of [[1998, "0-2000"], [2000, "0-2000"], [2000.1, "2000-3000"], [3000, "2000-3000"], [3001, "3000-4000"], [4000, "3000-4000"], [5000, "4000-5000"], [5001, "5000+"]]) {
    const car = { ...base, powertrains: [{ name: "Fixture", displacement_cc: cc }] };
    assert.deepEqual(VALUES.displacement(car), [expected]);
    assert.equal(MATCH.displacement(car, expected), true);
  }
  assert.deepEqual(VALUES.displacement({ ...base, powertrains: [] }), []);
});

test("cylinder counts reuse layout facts, deduplicate and exclude electric and rotary", () => {
  assert.deepEqual(VALUES.cylinder_count({ ...base, engine_layouts: ["V6", "Inline-6", "Flat-4", "Rotary", "Electric"] }), ["4", "6"]);
  assert.deepEqual(VALUES.cylinder_count({ ...base, engine_layouts: ["Electric", "Rotary"] }), []);
  assert.equal(MATCH.aspiration(base, "Naturally aspirated"), false);
  assert.equal(MATCH.engine_position(base, "Front-engine"), false);
});

test("all enumerated values match the same cars in generator and runtime rules", () => {
  for (const car of cars) for (const [type, getValues] of Object.entries(VALUES)) {
    for (const value of getValues(car)) {
      assert.equal(MATCH[type](car, value), true, `${car.id} ${type}:${value}`);
      assert.ok(labelFor(type, value));
    }
  }
});

test("coverage excludes single-value types, thin and implied intersections", () => {
  // Distinct models on purpose. Support is counted in nameplates now, so
  // eight copies of one nameplate would make this pass for the wrong reason —
  // nothing eligible at all, rather than the single-value-type rule under test.
  const small = Array.from({ length: 8 }, (_, i) => ({ ...base, id: `fixture-${i}`, model: `Fixture ${i}`, brands: ["OnlyBrand"], country_of_origin: "OnlyCountry", engine_layouts: ["V8"] }));
  const report = coverage(small);
  assert.equal(report.playableIntersections, 0);
});

test("schedule validation catches impossible distinct-nameplate assignment despite individual answers", () => {
  const grid = { date: "fixture", rows: Array(3).fill({ type: "brand", value: base.make }), columns: Array(3).fill({ type: "country_of_origin", value: base.country_of_origin }) };
  assert.match(validateSchedule([base], [grid], 1).join(" "), /no distinct-nameplate solution/);
});

test("new image downloads reject incomplete, restrictive or mismatched license metadata", () => {
  const meta = { LicenseShortName: { value: "CC BY-SA 4.0" }, LicenseUrl: { value: "https://creativecommons.org/licenses/by-sa/4.0/" }, Artist: { value: "<a>Photographer</a>" } };
  assert.equal(reviewImageLicense(meta).artist, "Photographer");
  for (const value of ["unknown", "CC BY-NC 4.0", "CC BY-ND 4.0", "All rights reserved"]) {
    assert.equal(reviewImageLicense({ ...meta, LicenseShortName: { value } }), null);
  }
  assert.equal(reviewImageLicense({ ...meta, LicenseUrl: { value: "https://example.com/license" } }), null);
  assert.equal(reviewImageLicense({ ...meta, LicenseUrl: { value: "https://creativecommons.org/licenses/by/4.0/" } }), null);
  assert.equal(reviewImageLicense({ ...meta, Artist: { value: "" } }), null);
});

test("a car answers for every body style it was sold in, and only those", () => {
  const byId = new Map(cars.map((c) => [c.id, c]));
  const is = (id, style) => MATCH.body_style(byId.get(id), style);
  for (const id of ["lexus-lc-g1", "ford-mustang-g1"]) {
    assert.ok(is(id, "Coupe"), `${id} is still a Coupe`);
    assert.ok(is(id, "Convertible"), `${id} also came as a Convertible`);
  }
  // No convertible was sold, or the open version is its own entry (Boxster).
  for (const id of ["porsche-cayman-g1", "ford-mustang-g2", "chevrolet-camaro-g2", "toyota-2000gt-g1"]) {
    assert.ok(!is(id, "Convertible"), `${id} was not sold as a Convertible`);
  }
  // "Wagon" is both a body style and a class, with one label on the board.
  for (const id of ["bmw-3-series-g3", "mitsubishi-lancer-evolution-ix-g1"]) {
    assert.ok(is(id, "Wagon") && is(id, "Sedan"), id);
    assert.ok(MATCH.car_class(byId.get(id), "Wagon") && MATCH.car_class(byId.get(id), byId.get(id).car_class), id);
  }
  assert.ok(!is("mitsubishi-lancer-evolution-v-g1", "Wagon"), "only the Evolution IX came as a wagon");
  for (const [id, style] of [["honda-civic-g6", "Sedan"], ["honda-civic-g6", "Coupe"], ["honda-civic-g10", "Hatchback"],
    ["bmw-3-series-g3", "Coupe"], ["ford-mustang-g3", "Hatchback"], ["dodge-dart-g4", "Sedan"]]) {
    assert.ok(is(id, style) && MATCH.car_class(byId.get(id), style), `${id} was sold as a ${style}`);
  }
  for (const [id, style] of [["honda-civic-g11", "Coupe"], ["ford-mustang-g7", "Hatchback"], ["bmw-3-series-g7", "Coupe"], ["holden-commodore-g1", "Coupe"]]) {
    assert.ok(!is(id, style), `${id} was not sold as a ${style}`);
  }
  // Every car that shows under one of the shared words answers it either way.
  for (const c of cars) for (const v of ["Sedan", "Hatchback", "Coupe", "Wagon", "SUV", "Pickup Truck", "Minivan", "Van"]) {
    if (MATCH.body_style(c, v)) assert.ok(MATCH.car_class(c, v), `${c.id} ${v}`);
  }
  const lc = byId.get("lexus-lc-g1");
  assert.ok(validateCar({ ...lc, also_body_styles: ["Coupe"] }).length && validateCar({ ...lc, also_body_styles: ["SUV"] }).length, "repeats or unchecked styles are rejected");
  assert.ok(validateCar({ ...lc, also_body_styles: [] }).length, "an empty list is rejected");
});

test("current published cars satisfy schema invariants", () => {
  for (const car of cars) assert.deepEqual(validateCar(car), [], car.id);
});

/**
 * Two records must never share one Commons file.
 *
 * Found live, not hypothetically: the base Nissan Skyline R33 was wearing the
 * GT-R's photo, the base Cadillac CTS the CTS-V's, and a Renault Scenic was
 * showing a Renault Megane. The fetcher searches per record and has no idea
 * another record already took that file, so a shared file means at least one
 * of the two is wrong — usually the plain car showing its faster sibling,
 * which is exactly the distinction the dataset keeps separate records for.
 *
 * It survived visual review three times because a silver Megane and a silver
 * Scenic look alike at thumbnail size. The file name does not.
 */
test("no two published cars share the same source photo", () => {
  const credits = JSON.parse(fs.readFileSync(new URL("../data/image-credits.json", import.meta.url), "utf8"));
  const byFile = new Map();
  for (const [id, credit] of Object.entries(credits)) {
    if (!credit?.verified || !credit.source) continue;
    byFile.set(credit.source, [...(byFile.get(credit.source) ?? []), id]);
  }
  const shared = [...byFile].filter(([, ids]) => ids.length > 1);
  assert.deepEqual(shared.map(([, ids]) => ids.join(" + ")), []);
});

/** Every published image is on disk, and every file on disk is published. */
test("cars.json image_url and public/cars are in sync", () => {
  const dir = new URL("../public/cars/", import.meta.url);
  const onDisk = new Set(fs.readdirSync(dir));
  const referenced = new Set(cars.filter((c) => c.image_url).map((c) => c.image_url.replace("/cars/", "")));
  assert.deepEqual([...referenced].filter((f) => !onDisk.has(f)), [], "referenced but missing from disk");
  assert.deepEqual([...onDisk].filter((f) => !referenced.has(f)), [], "on disk but referenced by no car");
});

/**
 * Attribution is a licence condition, not a nicety: most of these files are
 * CC BY or CC BY-SA, which require naming the photographer. A published image
 * with no credit entry is a licence breach, so this guards /credits coverage.
 */
test("every published image has a verified credit entry", () => {
  const credits = JSON.parse(fs.readFileSync(new URL("../data/image-credits.json", import.meta.url), "utf8"));
  const missing = cars
    .filter((c) => c.image_url)
    .filter((c) => !credits[c.id]?.verified || !credits[c.id]?.artist)
    .map((c) => c.id);
  assert.deepEqual(missing, []);
});

/**
 * No car ships without a photo.
 *
 * A record with an empty image_url used to render as a plain text tile. That
 * made it a correct answer that showed the player nothing, and the standing
 * rule for this catalog is accurate data AND an accurate image — both, or the
 * car waits. Records without a photo live in data/incoming/needs-photo.json
 * and come back via `park-imageless-cars.mjs --restore` once one is verified.
 */
test("every car in the catalog has a photo", () => {
  const missing = cars.filter((car) => !car.image_url).map((car) => car.id);
  assert.deepEqual(missing, []);
});

/**
 * The two generated reports must list exactly the cars that are in the game.
 *
 * Both are local-only tracking aids and are gitignored, so this is a guard for
 * the machine that generates them, not for CI — on a fresh checkout the files
 * are absent and the test skips. That is the right place for it anyway: the
 * reports are regenerated and read locally, so local is where staleness bites.
 *
 * It earns its keep because these are reports, not sources of truth, which is
 * exactly why they rot — nothing breaks when they fall behind, so nobody
 * notices. CATALOG.md sat at 730 cars while the catalog reached 1,000, still
 * advertising a "73 awaiting an image" section that the no-photo-no-ship rule
 * had already emptied. A stale PHOTO-CHECK.md is worse: it silently omits the
 * newest cars, which are the ones that have had the least scrutiny.
 *
 *   npm run docs:refresh
 *
 * Checked on car ids and counts rather than byte equality, so editing the
 * generators' wording does not fail the suite.
 */
test("CATALOG.md and docs/PHOTO-CHECK.md cover exactly the cars in the game", (t) => {
  const path = (p) => new URL(`../${p}`, import.meta.url);
  const photoPath = path("docs/PHOTO-CHECK.md");
  const catalogPath = path("CATALOG.md");
  if (!fs.existsSync(photoPath) && !fs.existsSync(catalogPath)) {
    return t.skip("generated reports not present (gitignored) — nothing to check");
  }
  const inGame = cars.map((c) => c.id).sort();

  if (fs.existsSync(photoPath)) {
    const pictured = [
      ...fs.readFileSync(photoPath, "utf8")
        .matchAll(/<img src="\.\.\/public\/cars\/([^"]+)\.webp"/g),
    ].map((m) => m[1]).sort();
    assert.deepEqual(
      pictured.filter((id) => !inGame.includes(id)), [],
      "PHOTO-CHECK.md shows a car no longer in the game — run npm run docs:refresh",
    );
    assert.deepEqual(
      inGame.filter((id) => !pictured.includes(id)), [],
      "PHOTO-CHECK.md is missing a car in the game — run npm run docs:refresh",
    );
  }

  if (fs.existsSync(catalogPath)) {
    // CATALOG.md carries no ids, so hold it to the totals it advertises.
    const declared = /\*\*(\d+)\*\* cars across \*\*(\d+)\*\* makes/.exec(
      fs.readFileSync(catalogPath, "utf8"),
    );
    assert.ok(declared, "CATALOG.md has no car/make count line");
    assert.equal(Number(declared[1]), cars.length, "CATALOG.md car count is stale");
    assert.equal(
      Number(declared[2]),
      new Set(cars.map((c) => c.make)).size,
      "CATALOG.md make count is stale",
    );
  }
});

// ---------------------------------------------------------------------------
// Nameplates
//
// A guess is Make + Model. The autocomplete used to list one row per
// generation, labelled "(Gen N)" with no years — years are withheld because
// Decade is a live axis — so eleven unlabelled Honda Civics went into the list
// and eight of them were marked wrong. Measured over the schedule at the time:
// 80% of squares held a nameplate where some generations answered and some did
// not, and a player who knew the right car had a 44.5% chance of picking the
// right generation. These tests hold the collapsed rule in place.
// ---------------------------------------------------------------------------

const schedule = JSON.parse(
  fs.readFileSync(new URL("../data/grids.json", import.meta.url), "utf8"),
).grids;

const answersTo = (row, col) =>
  cars.filter((c) => answersSquare(c, row, col));

const eachSquare = (visit) => {
  for (const grid of schedule) {
    for (const row of grid.rows) for (const col of grid.columns) visit(grid, row, col);
  }
};

/**
 * The rule that keeps the collapse honest.
 *
 * Accepting a nameplate because *some* generation matches the row and *some
 * other* generation matches the column would make "Honda Civic" a correct
 * answer to squares no Civic ever satisfied — a 1983 hatchback and a 2006
 * front-driver are not one car. One record has to carry both facts.
 */
test("a nameplate answers a square only when one record satisfies both axes", () => {
  const row = { type: "body_style", value: "Hatchback", label: "Hatchback" };
  const col = { type: "drivetrain", value: "AWD", label: "AWD" };
  const g1 = { ...base, id: "fix-g1", generation: 1, body_style: "Hatchback", drivetrain: ["FWD"] };
  const g2 = { ...base, id: "fix-g2", generation: 2, body_style: "Sedan", drivetrain: ["AWD"] };
  assert.equal(firstAnswering([g1, g2], row, col), null, "split across two generations is not an answer");

  const g3 = { ...base, id: "fix-g3", generation: 3, body_style: "Hatchback", drivetrain: ["AWD"] };
  assert.equal(firstAnswering([g1, g2, g3], row, col)?.id, "fix-g3");

  // Lowest qualifying generation wins, so replaying an archived board shows the
  // same photo it showed the first time.
  const g0 = { ...base, id: "fix-g0", generation: 0, body_style: "Hatchback", drivetrain: ["AWD"] };
  assert.equal(firstAnswering([g0, g3], row, col)?.id, "fix-g0");
});

test("nameplates group every record exactly once, in generation order", () => {
  const groups = groupByNameplate(cars);
  assert.equal([...groups.values()].reduce((n, list) => n + list.length, 0), cars.length);
  assert.equal(groups.size, new Set(cars.map(nameplateKey)).size);
  for (const [key, list] of groups) {
    const gens = list.map((c) => c.generation);
    assert.deepEqual(gens, [...gens].sort((a, b) => a - b), `${key} is out of generation order`);
    assert.equal(new Set(list.map(nameplateKey)).size, 1, key);
  }
});

/**
 * The difficulty floor counts what a player can type.
 *
 * `minCell: 3` has always meant "three answers", and while the judge compared
 * records that was the same number. It is not any more: seven squares in the
 * schedule held three or more records that collapsed to fewer than three
 * nameplates, and 2026-11-22's `Diesel x Honda Motor` held five records that
 * were all Honda Civic — a square with exactly one answer.
 */
test("every scheduled square offers at least three distinct nameplates", () => {
  const thin = [];
  eachSquare((grid, row, col) => {
    const n = countNameplates(answersTo(row, col));
    if (n < 3) thin.push(`${grid.date} ${row.label} x ${col.label}: ${n}`);
  });
  assert.deepEqual(thin, []);
});

/**
 * Per-square counts are not enough: a nameplate is used up whole, so a grid
 * whose squares are each fillable can still be impossible to finish 9/9. This
 * is the check that had to be re-proved at nameplate level before the collapse
 * could ship — it passed on all 743 grids then scheduled, which is why no
 * regeneration was needed for solvability.
 */
test("every scheduled grid can be filled with nine distinct nameplates", () => {
  const broken = schedule
    .filter(
      (grid) =>
        !hasDistinctSolution(
          grid.rows.flatMap((row) =>
            grid.columns.map((col) => [...new Set(answersTo(row, col).map(nameplateKey))]),
          ),
        ),
    )
    .map((g) => g.date);
  assert.deepEqual(broken, []);
});

/**
 * Eligibility counts nameplates too, or a category can look well supported
 * while offering almost nothing to type. `brand:Infiniti` was the live case: 13
 * records but 7 nameplates, because every Infiniti in the catalog is a rebadged
 * Nissan sharing its nameplate. It was in 8 scheduled grids and produced the
 * worst squares in the whole schedule.
 */
test("category support counts nameplates, not records", () => {
  const twins = [
    { ...base, id: "twin-g1", generation: 1, model: "Twin", brands: ["Thin"] },
    { ...base, id: "twin-g2", generation: 2, model: "Twin", brands: ["Thin"] },
  ];
  const brandRow = coverage(twins, 2).parameters.find((p) => p.type === "brand" && p.value === "Thin");
  assert.equal(brandRow.count, 2, "two records");
  assert.equal(brandRow.nameplates, 1, "but one nameplate");
  assert.equal(brandRow.eligible, false, "so it does not clear a floor of 2");
});

/**
 * One car must be one row in the dropdown.
 *
 * A guess is make + model, so two spellings of one model are two rows for the
 * same car with nothing to choose between them. Found live once the dropdown
 * collapsed to nameplates: Nissan "Silvia", "Silvia / 200SX" and
 * "Silvia / 240SX" were three rows for one car, and Cadillac "De Ville" and
 * "DeVille" differed only in a space. 16 clusters in all, none of them visible
 * while the dropdown listed one row per generation.
 *
 * The slash form is the usual culprit, because it is how a car with two market
 * names gets recorded ("Micra / March"). That is fine on its own — plenty of
 * records keep it, like "Holden 48-215 / FJ" — and it is only a split when a
 * sibling record of the same make uses one of those names by itself. Market
 * names belong in `aliases`, which searchNameplates folds across a nameplate's
 * generations, so "march" still finds the Micra.
 *
 * When the two really are different cars that collided on a name — the Fiat
 * Ritmo hatchback against the Strada pickup, the 1963 Jeep Gladiator against
 * the 2020 one — the fix is to rename one, not to merge them.
 */
test("one car is one nameplate: no make has two names for the same model", () => {
  const norm = (s) => foldText(s).replace(/[^a-z0-9]/g, "");
  // The slash is part of the name here: a DB2/4 is a different car from a DB2.
  const ONE_NAME = new Set(["DB2/4"]);
  // Here the dash is the name: the 1955 Saab 93 and the 1998 9-3 are different
  // cars, and so are the 1959 95 and the 1997 9-5.
  const DIFFERENT_CARS = new Set(["Saab|9-3|93", "Saab|9-5|95"]);
  const parts = (n) => (ONE_NAME.has(n) ? [norm(n)] : n.split("/").map((x) => norm(x.trim())));
  const byMake = new Map();
  for (const car of cars) {
    if (!byMake.has(car.make)) byMake.set(car.make, new Set());
    byMake.get(car.make).add(car.model);
  }
  const splits = [];
  for (const [make, models] of byMake) {
    const names = [...models];
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        const [a, b] = [names[i], names[j]];
        if (DIFFERENT_CARS.has([make, ...[a, b].sort()].join("|"))) continue;
        if (norm(a) === norm(b)) {
          splits.push(`${make}: "${a}" and "${b}" differ only in punctuation`);
        } else if (parts(a).includes(norm(b)) || parts(b).includes(norm(a))) {
          splits.push(`${make}: "${a}" and "${b}" — one is a slash variant of the other`);
        }
      }
    }
  }
  assert.deepEqual(splits, [], "same car, two dropdown rows — unify the model name and move the other into aliases");
});

/**
 * Generation numbers have to be unique inside a nameplate, or "Gen 1" names two
 * different cars and `firstAnswering` picks between them on insertion order.
 *
 * This is the check that decided three of the renames above. Holden's
 * 1971-1980 Statesman and its 1990-1999 Statesman/Caprice are both `g1`, and
 * the 1963 and 2020 Jeep Gladiators are both `g1`, so merging those names —
 * the obvious fix for a split — would have produced exactly this fault.
 * They were renamed apart instead.
 *
 * Counted per make, because a `nameplate` override joins badges that number
 * their own generations: the Holden Astra g1 (a Nissan Pulsar) and the Opel
 * Astra g1 are both truthfully the first, and both are guessed as "Opel Astra".
 */
test("generations are unique within a nameplate", () => {
  const dupes = [];
  for (const [key, list] of groupByNameplate(cars)) {
    for (const make of new Set(list.map((c) => c.make))) {
      const gens = list.filter((c) => c.make === make).map((c) => c.generation);
      if (new Set(gens).size !== gens.length) {
        dupes.push(`${key} (${make}): ${gens.sort((a, b) => a - b).join(", ")}`);
      }
    }
  }
  assert.deepEqual(dupes, []);
});

test("a renamed car's old id still finds it, and is never used again", () => {
  const renamed = JSON.parse(fs.readFileSync("data/renamed-ids.json", "utf8"));
  const ids = new Set(cars.map((c) => c.id));
  for (const [old, current] of Object.entries(renamed)) {
    assert.ok(ids.has(current), `${old} points at ${current}, which does not exist`);
    assert.ok(!ids.has(old), `${old} was renamed; saved boards would show the wrong car`);
  }
});

/**
 * The autocomplete caps its list, so an exact name has to outrank an
 * incidental substring or the cap hides the car the player asked for.
 *
 * Measured before this existed: typing the exact words "Mitsubishi Lancer"
 * ranked the Lancer **ninth**, under seven Lancer Evolutions and a Lancer EX,
 * because matches were taken in catalog order. Twelve nameplates were below
 * rank 3 for their own name; now none are.
 */
test("an exact nameplate name outranks a name that merely contains it", () => {
  const text = (key, aliases = []) =>
    [key, ...aliases].flatMap((n) => [n, n.replace(/\s+/g, "")]).join(" ").toLowerCase();

  const lancer = matchRank("Mitsubishi Lancer", "Lancer", text("Mitsubishi Lancer"), "lancer");
  const evo = matchRank(
    "Mitsubishi Lancer Evolution X",
    "Lancer Evolution X",
    text("Mitsubishi Lancer Evolution X"),
    "lancer",
  );
  assert.ok(lancer > evo, `exact "Lancer" (${lancer}) must beat "Lancer Evolution X" (${evo})`);

  // A short model name is a substring of plenty of unrelated ones; the car
  // actually called ES still has to come first.
  const es = matchRank("Lexus ES", "ES", text("Lexus ES"), "es");
  const other = matchRank("Mercedes-Benz E-Class", "E-Class", text("Mercedes-Benz E-Class"), "es");
  assert.ok(es > other, `exact "ES" (${es}) must beat an incidental match (${other})`);

  // An alias is a whole word in the search text, so it beats a stray substring
  // but does not beat the car genuinely named that.
  const qashqai = matchRank("Nissan Qashqai", "Qashqai", text("Nissan Qashqai", ["Rogue Sport"]), "rogue");
  const rogue = matchRank("Nissan Rogue", "Rogue", text("Nissan Rogue"), "rogue");
  assert.ok(rogue > qashqai, "the car called Rogue outranks the one aliased Rogue Sport");
  assert.ok(qashqai > 1, "an alias match still beats a bare substring");
});

/**
 * A rebadge with the same model name is one record under its home brand, so
 * the other badge has to find it: "Acura Integra" returned nothing until
 * 2026-12-22. The bare brand must not, because Brand is a grid parameter and
 * the list would be its answer key.
 */
test("a car is found under its other badge, but not by that brand alone", () => {
  const keys = (q) => searchNameplates(q).map((np) => np.key);
  assert.equal(keys("Acura Integra")[0], "Honda Integra");
  assert.ok(keys("acura integ").includes("Honda Integra"));
  assert.ok(!keys("acura").includes("Honda Integra"));
  assert.ok(!keys("acura ").includes("Honda Integra"));
  assert.ok(!keys("acura integra").includes("Acura Integra"), "one car, one row");
});

/** A typo in `nameplate` would quietly create a car nobody can pair up. */
test("a nameplate override names a car that exists without it", () => {
  const own = new Set(cars.filter((c) => !c.nameplate).map(nameplateKey));
  for (const c of cars) if (c.nameplate) assert.ok(own.has(c.nameplate), `${c.id}: ${c.nameplate}`);
});

// Three answers per square says nothing about the correct cars being refused.
// On 2026-12-31 engine size was on live boards with data for 39 cars of 3,783.
test("every clue on a new board has data for nearly every car", () => {
  const cars = JSON.parse(fs.readFileSync(new URL("../data/cars.json", import.meta.url), "utf8"));
  const { grids } = JSON.parse(fs.readFileSync(new URL("../data/grids.json", import.meta.url), "utf8"));
  const used = new Set(grids.filter((g) => g.date >= "2027-01-01").flatMap((g) => [...g.rows, ...g.columns].map((p) => p.type)));
  // Blank on purpose for some cars: electric and rotary engines have no
  // cylinders, and an independent brand has no parent group.
  for (const type of ["cylinder_count", "parent_group"]) used.delete(type);
  for (const type of used) {
    const share = cars.filter((c) => VALUES[type](c).length).length / cars.length;
    assert.ok(share >= 0.95, `${type} is filled in for only ${Math.round(share * 100)}% of cars`);
  }
});

test("broad clues accept the narrower kind, never the reverse", () => {
  const car = { drivetrain: ["4WD"], transmission: ["CVT"], fuel_type: ["Plug-in Hybrid"], car_class: "Hypercar", body_style: "Coupe" };
  assert.ok(MATCH.drivetrain(car, "AWD") && MATCH.drivetrain({ drivetrain: ["AWD"] }, "4WD"));
  assert.ok(MATCH.transmission(car, "Automatic") && MATCH.fuel_type(car, "Hybrid") && MATCH.car_class(car, "Supercar"));
  assert.ok(!MATCH.transmission({ transmission: ["Automatic"] }, "CVT") && !MATCH.fuel_type({ fuel_type: ["Hybrid"] }, "Plug-in Hybrid"));
  assert.ok(!MATCH.car_class({ car_class: "Supercar", body_style: "Coupe" }, "Hypercar") && !MATCH.drivetrain({ drivetrain: ["RWD"] }, "AWD"));
});

test("search ignores accents", () => {
  assert.equal(searchNameplates("citroen c3")[0]?.key, "Citroën C3");
  assert.ok(searchNameplates("megane rs").some((np) => np.key === "Renault Mégane RS"));
});

// "GMC Sierra" stayed in the dropdown after its 2007-on trucks were merged into
// the Silverado, so it was refused for the 2010s and 2020s.
test("a name merged into its twin is merged completely or not at all", () => {
  const read = (f) => fs.readFileSync(new URL("../data/" + f, import.meta.url), "utf8");
  const source = new Map(JSON.parse(read("incoming/cargrid-cars.json")).map((c) => [c.id, c]));
  const merged = [...read("curation/rebadge-merges.txt").matchAll(/^\S+ <= (.+?) {2}\[/gm)].flatMap((m) => m[1].split(", "));
  const plates = groupByNameplate(cars);
  const partial = merged.filter((id) => {
    const from = source.get(id);
    const live = plates.get(nameplateKey({ ...from, make: canonicalMakeName(from.make) }));
    return live && !live.some((c) => c.production_start <= from.production_start + 1 && (c.production_end ?? 9999) >= (from.production_end ?? 9999) - 1);
  });
  assert.deepEqual(partial, [], "restore these, or remove the rest of the name");
});

test("the 1971 Demon and the modern one are both offered, and each answers its own years", () => {
  const found = searchNameplates("dodge demon");
  assert.deepEqual(found.map((np) => np.key).sort(), ["Dodge Challenger SRT Demon", "Dodge Demon"]);
  const modern = found.find((np) => np.key === "Dodge Challenger SRT Demon");
  const years = new Set(modern.cars.flatMap((c) => c.decades));
  assert.deepEqual([...years].sort(), ["2010s", "2020s"]);
});

test("an engine with years only answers the decades it was sold in", () => {
  const car = { decades: ["1990s", "2000s", "2010s"], engine_layouts: ["V8", "Inline-4"], fuel_type: ["Gasoline", "Diesel"], power_output_ranges: ["101-200", "201-300", "301-400"] };
  const v8 = { name: "V8", cylinders: 8 }, i4 = { name: "I4", cylinders: 4, fuel: "Diesel", start: 2017, end: 2022 };
  const ok = (powertrains, type, value, decade) => {
    const a = { type, value }, b = { type: "decade", value: decade }, c = { ...car, powertrains };
    assert.equal(answersSquare(c, a, b), answersSquare(c, b, a));
    return answersSquare(c, a, b);
  };
  assert.deepEqual(["1990s", "2000s", "2010s"].map((d) => ok([v8, i4], "cylinder_count", "4", d)), [false, false, true]);
  assert.equal(ok([v8, i4], "engine_layout", "Inline-4", "2000s"), false);
  assert.equal(ok([v8, i4], "engine_layout", "V8", "2000s"), true);
  // No years, or an engine that might be the one asked about: as before.
  assert.equal(ok([v8, { name: "I4", cylinders: 4 }], "cylinder_count", "4", "1990s"), true);
  assert.equal(ok([v8, i4], "fuel_type", "Diesel", "2000s"), true);
  assert.equal(ok([{ ...v8, fuel: "Gasoline" }, i4], "fuel_type", "Diesel", "2000s"), false);
  assert.equal(ok(undefined, "cylinder_count", "4", "1990s"), true);
  // Power needs one engine with that output on sale that decade, not a span.
  const weak = { name: "a", hp: [150, 250] }, strong = { name: "b", hp: [390, 400], start: 2015, end: null };
  assert.equal(ok([weak, strong], "power_output", "301-400", "2000s"), false);
  assert.equal(ok([weak, strong], "power_output", "301-400", "2010s"), true);
  assert.equal(ok([{ name: "a" }, strong], "power_output", "301-400", "2000s"), true);
});

test("the full-size GM vans had no 4-cylinder before 2017", () => {
  for (const id of ["chevrolet-express-g1", "gmc-savana-g1"]) {
    const answers = (decade) => answersSquare(cars.find((c) => c.id === id), { type: "cylinder_count", value: "4" }, { type: "decade", value: decade });
    assert.deepEqual(["1990s", "2000s", "2010s", "2020s"].map(answers), [false, false, true, true], id);
  }
});

test("a regular car never carries its performance version's engine", () => {
  const allowed = JSON.parse(fs.readFileSync(new URL("../data/curation/shared-power.json", import.meta.url), "utf8"));
  const clashes = new Map();
  for (const [car, version] of versionPairs(cars)) {
    const why = versionClash(car, version);
    if (why) clashes.set(`${car.id}|${version.id}`, why);
  }
  const fresh = [...clashes].filter(([k]) => !allowed[k]).map(([k, why]) => `${k}: ${why}`);
  assert.deepEqual(fresh, [], "trim the regular car, or explain the shared figure in data/curation/shared-power.json");
  assert.deepEqual(Object.keys(allowed).filter((k) => !clashes.has(k)), [], "no longer needed in shared-power.json");

  // The check itself has to notice a version's engine coming back.
  const taurus = { ...cars.find((c) => c.id === "ford-taurus-g6") }, sho = cars.find((c) => c.id === "ford-taurus-sho-g4");
  assert.ok(versionPairs([taurus, sho]).length && !versionClash(taurus, sho));
  assert.ok(versionClash({ ...taurus, power_output_hp_max: 365 }, sho));
  assert.ok(versionClash({ ...taurus, powertrains: [{ name: "3.5 EcoBoost SHO" }] }, sho));
});

test("typing a performance version or its nickname finds it first", () => {
  const first = (q) => searchNameplates(q)[0]?.key;
  for (const name of ["Volkswagen Golf GTI", "Volkswagen Golf R", "Alfa Romeo Giulia Quadrifoglio", "Ford Taurus SHO"]) {
    assert.equal(first(name), name);
    assert.equal(first(name.replace(/^(Volkswagen|Alfa Romeo|Ford) /, "")), name);
  }
  for (const [nick, name] of Object.entries({ CLS63: "Mercedes-AMG CLS 63", JCW: "MINI John Cooper Works", TBSS: "Chevrolet Trailblazer SS", "TrailBlazer SS": "Chevrolet Trailblazer SS", SHO: "Ford Taurus SHO", "500E": "Mercedes-Benz 500 E", "190E Cosworth": "Mercedes-Benz 190 E 2.3-16", "F430 Scuderia": "Ferrari 430 Scuderia", "F-Type SVR": "Jaguar F-TYPE R", Plaid: "Tesla Model S Plaid", "SRT-4": "Dodge Caliber SRT4" }))
    assert.ok(searchNameplates(nick).slice(0, 3).some((n) => n.key === name), `${nick} -> ${searchNameplates(nick).slice(0, 3).map((n) => n.key)}`);
});

const tracker = parseCsv(fs.readFileSync(new URL("../docs/engine-years.csv", import.meta.url), "utf8"));

test("the engine-year tracker matches the cars, and every year has a source", () => {
  const byId = new Map(cars.map((c) => [c.id, c]));
  const wrong = [], rows = new Set();
  for (const r of tracker) {
    const at = `${r.car} / ${r.engine}`, p = byId.get(r.car)?.powertrains?.find((p) => p.name === r.engine);
    rows.add(at);
    if (!["to check", "confirmed", "fixed", "no change needed", "can't confirm"].includes(r.status)) wrong.push(`${at}: status ${r.status}`);
    if (!byId.has(r.car) || (!p && r.engine !== "(none listed)")) { wrong.push(`${at}: not in cars.json`); continue; }
    const years = p?.start === undefined ? "," : `${p.start},${p.end ?? "now"}`;
    if (`${r["start year"]},${r["end year"]}` !== years) wrong.push(`${at}: years differ from cars.json`);
    if (p?.start !== undefined && !/^https:\/\//.test(r["source link"])) wrong.push(`${at}: no source`);
  }
  for (const c of cars) for (const p of c.powertrains ?? []) if (p.start !== undefined && !rows.has(`${c.id} / ${p.name}`)) wrong.push(`${c.id} / ${p.name}: not in the tracker`);
  assert.deepEqual(wrong, [], "run node scripts/engine-years.mjs sync");
});

test("a new car with more than one engine has years and a source for each", () => {
  const legacy = new Set(JSON.parse(fs.readFileSync(new URL("../data/curation/engine-years-legacy.json", import.meta.url), "utf8")));
  const sourced = new Set(tracker.filter((r) => /^https:\/\//.test(r["source link"])).map((r) => `${r.car}|${r.engine}`));
  const problems = (car) => {
    const engines = car.powertrains ?? [];
    if (legacy.has(car.id) || engines.length === 1) return [];
    if (!engines.length) return [`${car.id}: no engines listed`];
    return engines.filter((p) => p.start === undefined || !sourced.has(`${car.id}|${p.name}`)).map((p) => `${car.id}: ${p.name} needs years and a source`);
  };
  assert.deepEqual(cars.flatMap(problems), [], "see docs/ENGINE-YEARS.md");
  assert.equal(problems({ id: "new-car-g1", powertrains: [{ name: "a" }, { name: "b", start: 2000, end: 2001 }] }).length, 2);
  // The list of exempt cars was fixed on 2027-01-01 and may only shrink.
  assert.ok(legacy.size <= 2858, "never add a car to engine-years-legacy.json");
});

test("every car has a row and a source link in the car tracker", () => {
  const rows = new Map(parseCsv(fs.readFileSync(new URL("../docs/car-tracker.csv", import.meta.url), "utf8")).map((r) => [r.car, r]));
  const wrong = cars.filter((c) => !/^https:\/\//.test(rows.get(c.id)?.["source link"] ?? "")).map((c) => c.id);
  assert.deepEqual(wrong, [], "run node scripts/car-tracker.mjs fetch");
});

test("a plug-in hybrid engine may not be labelled as plain gasoline", () => {
  const car = structuredClone(cars.find((c) => c.powertrains?.some((p) => /PHEV/.test(p.name) && p.fuel === "Plug-in Hybrid") && c.fuel_type.includes("Gasoline")));
  assert.deepEqual(validateCar(car), []);
  car.powertrains.find((p) => /PHEV/.test(p.name)).fuel = "Gasoline";
  assert.ok(validateCar(car).some((e) => e.startsWith("plug-in hybrid labelled")));
});

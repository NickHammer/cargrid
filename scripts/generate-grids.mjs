/**
 * Generates the dated grid schedule into data/grids.json.
 *
 * Grids are pre-generated and committed rather than derived at runtime so that
 * archived grids stay stable when the car dataset changes, and so a human can
 * eyeball them before they go live.
 *
 * HOW A GRID IS BUILT
 * -------------------
 * By construction, not by guessing. An earlier version drew six categories at
 * random and threw the whole grid away if any of the nine squares held fewer
 * than `minCell` cars. That failed in two ways, both measured on this dataset:
 *
 *   - It got *less* reliable as the catalog grew. Every car added brings new
 *     eligible categories with it, and the number of possible combinations
 *     grows far faster than the number of workable ones: one workable grid per
 *     40 random draws at 100 cars, but one per 225 at 281. Only 37 of 120 days
 *     found a grid inside the 80-draw budget; the other 69% fell through to
 *     600- and 2000-draw retries.
 *   - It could not reach a third of the catalog at all. 35 of 96 eligible
 *     categories never appeared across 120 days, and Electric, Muscle Car and
 *     Wagon appeared in none of 730 days. Not because their grids do not exist
 *     — 883,559 workable grids do, 378 of them containing Electric — but
 *     because a random draw never lands on one.
 *
 * So the search was replaced rather than tuned:
 *
 *   1. Pair every two categories once and record whether their square works: at
 *      least `minCell` cars, and not a giveaway. ~2k comparisons, ~10ms.
 *   2. Each date gets a *featured* category from an even rotation, so every
 *      reachable category gets its turn no matter how common it is.
 *   3. Build grids around that category by only ever choosing partners the
 *      table says fit. All nine squares are then valid by construction, so
 *      nothing is built and discarded and the squares need no checking.
 *   4. Score the candidates and keep the best — which is what the scorer is
 *      good at, now that it chooses between real options instead of rating the
 *      one grid a random search happened to stumble onto.
 *
 * Cost: ~10ms of setup, then 1-2ms per day.
 *
 * Seeded off the date string, so a rerun reproduces the same grid for the same
 * date. Existing dates are kept untouched unless --force is passed, which makes
 * the script safe to re-run to extend the schedule.
 *
 * Usage:
 *   node scripts/generate-grids.mjs                      # fill 180 days from today
 *   node scripts/generate-grids.mjs --from 2026-10-22 --days 365
 *   node scripts/generate-grids.mjs --force              # regenerate every date
 *   node scripts/generate-grids.mjs --report             # category gap report, no writes
 */

import { readFileSync, writeFileSync, existsSync } from "fs";
import { fileURLToPath, pathToFileURL } from "url";
import { dirname, join } from "path";
import {
  MATCH,
  answersSquare,
  PAUSED_TYPES,
  VALUES,
  TIER,
  IDENTITY_TYPES,
  labelFor,
  nameplateKey,
  hasDistinctSolution,
} from "./grid-params.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const carsPath = join(__dirname, "../data/cars.json");
const gridsPath = join(__dirname, "../data/grids.json");

// ---------------------------------------------------------------------------
// Tuning. minSupport 8 / minCell 3 was picked by simulating a 365-day run
// against the current dataset: no unfillable days, median worst-cell of 6.
// ---------------------------------------------------------------------------

const CONFIG = {
  minSupport: 8,     // distinct nameplates a category needs to be eligible
  minCell: 3,        // distinct nameplates every square needs as answers
  maxSameType: 2,    // same category type per axis
  maxTier3: 1,       // "use sparingly" categories per grid
  maxTwinOverlap: 0.8, // two categories on one axis may share at most this much

  candidates: 60,    // grids built per day before scoring picks the best
  featureTries: 6,   // next-in-rotation categories to try if the first yields none
};

// Fallbacks for a date whose featured category — and the next few after it —
// cannot produce a grid at full strictness. Building more candidates and trying
// more featured categories comes FIRST, because that costs only time; loosening
// the fairness floor is the last resort. With construction replacing guesswork
// these rungs are close to dead code, which is the point: a failure now means
// no such grid exists, not that the search got unlucky.
const LADDER = [
  CONFIG,
  { ...CONFIG, candidates: 400, featureTries: 24 },
  { ...CONFIG, candidates: 400, featureTries: 96, minCell: 2 },
  { ...CONFIG, candidates: 400, featureTries: 96, minCell: 2, minSupport: 6 },
  { ...CONFIG, candidates: 400, featureTries: 96, minCell: 1, minSupport: 5, maxTier3: 2 },
];

// Day 0 of the featured-category rotation. Fixed so that a date's feature does
// not depend on which other dates happen to be in the file.
const ROTATION_EPOCH = "2020-01-01";

// How much to discourage the biggest categories in the five non-featured slots.
// The rotation guarantees breadth for the featured slot, but `min * 10` pulls
// the rest toward whatever covers the most cars, which put "2010s" (110 cars)
// in 52% of grids. Swept over the 731-day schedule; 22 was the knee of the
// curve, and it improves fairness rather than trading against it:
//
//   spread   2010s share   grids at the 3-answer floor
//        0           52%                            51
//       18           46%                            39
//       22           43%                            40
//       26           40%                            42
//       30           39%                            48
//
// Above ~26 the scorer starts accepting tight grids to chase small categories,
// which is the trade this is meant to avoid. Note this works only because the
// builder hands the scorer dozens of genuinely different valid grids — the same
// idea failed completely against the old random search, which had nothing to
// choose between.
const SPREAD = 22;

// ---------------------------------------------------------------------------
// Args
// ---------------------------------------------------------------------------

const argv = process.argv.slice(2);
const argOf = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const force = argv.includes("--force");
const report = argv.includes("--report");
const days = parseInt(argOf("--days", "180"), 10);
const from = argOf("--from", todayLocal());

function todayLocal() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function addDays(date, n) {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

function daysBetween(a, b) {
  const t = (s) => {
    const [y, m, d] = s.split("-").map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((t(b) - t(a)) / 86400000);
}

// ---------------------------------------------------------------------------
// Seeded RNG — xorshift32 over an FNV hash of the date, so each date is
// independent and reproducible.
// ---------------------------------------------------------------------------

function makeRng(seed) {
  let s = 2166136261;
  for (const ch of seed) {
    s ^= ch.charCodeAt(0);
    s = Math.imul(s, 16777619) >>> 0;
  }
  s = s || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5;  s >>>= 0;
    return s / 4294967296;
  };
}

/** Fisher-Yates on a copy, so callers can shuffle without surprises. */
function shuffled(list, rng) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ---------------------------------------------------------------------------
// Category pool
// ---------------------------------------------------------------------------

const toParam = (p) => ({ type: p.type, value: p.value, label: labelFor(p.type, p.value) });

function buildPool(cars, minSupport) {
  const pool = [];
  for (const type of Object.keys(VALUES)) {
    if (PAUSED_TYPES.has(type)) continue;
    // Support is counted in distinct NAMEPLATES, not records, because a guess
    // is Make + Model: a category backed by eight generations of two
    // nameplates offers a player two answers, not eight. Exactly one category
    // changes hands under this rule — brand:Infiniti, 13 records but 7
    // nameplates, because every Infiniti here is a rebadged Nissan sharing its
    // nameplate — and it drops out, which is right for a brand with seven
    // possible answers in total.
    const plates = new Map();
    for (const car of cars) {
      const plate = nameplateKey(car);
      for (const value of new Set(VALUES[type](car))) {
        let set = plates.get(value);
        if (!set) plates.set(value, (set = new Set()));
        set.add(plate);
      }
    }
    // A type with fewer than two eligible values cannot discriminate between
    // cars (e.g. "Brand still active" when almost everything qualifies).
    const eligible = [...plates].filter(([, set]) => set.size >= minSupport);
    if (eligible.length < 2) continue;
    for (const [value, set] of eligible) pool.push({ type, value, support: set.size });
  }
  return pool;
}

// ---------------------------------------------------------------------------
// The compatibility table
// ---------------------------------------------------------------------------

function popcount(x) {
  x -= (x >> 1) & 0x55555555;
  x = (x & 0x33333333) + ((x >> 2) & 0x33333333);
  x = (x + (x >> 4)) & 0x0f0f0f0f;
  return (x * 0x01010101) >> 24;
}

const worldCache = new Map();

/**
 * Everything the builder needs, computed once per (cars, config) pair: which
 * categories are eligible, which cars each covers, which pairs make a workable
 * square, and which categories can appear in a grid at all.
 *
 * Car membership is held as bitmasks so a square's size costs a few AND +
 * popcount operations instead of a Set intersection. The table grows with the
 * square of the category count rather than the car count, which is what keeps
 * it cheap as the catalog grows — 96 categories is ~2k pairs; ten times the
 * cars might be 300 categories and ~20k pairs, still milliseconds.
 */
function buildWorld(cars, config) {
  // The cached world carries its config, and `trioDistinct` reads
  // maxTwinOverlap off it, so that value belongs in the key. Every rung of the
  // relaxation ladder uses the same one today; leaving it out would silently
  // hand a later rung the first rung's threshold if that ever changed.
  const sig = `${config.minSupport}:${config.minCell}:${config.maxTwinOverlap}`;
  const hit = worldCache.get(sig);
  if (hit && hit.cars === cars) return hit;

  const pool = buildPool(cars, config.minSupport);
  const words = Math.ceil(cars.length / 32) || 1;
  const bits = pool.map((p) => {
    const mask = new Uint32Array(words);
    cars.forEach((car, i) => {
      if (MATCH[p.type](car, p.value)) mask[i >>> 5] |= 1 << (i & 31);
    });
    return mask;
  });
  const size = bits.map((mask) => {
    let n = 0;
    for (const w of mask) n += popcount(w);
    return n;
  });

  // Cars whose engines carry years can match both clues and still not answer
  // the square, so a decade is intersected through its own per-partner mask.
  const dated = cars.flatMap((car, i) => (car.powertrains?.some((p) => p.start !== undefined) ? [i] : []));
  const pairMasks = new Map();
  const both = (a, b) => {
    if (pool[a].type !== "decade" && pool[b].type !== "decade") return bits[b];
    const key = a * pool.length + b;
    let mask = pairMasks.get(key);
    if (!mask) {
      mask = bits[b].slice();
      for (const i of dated) if (!answersSquare(cars[i], pool[a], pool[b])) mask[i >>> 5] &= ~(1 << (i & 31));
      pairMasks.set(key, mask);
    }
    return mask;
  };

  const cellSize = (a, b) => {
    let n = 0;
    const other = both(a, b);
    for (let w = 0; w < words; w++) n += popcount(bits[a][w] & other[w]);
    return n;
  };
  // Which nameplate each car belongs to, as an index, so a square's distinct
  // answers can be counted without building a Set of strings for every pair.
  const plateIx = new Map();
  const plateOf = cars.map((car) => {
    const key = nameplateKey(car);
    let ix = plateIx.get(key);
    if (ix === undefined) plateIx.set(key, (ix = plateIx.size));
    return ix;
  });
  // Shared scratch, stamped with a counter instead of being cleared — clearing
  // would cost O(nameplates) on every one of the ~4,700 pair comparisons.
  const stamp = new Int32Array(plateIx.size);
  let stampGen = 0;

  /**
   * Walks the car bitmask intersection and visits each distinct nameplate in it
   * once. The intersection itself is unchanged and still a few AND operations;
   * only the set bits are then mapped to nameplates.
   */
  const eachPlate = (a, b, visit) => {
    stampGen++;
    const other = both(a, b);
    for (let w = 0; w < words; w++) {
      let word = bits[a][w] & other[w];
      while (word) {
        const lsb = word & -word;
        const plate = plateOf[(w << 5) + (31 - Math.clz32(lsb))];
        if (stamp[plate] !== stampGen) {
          stamp[plate] = stampGen;
          visit(plate);
        }
        word ^= lsb;
      }
    }
  };

  /** Distinct nameplates answering the square where a and b cross. */
  const cellPlates = (a, b) => {
    let n = 0;
    eachPlate(a, b, () => n++);
    return n;
  };

  // A square is workable when it offers enough answers AND neither category
  // implies the other — "every Audi is German" is a freebie, not a puzzle.
  //
  // "Enough answers" counts distinct NAMEPLATES, because a guess is Make +
  // Model and that is what a player can type. Seven squares in the schedule
  // held three or more records that collapsed to fewer than three nameplates,
  // and 2026-11-22's Diesel x Honda Motor held five records that were all
  // Honda Civic — a square whose only answer was "Honda Civic".
  //
  // The implication test stays on record counts on purpose: it asks whether
  // every car in one category also sits in the other, which is a fact about
  // records and still true however answers are counted.
  const works = (a, b) => {
    const s = cellSize(a, b);
    return cellPlates(a, b) >= config.minCell && s !== size[a] && s !== size[b];
  };

  const identityIx = [];
  const attributeIx = [];
  pool.forEach((p, i) => (IDENTITY_TYPES.has(p.type) ? identityIx : attributeIx).push(i));

  const compat = new Map(pool.map((_, i) => [i, new Set()]));
  let comparisons = 0;
  for (const a of identityIx) {
    for (const b of attributeIx) {
      comparisons++;
      if (!works(a, b)) continue;
      compat.get(a).add(b);
      compat.get(b).add(a);
    }
  }

  const world = {
    cars, config, pool, bits, size, words, compat, identityIx, attributeIx,
    comparisons, cellSize,
    widest: Math.max(...pool.map((p) => p.support), 1),
    /**
     * The distinct nameplates answering the square where categories a and b
     * cross, as nameplate indices.
     *
     * Nameplates rather than cars, which is what makes both the
     * perfect-matching check and the fairness score in `scoreOf` count what a
     * player can actually type. A nameplate is used up whole when it is
     * guessed, so two generations of one car cannot fill two cells, and a
     * square offering five Civics offers one answer.
     */
    members(a, b) {
      const out = [];
      eachPlate(a, b, (plate) => out.push(plate));
      return out;
    },
    cellPlates,
    /** Does every car in a also sit in b? Used to penalise flat axes. */
    contains(a, b) {
      for (let w = 0; w < words; w++) if (bits[a][w] & ~bits[b][w]) return false;
      return true;
    },
    /**
     * How alike two categories are, as shared cars over combined cars
     * (0 = nothing in common, 1 = the same set).
     *
     * Deliberately two-way. A one-way test ("is a inside b?") calls V6 a
     * duplicate of 6 cylinders, which it is not — 94 six-cylinder cars are not
     * V6, so the two columns ask different questions. It also calls V8 a
     * duplicate of Automatic, when Automatic holds 634 cars against V8's few
     * dozen and no player would confuse them.
     */
    similarity(a, b) {
      const inter = cellSize(a, b);
      const union = size[a] + size[b] - inter;
      return union === 0 ? 0 : inter / union;
    },
  };

  // Which categories can appear in a grid at all? Asking once here means an
  // impossible category (Plug-in Hybrid, with two partners where three are
  // needed) is reported as a data gap instead of silently never showing up.
  world.reachable = pool
    .map((_, i) => i)
    .filter((i) => build(world, i, makeRng(`reach:${pool[i].type}:${pool[i].value}`), 1).length > 0);

  // A fixed shuffle, so consecutive days do not feature three brands in a row.
  // Recomputed when the eligible set changes, which shifts *future* features
  // only — dates already in grids.json are kept as they are.
  world.rotation = shuffled(world.reachable, makeRng("cargrid:rotation"));

  worldCache.set(sig, world);
  return world;
}

// Can 9 *distinct* nameplates fill the 9 squares? `hasDistinctSolution` lives in
// src/lib/nameplates.mjs, shared with both validators — three copies of this
// matching used to exist, and a generator that disagrees with its validator
// builds schedules that fail their own check. It is the only validity check
// left here: the compatibility table already guarantees every square has enough
// answers, and `world.members` hands it nameplates rather than cars.

// ---------------------------------------------------------------------------
// Building grids around a featured category
// ---------------------------------------------------------------------------

/**
 * Two categories on the SAME axis must not be interchangeable.
 *
 * `maxSameType` does not catch this, because the clash is across types: "SUV"
 * is both a body_style and a car_class, "Electric" both an engine_layout and a
 * fuel_type. A trio drawn from both lists renders as `SUV | Inline-4 | SUV` —
 * two columns the player cannot tell apart. 11 of 736 scheduled grids had such
 * a pair before this check existed.
 *
 * Cross-axis duplicates need no check: their square would be the whole of both
 * categories, which the compatibility table already rejects as a giveaway.
 */
function trioDistinct(world, trio) {
  const labels = new Set();
  for (const i of trio) {
    const label = labelFor(world.pool[i].type, world.pool[i].value);
    if (labels.has(label)) return false;
    labels.add(label);
  }
  // Different labels can still cover the same cars, which makes two columns
  // ask the same question — a 3x3 grid with only two real columns.
  //
  // This used to demand the two sets be EXACTLY equal, and that bar was too
  // high to be useful: "Ford" (24 cars) and "Ford Motor Company" (25) differ by
  // the single Lincoln Continental, so they passed, and 2026-11-02 shipped with
  // Ford and Ford Motor Company side by side. Across the 742-day schedule the
  // exact test missed 65 days, all from four pairs that are plainly two names
  // for one idea: Asian/Japanese (328 cars shared, 38 days), 4 cylinders/
  // Inline-4 (323 shared, 24 days), Ford/Ford Motor Company and Jaguar/Tata
  // Motors.
  //
  // `maxTwinOverlap` sits at 0.8 because the data leaves a wide gap there: the
  // four bad pairs score 0.90-0.96 and the next pair down is 6 cylinders/V6 at
  // 0.71, so the cut-off is not balanced on a knife edge. 6 cylinders/V6 is the
  // closest thing still allowed, and it stays because Inline-6 and Flat-6 make
  // it a real distinction.
  for (let x = 0; x < trio.length; x++) {
    for (let y = x + 1; y < trio.length; y++) {
      if (world.similarity(trio[x], trio[y]) > world.config.maxTwinOverlap) return false;
    }
  }
  return true;
}

/** Tier-3 count for a trio, or -1 if it breaks the same-type or distinctness limits. */
function trioCost(world, trio, maxSameType) {
  const perType = new Map();
  let tier3 = 0;
  for (const i of trio) {
    const t = world.pool[i].type;
    perType.set(t, (perType.get(t) ?? 0) + 1);
    if (TIER[t] === 3) tier3++;
  }
  for (const n of perType.values()) if (n > maxSameType) return -1;
  if (!trioDistinct(world, trio)) return -1;
  return tier3;
}

/**
 * Builds up to `want` valid grids that contain `featured`, choosing partners
 * only from the compatibility table. Walks candidate pairs for the featured
 * category's own axis in shuffled order and takes a few partner trios from
 * each, so the candidates come from across the space rather than all sharing
 * one pair.
 */
function build(world, featured, rng, want) {
  const { pool, compat, config } = world;
  const onIdentity = IDENTITY_TYPES.has(pool[featured].type);
  const ownSide = onIdentity ? world.identityIx : world.attributeIx;
  const found = [];
  const perPair = Math.max(2, Math.ceil(want / 8));

  // Pairs to join the featured category on its own axis.
  const mates = ownSide.filter((i) => i !== featured);
  const pairs = [];
  for (let i = 0; i < mates.length; i++) {
    for (let j = i + 1; j < mates.length; j++) pairs.push([mates[i], mates[j]]);
  }

  for (const [a, b] of shuffled(pairs, rng)) {
    const mine = [featured, a, b];
    const tier3Mine = trioCost(world, mine, config.maxSameType);
    if (tier3Mine < 0) continue;

    // Only categories that fit all three of this axis can form the other axis.
    const common = [...compat.get(featured)].filter(
      (x) => compat.get(a).has(x) && compat.get(b).has(x)
    );
    if (common.length < 3) continue;

    const opts = shuffled(common, rng);
    let takenHere = 0;
    for (let i = 0; i < opts.length && takenHere < perPair; i++) {
      for (let j = i + 1; j < opts.length && takenHere < perPair; j++) {
        for (let k = j + 1; k < opts.length && takenHere < perPair; k++) {
          const theirs = [opts[i], opts[j], opts[k]];
          const tier3Theirs = trioCost(world, theirs, config.maxSameType);
          if (tier3Theirs < 0 || tier3Mine + tier3Theirs > config.maxTier3) continue;

          const identityTrio = onIdentity ? mine : theirs;
          const attributeTrio = onIdentity ? theirs : mine;
          const cells = [];
          for (const r of identityTrio) {
            for (const c of attributeTrio) cells.push(world.members(r, c));
          }
          if (!hasDistinctSolution(cells)) continue;

          found.push({ identityTrio, attributeTrio, cells });
          takenHere++;
          if (found.length >= want) return found;
        }
      }
    }
  }
  return found;
}

/** Ordered pairs on one axis where one category is contained in another. */
function axisOverlap(world, axis) {
  let n = 0;
  for (const a of axis) {
    for (const b of axis) {
      if (a !== b && world.contains(a, b)) n++;
    }
  }
  return n;
}

function scoreOf(world, candidate) {
  const counts = candidate.cells.map((c) => c.length);
  const min = Math.min(...counts);
  const avg = counts.reduce((s, n) => s + n, 0) / 9;
  const all = [...candidate.identityTrio, ...candidate.attributeTrio];
  const tierBonus = all.reduce((s, i) => {
    const tier = TIER[world.pool[i].type];
    return s + (tier === 1 ? 3 : tier === 2 ? 1 : 0);
  }, 0);
  // Penalise axes whose categories shadow each other: Audi and German as two
  // rows is legal but makes for a flat puzzle.
  const overlap =
    axisOverlap(world, candidate.identityTrio) + axisOverlap(world, candidate.attributeTrio);
  // Lean against the broadest categories, so the slots the rotation does not
  // control still vary. Measured against `widest` so the term does not drift as
  // the catalog grows.
  const bulk = all.reduce((s, i) => s + world.pool[i].support / world.widest, 0);
  return { score: min * 10 + avg + tierBonus - overlap * 4 - SPREAD * bulk, min, avg };
}

function generateForDate(cars, date, config) {
  const world = buildWorld(cars, config);
  const size = world.rotation.length;
  if (!size) return null;

  const rng = makeRng(`cargrid:${date}`);
  const slot = ((daysBetween(ROTATION_EPOCH, date) % size) + size) % size;

  // The date's own featured category first, then the next few in the rotation.
  // Trying a different feature is always better than loosening the puzzle, so
  // this happens before the caller drops to the next ladder rung.
  for (let step = 0; step < config.featureTries; step++) {
    const featured = world.rotation[(slot + step) % size];
    const candidates = build(world, featured, rng, config.candidates);
    if (!candidates.length) continue;

    let best = null;
    for (const candidate of candidates) {
      const s = scoreOf(world, candidate);
      if (!best || s.score > best.score) best = { candidate, ...s };
    }
    // One axis leans identity (Brand/Country/Decade), the other attribute — the
    // soft guideline in CLAUDE.md. Which axis gets which alternates by date.
    const identityOnRows = rng() < 0.5;
    const rows = identityOnRows ? best.candidate.identityTrio : best.candidate.attributeTrio;
    const cols = identityOnRows ? best.candidate.attributeTrio : best.candidate.identityTrio;
    return {
      rows: rows.map((i) => world.pool[i]),
      cols: cols.map((i) => world.pool[i]),
      featured: world.pool[featured].value,
      featuredOffset: step,
      score: best.score,
      min: best.min,
      avg: Number(best.avg.toFixed(1)),
    };
  }
  return null;
}

export { buildPool, buildWorld, build, generateForDate, CONFIG, LADDER, toParam };

// ---------------------------------------------------------------------------
// Run — skipped when this module is imported, so simulations can exercise the
// real generator rather than a copy that might drift from it.
// ---------------------------------------------------------------------------

const invokedDirectly =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (invokedDirectly) main();

function main() {
  const cars = JSON.parse(readFileSync(carsPath, "utf8"));

  if (report) {
    printGapReport(cars);
    return;
  }

  const existing = existsSync(gridsPath)
    ? JSON.parse(readFileSync(gridsPath, "utf8"))
    : { grids: [] };
  const byDate = new Map(force ? [] : existing.grids.map((g) => [g.date, g]));

  const started = Date.now();
  let made = 0, kept = 0, relaxed = 0, substituted = 0, failed = 0;

  for (let i = 0; i < days; i++) {
    const date = addDays(from, i);
    if (byDate.has(date)) { kept++; continue; }

    let grid = null, rung = 0;
    for (; rung < LADDER.length && !grid; rung++) grid = generateForDate(cars, date, LADDER[rung]);

    if (!grid) {
      console.log(`x ${date} — no solvable grid found`);
      failed++;
      continue;
    }
    // Rungs 1-2 only work harder at full strictness; rung 3+ actually loosens.
    if (rung > 2) {
      relaxed++;
      console.log(`  ~ ${date} needed relaxation level ${rung - 2}`);
    }
    if (grid.featuredOffset > 0) substituted++;

    byDate.set(date, {
      id: `grid-${date}`,
      date,
      rows: grid.rows.map(toParam),
      columns: grid.cols.map(toParam),
      featured: grid.featured,
      minCandidates: grid.min,
      avgCandidates: grid.avg,
    });
    made++;
  }

  const grids = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  writeFileSync(gridsPath, JSON.stringify({ config: CONFIG, grids }, null, 2));

  console.log(
    `\n${made} generated in ${Date.now() - started}ms, ${kept} kept, ` +
      `${substituted} used a substitute feature, ${relaxed} relaxed, ${failed} failed.`
  );
  console.log(`Schedule now covers ${grids.length} days: ${grids[0]?.date} -> ${grids.at(-1)?.date}`);
}

/**
 * The compatibility table doubles as a data-collection to-do list: a category
 * that cannot reach three partners cannot appear in any grid, and this says
 * exactly how far short it is rather than letting it silently vanish.
 */
function printGapReport(cars) {
  const world = buildWorld(cars, CONFIG);
  // The same label can be two different categories — "Electric" is both a fuel
  // type and an engine layout, "Wagon" both a body style and a car class — so
  // the type has to be printed or the report reads as duplicated rows.
  const rows = world.pool.map((p, i) => ({
    value: `${p.value} (${p.type})`,
    support: p.support,
    partners: world.compat.get(i).size,
    reachable: world.reachable.includes(i),
  }));
  console.log(
    `${cars.length} cars (${new Set(cars.map(nameplateKey)).size} nameplates), ` +
      `${world.pool.length} eligible categories, ` +
      `${world.comparisons} pair comparisons.`
  );
  console.log(`Reachable: ${world.reachable.length}/${world.pool.length}\n`);

  const dead = rows.filter((r) => !r.reachable);
  if (dead.length) {
    console.log("UNREACHABLE — cannot appear in any grid (needs 3 workable partners):");
    for (const r of dead) {
      console.log(
        `  ${r.value.padEnd(34)} ${String(r.support).padStart(4)} plates  ` +
          `${r.partners} partner(s) — short by ${Math.max(0, 3 - r.partners)}`
      );
    }
    console.log("");
  }
  const thin = rows
    .filter((r) => r.reachable && r.partners <= 6)
    .sort((a, b) => a.partners - b.partners);
  if (thin.length) {
    console.log("THIN — reachable but fragile; losing a partner would kill these:");
    for (const r of thin) {
      console.log(
        `  ${r.value.padEnd(34)} ${String(r.support).padStart(4)} plates ${r.partners} partners`
      );
    }
  }
}

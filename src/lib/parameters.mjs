/**
 * Shared by the browser, generator, coverage reports and validator.
 * No filesystem or network dependencies: facts ship as static JSON.
 *
 * `pop_culture` and `price_at_launch` were retired as grid axes on 2026-11-03.
 * Both failed on data, not on idea. Pop Culture had 7 cars of the 730 filled
 * in, so it never cleared the eligibility floor and appeared in zero of 742
 * scheduled grids — a declared type that could not appear. Price at Launch had
 * 50 of 730 priced, and the squares it did reach asked a player to know what a
 * 1994 saloon cost, which is recall, not reasoning. **The car fields stay**:
 * `pop_culture` and `price_at_launch_usd` are still real facts on the records
 * and still schema-checked. Only the axes are gone. Re-adding either means
 * filling in the data first — a few hundred records, not a few lines here.
 */

/** @type {Record<import('./types').ParameterType, (car: import('./types').Car, value: string) => boolean>} */
export const MATCH = {
  brand: (c, v) => c.brands.includes(v),
  country_of_origin: (c, v) => c.country_of_origin === v,
  decade: (c, v) => c.decades.includes(v),
  engine_layout: (c, v) => c.engine_layouts.includes(v),
  body_style: (c, v) => bodyStyleValues(c).includes(v),
  drivetrain: (c, v) => drivetrainValues(c).includes(v),
  car_class: (c, v) => carClassValues(c).includes(v),
  power_output: (c, v) => c.power_output_ranges.includes(v),
  transmission: (c, v) => transmissionValues(c).includes(v),
  fuel_type: (c, v) => fuelTypeValues(c).includes(v),
  manufacturer_still_active: (c, v) => String(c.manufacturer_still_active) === v,
  aspiration: (c, v) => powertrainValues(c).includes(v),
  engine_position: (c, v) => c.engine_position === v,
  displacement: (c, v) => displacementValues(c).includes(v),
  cylinder_count: (c, v) => cylinderValues(c).includes(v),
  region: (c, v) => regionValues(c).includes(v),
  parent_group: (c, v) => parentGroupValues(c).includes(v),
};

/**
 * The main body style, then any others that generation was also sold in, so a
 * Mustang answers both Coupe and Convertible.
 *
 * @param {import('./types').Car} car
 * @returns {string[]}
 */
function bodyStyleValues(car) {
  return [car.body_style, ...(car.also_body_styles ?? [])];
}

/** Words that are both a body style and a class, shown under the same label. */
const BODY_CLASSES = ["Sedan", "Hatchback", "Coupe", "Wagon", "SUV", "Pickup Truck"];

/**
 * The curated class, plus any body style that is also a class. A player sees
 * only the word "Coupe" and cannot tell which kind a board means, so a car that
 * answers the body style has to answer the class too. A hypercar is also a
 * supercar, but not the other way round.
 *
 * @param {import('./types').Car} car
 * @returns {string[]}
 */
function carClassValues(car) {
  const values = [car.car_class, ...bodyStyleValues(car).filter((v) => BODY_CLASSES.includes(v))];
  return withImplied(values, { Hypercar: ["Supercar"] });
}

/**
 * Adds the broader words a value also counts as. The records keep the exact
 * word; only the clue is generous, so a Prius (CVT) answers "Automatic" while
 * an ordinary automatic still does not answer "CVT".
 *
 * @param {string[]} values
 * @param {Record<string, string[]>} implied
 * @returns {string[]}
 */
function withImplied(values, implied) {
  return [...new Set(values.flatMap((v) => [v, ...(implied[v] ?? [])]))];
}

/** Carmakers use AWD and 4WD loosely, so each answers the other.
 * @param {import('./types').Car} car */
function drivetrainValues(car) {
  return withImplied(car.drivetrain, { AWD: ["4WD"], "4WD": ["AWD"] });
}

/** @param {import('./types').Car} car */
function transmissionValues(car) {
  return withImplied(car.transmission, { CVT: ["Automatic"] });
}

/** @param {import('./types').Car} car */
function fuelTypeValues(car) {
  return withImplied(car.fuel_type, { "Plug-in Hybrid": ["Hybrid"] });
}

/** @type {Record<import('./types').ParameterType, (car: import('./types').Car) => string[]>} */
export const VALUES = {
  brand: (c) => c.brands,
  country_of_origin: (c) => [c.country_of_origin],
  decade: (c) => c.decades,
  engine_layout: (c) => c.engine_layouts,
  body_style: bodyStyleValues,
  drivetrain: drivetrainValues,
  car_class: carClassValues,
  power_output: (c) => c.power_output_ranges,
  transmission: transmissionValues,
  fuel_type: fuelTypeValues,
  manufacturer_still_active: (c) => [String(c.manufacturer_still_active)],
  aspiration: powertrainValues,
  engine_position: (c) => c.engine_position ? [c.engine_position] : [],
  displacement: displacementValues,
  cylinder_count: cylinderValues,
  region: regionValues,
  parent_group: parentGroupValues,
};

/**
 * Continent-level origin, derived from `country_of_origin` rather than stored,
 * so it cannot drift from it.
 *
 * This exists because the identity axis was the narrowest part of the game:
 * every grid needs three identity categories and there were only three types to
 * draw them from (brand, country, decade). Region adds breadth where it is
 * scarcest. Country implies region — every German car is European — so those
 * squares are rejected as giveaways by the generator's implied-cell rule, and
 * two of them on one axis take the overlap penalty.
 *
 * An unmapped country yields no region, which is the safe direction: a new
 * country simply has no region until it is added here.
 */
const REGION_BY_COUNTRY = {
  American: "North American",
  Austrian: "European",
  British: "European",
  Croatian: "European",
  Czech: "European",
  Danish: "European",
  Dutch: "European",
  French: "European",
  German: "European",
  Italian: "European",
  Romanian: "European",
  Russian: "European",
  Swedish: "European",
  Chinese: "Asian",
  Japanese: "Asian",
  "South Korean": "Asian",
  Vietnamese: "Asian",
  Australian: "Oceanian",
};

/** @param {import('./types').Car} car */
function regionValues(car) {
  const region = REGION_BY_COUNTRY[car.country_of_origin];
  return region ? [region] : [];
}

/**
 * Corporate parent, era-aware.
 *
 * Each brand maps to one or more spans of years under a group. A car matches a
 * span when its production years OVERLAP it, so a record that straddles a
 * handover legitimately carries both groups — a 2015–2020 Opel was built under
 * General Motors and under Stellantis, and answers either square.
 *
 * `from` and `to` are both inclusive, and either may be omitted to mean
 * "always". A brand with no entry has no parent group.
 *
 * WHY ERA-AWARE. This used to be a flat brand -> group map read as "who owns
 * the marque today". That made a 1985 Opel Kadett answer Stellantis, a company
 * formed in 2021, and a 1960 Volvo answer Geely. Spans fix that without losing
 * coverage: the 1985 Opel answers General Motors, which is who actually built
 * it, and a 2005 Volvo answers Ford Motor Company rather than nothing.
 *
 * TWO KINDS OF BRAND, and the distinction is load-bearing:
 *
 *   - A brand the group was BUILT FROM keeps the group for its whole history,
 *     because the family was named after it rather than acquiring it. Nissan,
 *     Renault and Mitsubishi are all named in Renault-Nissan-Mitsubishi, so a
 *     1970 Datsun 240Z carries it even though the Alliance dates from 1999.
 *     Peugeot, Citroen, Fiat and Chrysler are the companies Stellantis was
 *     assembled from, so their marques carry it throughout.
 *   - A brand ACQUIRED INTO someone else's family is bounded to the years that
 *     family held it: Volvo, Jaguar, Porsche, Skoda, SEAT, Kia, Opel, Alfa
 *     Romeo, Maserati and the rest below.
 *
 *   Reading it the other way — strictly by ownership date, with no exception
 *   for constituents — strips 151 records, 107 of them Japanese, and shrinks
 *   Renault-Nissan-Mitsubishi by about 40%. That is more literal than useful.
 *
 * Only genuine multi-marque parents are listed. A brand whose parent owns no
 * other marque in this catalog would produce a group holding exactly that
 * brand's cars, which is a duplicate category rather than a new one — which is
 * why MG is absent despite SAIC owning several marques elsewhere.
 *
 * Deliberate exclusions:
 *   - Subaru and Mazda. Toyota holds minority stakes (~20% and ~5%); neither is
 *     a subsidiary, and folding them into "Toyota Group" would be wrong.
 *   - Bugatti. Majority-owned by Bugatti Rimac since 2021, and its one record
 *     postdates the VW Group years.
 *   - Ferrari, McLaren, Tesla, Rivian, Rimac, BYD, Koenigsegg, Pagani, Isuzu,
 *     Suzuki, TVR — independent, or sole marque of their owner.
 *   - Austin-Healey, Bertone, Polski Fiat, Dino. The chain to any modern owner
 *     is broken or disputed; a guess here would be worse than a blank.
 */
const PARENT_GROUP_SPANS = {
  // --- Constituents: named in or built into the group, so no bound ---
  Volkswagen: [{ group: "VW Group" }],
  Audi: [{ group: "VW Group", from: 1965 }],

  Peugeot: [{ group: "Stellantis" }],
  "Citroën": [{ group: "Stellantis" }],
  Fiat: [{ group: "Stellantis" }],
  Chrysler: [{ group: "Stellantis" }],
  Dodge: [{ group: "Stellantis" }],
  Plymouth: [{ group: "Stellantis" }],
  Eagle: [{ group: "Stellantis" }],
  Ram: [{ group: "Stellantis" }],
  SRT: [{ group: "Stellantis" }],
  // Jeep and Willys are one lineage — Willys-Overland to Kaiser to AMC to
  // Chrysler in 1987 — and it ends inside Stellantis, so it carries throughout.
  Jeep: [{ group: "Stellantis" }],
  Willys: [{ group: "Stellantis" }],

  Buick: [{ group: "General Motors" }],
  Chevrolet: [{ group: "General Motors" }],
  GMC: [{ group: "General Motors" }],
  Pontiac: [{ group: "General Motors" }],
  Cadillac: [{ group: "General Motors" }],
  Holden: [{ group: "General Motors" }],
  Saturn: [{ group: "General Motors" }],
  Geo: [{ group: "General Motors" }],

  Ford: [{ group: "Ford Motor Company" }],
  Lincoln: [{ group: "Ford Motor Company" }],
  Mercury: [{ group: "Ford Motor Company" }],
  Merkur: [{ group: "Ford Motor Company" }],
  Continental: [{ group: "Ford Motor Company" }],

  Honda: [{ group: "Honda Motor" }],
  Acura: [{ group: "Honda Motor" }],

  Nissan: [{ group: "Renault-Nissan-Mitsubishi" }],
  Datsun: [{ group: "Renault-Nissan-Mitsubishi" }],
  Infiniti: [{ group: "Renault-Nissan-Mitsubishi" }],
  Renault: [{ group: "Renault-Nissan-Mitsubishi" }],
  Mitsubishi: [{ group: "Renault-Nissan-Mitsubishi" }],

  BMW: [{ group: "BMW Group" }],
  Hyundai: [{ group: "Hyundai Motor Group" }],
  Toyota: [{ group: "Toyota Motor" }],
  Lexus: [{ group: "Toyota Motor" }],
  Scion: [{ group: "Toyota Motor" }],
  "Mercedes-Benz": [{ group: "Mercedes-Benz Group" }],
  "Mercedes-AMG": [{ group: "Mercedes-Benz Group" }],

  // --- Acquired: bounded to the years the family actually held the marque ---
  Bentley: [{ group: "VW Group", from: 1998 }],
  Lamborghini: [
    { group: "Stellantis", from: 1987, to: 1994 }, // Chrysler owned it outright
    { group: "VW Group", from: 1998 },
  ],
  Porsche: [{ group: "VW Group", from: 2012 }],
  Skoda: [{ group: "VW Group", from: 1991 }],
  SEAT: [{ group: "VW Group", from: 1986 }],

  Lancia: [{ group: "Stellantis", from: 1969 }],
  "Alfa Romeo": [{ group: "Stellantis", from: 1986 }],
  // Citroen owned Maserati 1968-75, then De Tomaso held it privately until
  // Fiat bought in. Both windows land in the Stellantis lineage; the gap does
  // not, so it is two spans rather than one.
  Maserati: [
    { group: "Stellantis", from: 1968, to: 1975 },
    { group: "Stellantis", from: 1993 },
  ],
  Opel: [
    { group: "General Motors", to: 2017 },
    { group: "Stellantis", from: 2017 },
  ],
  Vauxhall: [
    { group: "General Motors", to: 2017 },
    { group: "Stellantis", from: 2017 },
  ],
  Daewoo: [{ group: "General Motors", from: 2002 }],

  MINI: [{ group: "BMW Group", from: 2001 }],
  "Rolls-Royce": [{ group: "BMW Group", from: 2003 }],
  Kia: [{ group: "Hyundai Motor Group", from: 1998 }],

  // Ford's Premier Automotive Group years are real and worth keeping: a 2005
  // Volvo S40 shares its platform with the Focus.
  Volvo: [
    { group: "Ford Motor Company", from: 1999, to: 2010 },
    { group: "Geely", from: 2010 },
  ],
  Jaguar: [
    { group: "Ford Motor Company", from: 1989, to: 2008 },
    { group: "Tata Motors", from: 2008 },
  ],
  "Land Rover": [
    { group: "BMW Group", from: 1994, to: 2000 },
    { group: "Ford Motor Company", from: 2000, to: 2008 },
    { group: "Tata Motors", from: 2008 },
  ],
  "Aston Martin": [{ group: "Ford Motor Company", from: 1994, to: 2007 }],

  Dacia: [{ group: "Renault-Nissan-Mitsubishi", from: 1999 }],
};

/**
 * Every group that owned the car's brand at any point while it was being
 * built. `production_end: null` means still in production, so the span runs to
 * Infinity rather than a hard-coded current year, which keeps grid generation
 * deterministic.
 *
 * @param {import('./types').Car} car
 */
function parentGroupValues(car) {
  const start = car.production_start;
  const end = car.production_end ?? Infinity;
  return [...new Set(car.brands.flatMap((brand) =>
    (PARENT_GROUP_SPANS[brand] ?? [])
      .filter((s) => end >= (s.from ?? -Infinity) && start <= (s.to ?? Infinity))
      .map((s) => s.group),
  ))];
}

// Exact cc boundaries; electric cars never acquire a fictional 0 L engine.
export const DISPLACEMENT_BUCKETS = [
  { value: "0-2000", min: 0, max: 2000, label: "Up to 2.0 L" },
  { value: "2000-3000", min: 2000, max: 3000, label: "Over 2.0–3.0 L" },
  { value: "3000-4000", min: 3000, max: 4000, label: "Over 3.0–4.0 L" },
  { value: "4000-5000", min: 4000, max: 5000, label: "Over 4.0–5.0 L" },
  { value: "5000+", min: 5000, max: Infinity, label: "Over 5.0 L" },
];

/** @param {import('./types').Car} car */
function powertrainValues(car) {
  return [...new Set((car.powertrains ?? []).flatMap((p) => p.aspiration ? [p.aspiration] : []))];
}

/** @param {import('./types').Car} car */
export function displacementValues(car) {
  return DISPLACEMENT_BUCKETS.filter((b) =>
    (car.powertrains ?? []).some((p) =>
      typeof p.displacement_cc === "number" && p.displacement_cc > b.min && p.displacement_cc <= b.max
    )
  ).map((b) => b.value);
}

/**
 * "Inline-4" -> 4. Undefined for layouts without cylinders, such as Electric.
 *
 * @param {string} layout
 * @returns {number | undefined}
 */
function cylindersOf(layout) {
  if (layout === "Single-cylinder") return 1;
  const match = /^(?:V|W|Inline-|Flat-)(\d+)$/.exec(layout);
  return match ? Number(match[1]) : undefined;
}

/** Existing engine layouts encode piston counts. Electric and Rotary have none.
 * @param {import('./types').Car} car */
export function cylinderValues(car) {
  const counts = car.engine_layouts.flatMap((layout) => cylindersOf(layout) ?? []);
  for (const p of car.powertrains ?? []) if (p.cylinders) counts.push(p.cylinders);
  return [...new Set(counts)].sort((a, b) => a - b).map(String);
}

/** Tiers from CLAUDE.md — tier 3 is "use sparingly". */
export const TIER = {
  brand: 1, country_of_origin: 1, decade: 1,
  engine_layout: 1, body_style: 1, drivetrain: 1,
  car_class: 2, power_output: 2,
  transmission: 3, fuel_type: 3,
  manufacturer_still_active: 3,
  aspiration: 2, engine_position: 1, displacement: 2, cylinder_count: 1,
  // Tier 2, not 1: both are broader than the category they generalise, so they
  // make easier puzzles than Brand or Country and should not outrank them.
  region: 2, parent_group: 2,
};

/** Identity-flavoured types — CLAUDE.md asks one axis to lean this way. */
export const IDENTITY_TYPES = new Set([
  "brand", "country_of_origin", "decade", "region", "parent_group",
]);

export const PARAMETER_TYPES = Object.keys(MATCH);

/**
 * Clues that may not be put on new boards, because almost no car has the data
 * (31 to 46 of 3,783 on 2026-12-31), so correct answers were refused. They stay
 * in MATCH because a few past boards use them. Fill in the data before removing
 * one from this list.
 */
export const PAUSED_TYPES = new Set(["displacement", "aspiration", "engine_position"]);

/**
 * Does this one engine satisfy an engine clue? `undefined` when the engine does
 * not record what the clue asks about.
 *
 * @param {import('./types').Powertrain} engine
 * @param {import('./types').ParameterType} type
 * @param {string} value
 * @returns {boolean | undefined}
 */
function engineMatches(engine, type, value) {
  const { layout, cylinders, fuel, displacement_cc, aspiration } = engine;
  switch (type) {
    case "engine_layout":
      if (layout) return layout === value;
      // A V8 cannot be the engine behind "Inline-4", even with no layout stored.
      return cylinders && cylindersOf(value) !== cylinders ? false : undefined;
    case "cylinder_count":
      if (cylinders) return String(cylinders) === value;
      return layout ? String(cylindersOf(layout)) === value : undefined;
    case "fuel_type":
      if (!fuel && cylinders && value === "Electric") return false;
      return fuel ? withImplied([fuel], { "Plug-in Hybrid": ["Hybrid"] }).includes(value) : undefined;
    case "displacement":
      return displacement_cc ? displacementValues({ powertrains: [engine] }).includes(value) : undefined;
    case "aspiration":
      return aspiration ? aspiration === value : undefined;
    default:
      return undefined;
  }
}

/** @param {import('./types').Powertrain} engine @param {number} decade */
const soldIn = (engine, decade) =>
  engine.start === undefined || (engine.start <= decade + 9 && (engine.end ?? Infinity) >= decade);

const ENGINE_TYPES = new Set(["engine_layout", "cylinder_count", "fuel_type", "displacement", "aspiration", "power_output"]);

/**
 * Was the engine behind this clue on sale in this decade? Only says no when the
 * data proves it: an engine without years, or without the fact the clue asks
 * about, leaves the answer at yes.
 *
 * Power works on the span of the engines sold that decade, because a car's own
 * power range is a span too. It needs `hp` on every engine.
 *
 * @param {import('./types').Car} car
 * @param {import('./types').ParameterType} type
 * @param {string} value
 * @param {string} decadeValue "2000s"
 * @returns {boolean}
 */
function engineSoldInDecade(car, type, value, decadeValue) {
  const engines = car.powertrains ?? [];
  if (!engines.some((p) => p.start !== undefined)) return true;
  const decade = parseInt(decadeValue, 10);
  if (type === "power_output") {
    if (engines.some((p) => !p.hp)) return true;
    const sold = engines.flatMap((p) => (p.hp && soldIn(p, decade) ? p.hp : []));
    if (!sold.length) return true;
    const [low, high] = value.endsWith("+") ? [1001, Infinity] : value.split("-").map(Number);
    return Math.min(...sold) <= high && Math.max(...sold) >= low;
  }
  // Every engine that could be the one asked about. None means the engine list
  // is missing it, which proves nothing.
  const possible = engines.filter((p) => engineMatches(p, type, value) !== false);
  return !possible.length || possible.some((p) => soldIn(p, decade));
}

/**
 * Does one car answer a square? Use this rather than two MATCH calls: a decade
 * crossed with an engine clue also has to agree on when the engine was sold.
 *
 * @param {import('./types').Car} car
 * @param {Pick<import('./types').GridParameter, "type" | "value">} a
 * @param {Pick<import('./types').GridParameter, "type" | "value">} b
 * @returns {boolean}
 */
export function answersSquare(car, a, b) {
  if (!MATCH[a.type](car, a.value) || !MATCH[b.type](car, b.value)) return false;
  if (a.type === "decade" && ENGINE_TYPES.has(b.type)) return engineSoldInDecade(car, b.type, b.value, a.value);
  if (b.type === "decade" && ENGINE_TYPES.has(a.type)) return engineSoldInDecade(car, a.type, a.value, b.value);
  return true;
}

/** Human-facing axis label for a parameter value. */
export function labelFor(type, value) {
  switch (type) {
    case "displacement":
      return DISPLACEMENT_BUCKETS.find((b) => b.value === value)?.label ?? value;
    case "cylinder_count":
      return value === "1" ? "1 cylinder" : `${value} cylinders`;
    case "power_output":
      return value.endsWith("+") ? `${value.slice(0, -1)}+ hp` : `${value.replace("-", "–")} hp`;
    case "manufacturer_still_active":
      return value === "true" ? "Brand still active" : "Brand defunct";
    case "fuel_type":
      return value === "Gasoline" ? "Gasoline" : value;
    default:
      return value;
  }
}

/** Cars matching a parameter. */
export function carsMatching(cars, param) {
  return cars.filter((c) => MATCH[param.type](c, param.value));
}

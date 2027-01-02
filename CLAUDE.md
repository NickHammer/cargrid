# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

CarGrid.fun is a browser game idea based on [MovieGrid.io](https://moviegrid.io/).
- You have a 3x3 grid with a unique parameter corresponding to each row and each column. With the grid being 3x3, you naturally have 9 guesses to complete the grid (100% accuracy).
- The grid is blank, until you guess the cell correctly, in which point the cell will display the image of the correct car.
- The grid changes every 24 hours and the old grid get archived. These archived grids should be repeatably playable in an archive section of the website.

## Tech Stack

- **Next.js** (App Router) — primary framework, keep server usage minimal
- **React** — UI components
- **Local Storage** — user identifier, guesses, score history (no DB required initially)
- **Postgres** (optional, future) — add only if persistent server-side stats become necessary

## Development Commands

```bash
# Install dependencies
npm install

# Start development server
npm run dev

# Build for production
npm run build

# Lint
npm run lint

# Re-derive `decades` and `power_output_ranges` in data/cars.json
node scripts/derive-fields.mjs

# Generate a car entry template from NHTSA (Node 18+)
node scripts/fetch-car-specs.mjs "<make>" "<model>"

# Extend the daily grid schedule (idempotent — existing dates are kept)
node scripts/generate-grids.mjs --from 2027-10-22 --days 180

# Rebuild future dates so newly eligible categories can appear.
# --force REPLACES the file with exactly the range you ask for; it does not
# merge. Dates before --from are DELETED, including today's live grid and the
# whole archive. Copy data/grids.json first, regenerate from tomorrow, then put
# the past dates back and diff them — they must be byte-identical, or a player
# mid-game sees their board change under them.
node scripts/generate-grids.mjs --from <tomorrow> --days <n> --force

# Which categories can't appear in any grid, and which are one partner from it
node scripts/generate-grids.mjs --report

# Check every scheduled grid is still solvable — run after ANY cars.json edit
node scripts/validate-grids.mjs --min 3
```

## Grid Parameters

17 parameter types, drawn from a pool to construct each daily grid. `src/lib/parameters.mjs` is the source of truth — this list
has gone stale before, so check `PARAMETER_TYPES` rather than trusting it.

**Tier 1 — Identity/Attribute (high value)**
- Brand/Make, Country of Origin, Decade, Engine Layout, Body Style, Drivetrain, Engine Position, Cylinder Count

**Tier 2 — Good**
- Car Class, Power Output, Aspiration, Displacement, Region, Parent Group

**Tier 3 — Use sparingly**
- Transmission, Fuel Type, Manufacturer Still Active

**Pop Culture and Price at Launch were retired as axes on 2026-11-03**, taking
the list from 19 to 17. Both failed on data, not on idea. Pop Culture had 7 of
730 cars filled in, never cleared the eligibility floor, and appeared in **zero**
of 742 scheduled grids — a declared type that could not appear is a trap for
whoever reads this list next. Price at Launch had 50 of 730 priced and reached
27 grids, but a square asking which car cost $25–50k in 1994 tests recall, not
reasoning, which is the wrong kind of hard for this game. **The `pop_culture`
and `price_at_launch_usd` fields stay on the records** and are still
schema-checked — only the axes are gone, so re-adding one means filling in a few
hundred records first, not editing `parameters.mjs`. Retiring Price at Launch
meant regenerating every future grid, since 27 of them referenced it; past dates
and the live day were verified byte-identical across that regeneration.

**Region and Parent Group are derived, not stored** — from `country_of_origin`
and `brands` respectively, via lookup tables in `parameters.mjs`, so they cannot
drift from the fields they generalise. They exist because the *identity* axis
was the game's bottleneck: every grid needs three identity categories and there
were only three types to draw them from. They are Tier 2 rather than Tier 1
because each is broader than the category it generalises, so it makes an easier
puzzle than Brand or Country and should not outrank them. Parent Group maps only
genuine multi-marque owners — Subaru and Mazda are *not* Toyota subsidiaries
(minority stakes), and a parent with one marque in this catalog would produce a
duplicate of that brand's own category, which is why MG is absent.

**Parent Group is era-aware** (changed 2026-11-11). `PARENT_GROUP_SPANS` maps a
brand to one or more `{group, from?, to?}` windows, and a car matches a window
its production years **overlap** — so a 2015–2020 Opel carries both General
Motors and Stellantis, because it was built under both. It used to be a flat
brand → group map read as "who owns the marque today", which made a 1985 Opel
Kadett answer Stellantis, a company formed in 2021, and a 1960 Volvo answer
Geely.

Two kinds of brand, and the distinction is load-bearing:

- A brand the group was **built from** keeps it for its whole history, because
  the family was named after it rather than acquiring it: Nissan, Renault and
  Mitsubishi are all named in Renault-Nissan-Mitsubishi, so a 1970 Datsun 240Z
  carries it even though the Alliance dates from 1999. Peugeot, Citroën, Fiat
  and Chrysler are what Stellantis was assembled from.
- A brand **acquired into** another family is bounded to the years it was held:
  Volvo, Jaguar, Porsche, Škoda, SEAT, Kia, Opel, Alfa Romeo, Maserati.

Reading it strictly by ownership date, with no exception for constituents,
strips 151 records — 107 of them Japanese — and shrinks
Renault-Nissan-Mitsubishi by about 40%. Ford's Premier Automotive Group years
are kept, so a 2005 Volvo answers Ford Motor Company rather than nothing.

**Editing these spans can make a scheduled grid unsolvable.** The change is not
purely additive: narrowing a window removes answers. Narrowing Geely to
2010-onward Volvos broke `Geely × 0–100 hp` on two future dates, because every
modern Volvo clears 100 hp. Always run `validate-grids.mjs` after touching the
table, and regenerate from tomorrow if anything fails.

**Displacement, Aspiration and Engine Position are paused** (`PAUSED_TYPES`,
2026-12-31). They ran on data for 31 to 46 cars, so boards refused hundreds of
correct cars; a player reported it. On 2027-01-01 the import's engine data was
brought in, covering 95% of non-electric cars. It lists 4–5 typical engines per
car and was written from memory, so **check it for missing and wrong engines
before unpausing**. `data/curation/engine-data-todo.json` is the work list. Past
boards still use these types, so they stay in `MATCH`.

Engine data does not need a source link. **Never match the import to our cars by
id**: our `mercedes-benz-s-class-g4` is its `-g5`. Match make, model and years.
An engine that belongs to a version with its own record (911 GT3, Golf GTI)
stays off the base car, and so does one from a version left out on purpose
(AMG, OPC, SVR). `docs/IMPORT-REVIEW.md` says which; read it before widening a
car's power or engines.

### Parameter Design Rules
- Brand CAN appear on both row and column axes — rebadged cars can satisfy two brand parameters simultaneously; a car record supports multiple brands.
- Car Class definitions are kept as strict as possible; each car has an explicit, curated class tag — not inferred.
- One axis should generally favor identity-based parameters (Brand, Country, Decade) and the other attribute-based (Engine, Body Style, Class), but this is a soft guideline.
- A grid entry is **Make + Model** (e.g., "Ford Mustang") — no year, trim, edition or **generation** required when guessing. The autocomplete lists one row per nameplate, and a guess is correct when **any** generation of it answers the square. See "Guessing is Make + Model" below — this rule is load-bearing and was violated by the UI for a long time.
- Each generation is a **separate entry** with its own ID (`subaru-crosstrek-g2`) and specs scoped to that generation, recorded as the **span of that generation's factory line-up\***.
- \* **A performance version gets its own record. Fold it into its parent only when it adds nothing** — same `car_class`, same `body_style`, same `drivetrain`, and its power sits inside a 100 hp bucket the base line-up already covers. A badge-and-wheels trim 15 hp up folds in; a different machine gets its own entry. So Challenger SRT Demon, Charger Hellcat, Mustang GT500, Camaro ZL1, Golf GTI and EV6 GT are all **separate records**, alongside M3, WRX STI, Civic Type R and Focus RS.
- \* **Do not decide this by counting differing fields.** `power_output_hp_min`, `power_output_hp_max` and `power_output_ranges` always move together, so any faster version differs in three fields before anything else is compared — measured at 7–9 of 13 fields across six real parent/variant pairs. A threshold that never returns "fold" is not a test.
- \* **Why separate, despite Make + Model guessing:** folding makes a record claim capability no ordinary example of that car had. While the Demon was folded in, `dodge-challenger-g3` spanned 250–1025 hp, so "Dodge Challenger" was accepted as a correct answer to a **1000+ hp** square. Separating makes the Demon right and the base car wrong, which is the better puzzle, and the autocomplete disambiguates by name, because a performance variant is curated as its own *model* and so is its own nameplate. Engine *options* on one model are not variants and stay folded — a 1970 Challenger could be ordered with a straight-six or a 426 Hemi, which is why `dodge-challenger-g1` legitimately reads 145–425 hp.
- This says *span*, not *launch day*. An engine added mid-generation counts; an engine from the next generation does not. The dataset has always worked this way — `subaru-impreza-g1` reads 110–240 hp for 1992–2000, a range no 1992 car could reach — and the earlier "launch specs only" wording contradicted it.
- IDs always include the generation suffix (`-g1`, `-g2`, etc.) even if only one generation exists in the dataset.
- **Changing a car's ID needs a line in `data/renamed-ids.json`** (old → new). Players' saved boards hold the old ID. Never give an old ID to another car. When an earlier generation is added and its number is taken, move the later ones up and use a new slug (`audi-s4-g1` became `audi-s4-b5-g2`).
- Decades, Engine Layout, Drivetrain, Transmission, and Fuel Type are **multi-value** — a car qualifies for all options it was offered with at release.
- Power Output uses **100hp buckets**: `0-100`, `101-200`, `201-300`, `301-400`, `401-500`, `501-600`, `601-700`, `701-800`, `801-900`, `901-1000`, `1000+`. A car with multiple engine options spans multiple buckets.

### Guessing is Make + Model — the nameplate rule

A **record** is one generation (`honda-civic-g7`). A **nameplate** is a make plus
model ("Honda Civic"). The player guesses *nameplates*; everything the game
counts as an "answer" is a nameplate. `src/lib/nameplates.mjs` is the source of
truth, shared by the browser, the generator and both validators via
`scripts/grid-params.mjs`.

Three rules, which only make sense together:

1. **A nameplate answers a square when one of its records matches both axes.**
   One record has to carry both facts — `firstAnswering` resolves per record on
   purpose. Accepting a nameplate because Gen 1 matched the row and Gen 9 the
   column would make "Honda Civic" correct for squares no Civic ever satisfied.
2. **Guessing a nameplate consumes all of its generations.** Without this,
   "Honda Civic" could fill two cells using two generations.
3. **`minCell` and `minSupport` count distinct nameplates.** Three records that
   are three generations of one car are one answer, not three.

**Why it was changed (2026-11-05).** The autocomplete used to list one row per
record, labelled `(Gen N)`. Years are withheld because `Decade` is a live axis,
so the list offered eleven unlabelled Honda Civics and marked eight of them
wrong. Measured over the then-743-day schedule: **80% of squares** (5,352 of
6,687) held a nameplate where some generations answered and some did not, and a
player who knew the right car had a **44.5%** chance of picking the right
generation — worse than a coin flip. `2027-06-18 Muscle Car × 2010s` was every
answer a gamble: Camaro 2/4, Challenger 1/2, Charger 1/3, Mustang 2/4. It also
got worse with every record added: because the 10-result cap was applied *after*
filtering, "civic" and "skyline" filled all ten dropdown slots with one car and
pushed every other match out.

The cap is gone (2027-01-01): the dropdown lists every match, alphabetically within
a rank, and scrolls. Typing a brand must show all of its cars; a test checks it.

**Do not re-add generation or year disambiguation to the dropdown.** Years hand
over `Decade`. Generation numbers are the compromise that was tried and was
worse than both alternatives, because they ask the player to choose with nothing
to choose on. The asymmetry is deliberate: years *are* shown in
`docs/PHOTO-CHECK.md`, which is a maintainer's checklist where checking the year
against the bodywork is the whole point.

**What this cost, measured before shipping.** Nameplate-level perfect matching
passed on all 743 then-scheduled grids, so **no grid became unsolvable** and
nothing had to be regenerated for solvability. Two floors did move: 7 squares of
6,687 fell below 3 distinct nameplates (worst: `2026-11-22 Diesel × Honda Motor`,
5 records all Honda Civic — one answer), and one category of 137 fell below
`minSupport` — `brand:Infiniti`, 13 records but 7 nameplates, because every
Infiniti here is a rebadged Nissan sharing its nameplate. Infiniti left the pool
and the schedule was regenerated from the following day; dates through
2026-11-05 were verified byte-identical. Counting support in nameplates also
*widened* the schedule, from 110 to 128 distinct categories used.

`GameState` and `localStorage` were deliberately left alone — a cell still stores
the id of the generation that filled it, and used nameplates are derived from it
by `usedNameplateKeys`, so boards saved before the change still load.

### Niche score

Each correct answer earns 1 (everyone knows it) to 5 (deep cut) points, 45 at
most. `data/niche.json` lists every nameplate under its points and
`src/lib/niche.ts` reads it. Points are looked up from the saved `carId`, never
stored, so old boards have a score too. The dropdown must not show points: that
would tell the player which answer to pick.

The tiers come from Wikipedia page views for November 2026, added up over seven
languages: 25,000+ is 1 point, 12,000+ is 2, 5,500+ is 3, 2,500+ is 4, and
anything less, or no article, is 5. **A new nameplate must be added to a tier**
or `curation.test.mjs` fails. Check that the article is about that car: an index
page or a shared article gives a misleading count.
A version of a car (Cayenne Coupe) scores at most one point above the main car;
a test enforces it, and `OWN_CAR` there lists different cars that only share a
name (Mustang Mach-E).
Some tiers are set by hand on purpose: views measure curiosity, not how familiar
a car is on the road (Ford Escape is 1, Porsche Cayenne 2). Do not "correct" them.

## Car Data Schema

```typescript
interface Car {
  id: string;                       // slug — "ford-mustang-g1", "subaru-crosstrek-g3"
  make: string;                     // "Ford"
  model: string;                    // "Mustang"
  generation: number;               // 1, 2, 3 — always included, even if only one gen exists in dataset
  brands: string[];                 // ["Ford"] or ["Subaru", "Chevrolet"] for rebadges
  country_of_origin: string;        // "American" | "German" | "Japanese" | "Italian" | "British" | ...
  production_start: number;         // first gen start year — 1964
  production_end: number | null;    // first gen end year — 1973, or null if still running
  decades: string[];                // ["1960s", "1970s"] — derived from production years, stored for lookup
  engine_layouts: string[];         // ["V8", "Inline-6"] — all options offered at release
  body_style: string;               // "Coupe" — the main body, single value
  also_body_styles?: string[];      // ["Convertible"] — other bodies this generation was sold in
  drivetrain: string[];             // ["RWD"] or ["RWD", "AWD"] if multiple offered
  car_class: string;                // "Muscle Car" — strict, curated, single value
  power_output_hp_min: number;      // weakest engine option at release
  power_output_hp_max: number;      // strongest engine option at release
  power_output_ranges: string[];    // ["101-200", "301-400"] — derived, stored for lookup
  transmission: string[];           // ["Manual", "Automatic"]
  fuel_type: string[];              // ["Gasoline"] or ["Gasoline", "Hybrid"]
  pop_culture: string[] | null;     // ["Bullitt", "Gone in 60 Seconds"]
  price_at_launch_usd: number | null;
  manufacturer_still_active: boolean;
  image_url: string;                // one canonical image per car entry
  powertrains?: {                   // typical engines, see docs/ENGINE-YEARS.md
    name: string; displacement_cc?: number; cylinders?: number; aspiration?: string;
    layout?: string; fuel?: string; hp?: [number, number];
    start?: number; end?: number | null;  // years sold in this car; null = still on sale
  }[];
}
```

### Parameter Matching Logic

| Parameter | Match |
|---|---|
| Brand | `car.brands.includes(param)` |
| Country of Origin | `car.country_of_origin === param` |
| Decade | `car.decades.includes(param)` |
| Engine Layout | `car.engine_layouts.includes(param)` |
| Body Style | `car.body_style === param` or `car.also_body_styles?.includes(param)` |
| Drivetrain | `car.drivetrain.includes(param)`; AWD and 4WD answer each other |
| Car Class | `car.car_class === param`; Sedan, Hatchback, Coupe, Wagon, SUV and Pickup Truck also accept any car with that body style; Supercar also accepts Hypercar |
| Power Output | `car.power_output_ranges.includes(param)` |
| Transmission | `car.transmission.includes(param)`; Automatic also accepts CVT |
| Fuel Type | `car.fuel_type.includes(param)`; Hybrid also accepts Plug-in Hybrid |
| Manufacturer Still Active | boolean match |

## Car Dataset

### Storage
`data/cars.json` — flat JSON array of `Car` objects. Loaded client-side; no DB required initially.

### Scripts
```bash
# Fetch raw specs for a make/model from Car Query API (Node 18+)
node scripts/fetch-car-specs.mjs ford mustang

# Re-derive `decades` and `power_output_ranges` for all cars after editing hp or production years
node scripts/derive-fields.mjs
```

### Curation Workflow
1. Run `fetch-car-specs.mjs` — fills in drivetrain, transmission, fuel type, body style, HP from Car Query API
2. Manually fill in `TODO` fields: engine_layout config (V/Inline/Flat), car_class, pop_culture, price, image_url
3. Set `production_end` to the end year of **the generation being curated** (not the nameplate's final year)
4. Run `derive-fields.mjs` to recompute `decades` and `power_output_ranges`

### Curation Rules
- **Engine years: read `docs/ENGINE-YEARS.md` before touching `powertrains`.** When
  a square pairs a decade with an engine clue, one single engine must match the
  clue and have been sold in that decade. Use `answersSquare(car, a, b)` for any
  square, never two `MATCH` calls. `docs/engine-years.csv` tracks which cars have
  been checked; carry on with `node scripts/engine-years.mjs next 50`.
- **Every car and field is tracked against Wikipedia: read `docs/CAR-TRACKER.md`.**
  `docs/missing-generations.csv` comes first, then `docs/car-tracker.csv`. "differs"
  means look, not fix. Rebuild with `node scripts/car-tracker.mjs`.
- **Any new car with more than one engine must have `start` and `end` years for
  every engine, and a source in the tracker, before it goes live.** A test fails
  without them. Never add a car to `data/curation/engine-years-legacy.json`.
- **Performance versions get their own entry. Never add their engines, power or
  layouts to the regular car.** AMG, SVR, GXP, SS, SRT, JCW, OPC and the like are
  separate cars. The full test is under "Parameter Design Rules". Before widening
  any car's power or engines: search `docs/IMPORT-REVIEW.md` for its id and
  follow what is written there; if the missing engine belongs to a performance
  version, add that version as its own car, with its own production years. This
  was missed on 2027-01-01 and 15 cars had to be reversed. A test
  (`scripts/lib/versions.mjs`) now fails when a regular car reaches its version's
  power; a shared figure needs a reason in `data/curation/shared-power.json`.
- HP figures pre-1972 are gross ratings (engine on stand); post-1972 are net (SAE). Use whichever figure is commonly cited in enthusiast references for consistency.
- `body_style` is a single value — pick the primary/most iconic body for that model (e.g., Mustang → Coupe, not Fastback or Convertible)
- `also_body_styles` lists other bodies **that same generation** was sold in, and counts as a correct answer. Filled in 2026-12-30: Convertible (515 records), Wagon (551), Coupe (397), Hatchback (267), Sedan (225). `ALSO_BODY_STYLES` in `scripts/lib/curation.mjs` rejects any other style until the whole catalog has been checked for it, because a half-filled style accepts some cars and refuses others for no reason a player can see. Set it on every new record. Coupe means a two-door coupe or hardtop, not a two-door sedan, a "coupe utility" pickup or a folding hardtop. Hatchback includes sports coupes known for a rear hatch (Supra, 350Z, Fox Mustang, Corvette C4–C7). Sedan, Hatchback, Coupe, Wagon, SUV and Pickup Truck are also *classes*, and boards show both under the same label, so a car with one of those bodies answers the class too: a Mustang answers a Coupe class square, a Wrangler an SUV one. `car_class` itself stays strict. Leave it off when the open version is its own entry (Cayman/Boxster, Mini Cooper/Convertible, GranTurismo/GranCabrio), when it was a targa, a prototype or a one-off, and when a Wikipedia fact box lists it for the nameplate but not that generation (Mustang II, 1970–81 Camaro).
- `manufacturer_still_active` refers to the **brand**, not the specific model
- Production years use the **global launch**, not the US launch (Prius 1997, not 2001; Kicks 2016, not 2018). This covers the same car reaching a market later — it does not pull in an earlier car sold under a different name, so the VW Taos starts in 2020 even though the Tharu it restyles has been built in China since 2018.
- Record the full line-up for the generation, including engines never sold in the US — that is what widens `fuel_type` and `power_output_ranges` correctly.
- **Never invent a power figure to fill a range.** If a source documents one engine and lists others without outputs, record only the documented one and say so, as `kia-sorento-g1` does. A guessed floor is how a record ends up claiming a 99 hp V6.
- `make` and `brands[]` use canonical display spelling from `scripts/make-names.mjs` ("BMW", not "Bmw"). Brand matching is exact string equality, so run `node scripts/normalize-makes.mjs` after any batch add.
- `generation` counts generations of the **nameplate as curated**, and the number must be truthful: the 1967–76 Dart is `dodge-dart-g4`, not `-g1`. A dataset may hold `-g4` without holding `-g1`.
- Muscle Car is applied when a nameplate's performance variant is its defining identity in enthusiast culture (Chevelle SS → Malibu, GTS/340 → Dart), even though base models were ordinary.
- **Road cars only.** A record must be a vehicle sold to the public for road use. Pure competition cars are excluded — they were never sold, never
registered, and a player cannot reasonably be expected to guess them.
- **Homologation specials are valid**: a road-going version built to qualify a car for a racing class is a road car, and usually a famous one (Lancia Delta HF Integrale, Ford RS200, Nissan Skyline GT-R, Porsche 959, BMW M3 E30). The test is whether a road-legal version was sold, not how many were built. Excluded by this rule: `nissan-r390-gt1-g1` (the Le Mans GT1 entry — one road car existed as a homologation formality but was never sold), Ferrari's FXX and Vulcan-style track-only specials, and any "Rally"/"GT1"/"DTM"/"Group B prototype" row that never reached a showroom.

### `car_class` Enum (frozen)

**Performance**
- `Muscle Car` — American, large engine, affordable, straight-line focus
- `Sports Car` — handling-focused, typically 2-seat or 2+2
- `Supercar` — exotic manufacturer OR mainstream halo car with 500+ hp as tiebreaker
- `Hypercar` — beyond supercar tier (Bugatti, Koenigsegg, Pagani, Rimac)
- `Hot Hatch` — performance hatchback (GTI, Type R, 205 GTI)

**Utility**
- `SUV` — absorbs crossovers; unibody or body-on-frame mainstream utility
- `Off-Road` — purpose-built serious off-road capability (Wrangler, Defender, FJ40)
- `Pickup Truck` — truck bed

**Body-type defaults** (for anything not covered above)
- `Sedan` — all sedans regardless of price point, luxury level, or sport intent
- `Coupe` — absorbs Gran Turismo (DB5, Continental GT, Ferrari 456 all land here)
- `Hatchback` — non-performance hatchbacks
- `Wagon` — estates; shooting brakes deferred here for now
- `Minivan` — people carriers
- `Van` — commercial-derived vans, panel vans and microvans (Transit, Econoline, Express, Savana, ProMaster, Vandura, Damas). Used as both `body_style` and `car_class`

**Boundary decisions**
- Van vs Minivan: a Minivan was designed to carry people (Odyssey, Caravan); a Van is a commercial vehicle, whether or not the example at hand has seats. `docs/BRAND-PASS.md` used to exclude vans outright because there was no value for them — that exclusion is withdrawn
- Muscle Car must be American — a Japanese or European performance coupe is Sports Car regardless of engine size
- Sports Car vs Supercar: exotic manufacturer = Supercar by default; use 500+ hp as tiebreaker for ambiguous cases
- Dodge Viper → Supercar (purpose-built exotic despite being American)
- Chevrolet Corvette C1 (1953 first gen) → Sports Car (no V8 at launch, not straight-line focused)
- BMW M3 E30 → Sports Car. BMW 3 Series base → Sedan
- Golf GTI → Hot Hatch. Golf base → Hatchback
- Jeep Wrangler → Off-Road. Jeep Grand Cherokee → SUV
- GT/touring cars (Aston Martin DB series, Bentley Continental GT) → Coupe

### Image Strategy
One canonical image per car in `/public/cars/<id>.webp`, sourced from Wikimedia Commons (free license guaranteed by requiring the file to live on Commons) and credited on `/credits`, which is a condition of the CC BY / CC BY-SA licenses most of them carry. Do not scrape automaker or auction sites.

The pipeline, in order:

```bash
node scripts/fetch-car-images.mjs                 # download candidates (pinned file -> generation article -> Commons category -> search)
node scripts/make-contact-sheets.mjs --unverified # labeled sheets for visual review
node scripts/mark-image-verified.mjs <id>...      # or --reject <id>...
node scripts/fetch-car-images.mjs --unverified    # retry whatever was rejected
node scripts/optimize-car-images.mjs              # re-encode to 640px WebP
node scripts/apply-image-urls.mjs                 # verified entries -> cars.json image_url
```

**A photo wider than 2:1 cannot just be dropped in.** The tile is 4:3 and crops
from the centre, so a 2.66:1 photo shows only its middle 50% and nothing picked
which 50% — the car's nose or tail ends up outside the tile. 70 of 716 published
photos were in that state. `optimize-car-images.mjs` now lists anything over 2:1
at the end of a run, and `recrop-wide-images.mjs` fixes them:

```bash
node scripts/recrop-wide-images.mjs --fetch        # big originals back from Commons
node scripts/recrop-wide-images.mjs --candidates   # 4 options per car + review sheets
node scripts/recrop-wide-images.mjs --apply picks.json
```

It re-downloads from Commons rather than re-cropping the published file, because
a 4:3 window out of a 640x241 webp is 321px wide for a ~300px tile with nothing
spare; the `source` URL kept for attribution is what makes the original findable
again. Four options are offered because **no automatic rule gets this right**:
sharp's `attention` strategy picked a background pickup truck over the Buick
Riviera in front of it. Of the 70, `attention` won 34, `entropy` 17, plain
centre 3 — and 16 needed the fourth option, `whole`, which fits the entire photo
into the tile and fills the band above and below with a blurred, darkened copy
of itself. That one exists because when a car fills the width of a 2.6:1 frame,
*every* 4:3 crop is a door and a wheel; it is also the right answer when cropping
would cut off what defines the class, like a pickup's bed or an estate's tail.
The crops are stored at exactly 4:3, so the tile no longer crops at all.

### Adding a brand — the import wave loop

~2,600 curated records wait in `data/incoming/cargrid-import.json` and cross
over **one brand at a time**, each wave finishing its photos before the next
starts. Run it in this order; the order matters at two points, noted below.

```bash
node scripts/move-import-wave.mjs --list          # what is still staged
node scripts/move-import-wave.mjs <Brand>         # move one brand in
node scripts/derive-fields.mjs
node scripts/normalize-makes.mjs

node scripts/fetch-car-images.mjs                 # round 1
node scripts/make-contact-sheets.mjs --unverified --out <dir>
#   -> LOOK at every sheet, then:
node scripts/mark-image-verified.mjs <ids>
node scripts/mark-image-verified.mjs --reject <ids>

node scripts/fetch-car-images.mjs --unverified    # round 2, then review again
#   -> two rounds is the budget. What is still wrong gets parked, not shipped.

node scripts/optimize-car-images.mjs              # also lists anything over 2:1
node scripts/recrop-wide-images.mjs --fetch       # if it listed any
node scripts/recrop-wide-images.mjs --candidates  # a separate run: --fetch ignores it
node scripts/apply-image-urls.mjs
node scripts/park-imageless-cars.mjs              # AFTER the image rounds
#   -> then delete any file in public/cars that no car points at

npm run docs:refresh                              # CATALOG + PHOTO-CHECK + IMAGES-WANTED
npm run lint && npm run data:test && npm run data:validate:grids && npm run build
```

**Pick photos from candidates rather than taking the first search hit.**
`scripts/pick-car-images.mjs` lays 8 options per car side by side and pins the
chosen one. Bentley and Rolls-Royce shipped 60 of 60 this way, against 70-90%
for blind rounds.

**Parked cars can be retried without moving them back first.** Set
`CARS_PATH=data/incoming/needs-photo.json` for `fetch-car-images.mjs <ids>` and
`make-contact-sheets.mjs`, verify and optimize as usual, then run
`park-imageless-cars.mjs --restore`. On 2026-12-22 this brought back 325 of 329.
**Check for duplicates before restoring**: a parked record may have been re-added
since under another id (`mercedes-amg-gt-g1` was live as `mercedes-benz-amg-gt-g1`).

**"LOOKUP FAILED" is not a miss; never park on it.** Overloaded Commons search
answers HTTP 200 with an error body, which the fetcher used to log as "no free
image found". Cars parked before 2026-12-22 may only be waiting on a retry.

**Rebuild the schedule with `scripts/rebuild-schedule.mjs <date>`**, using a date
after the next deploy rather than tomorrow, or live boards change on merge.

**`npm run docs:refresh` is not optional.** Every car that passes verification
and has a photo must appear in `docs/PHOTO-CHECK.md` — that file is the visual
pass over the whole catalog, and a stale one silently omits the newest cars,
which are precisely the ones that have been looked at least.

All three are written by `npm run docs:refresh`
(`make-catalog.mjs`, `make-photo-check.mjs`, `make-images-wanted.mjs`).
`IMAGES-WANTED.md` was the last one still written by hand, which is why its
counts drifted every wave and why a heredoc once ate its backticks.

`CATALOG.md`, `docs/PHOTO-CHECK.md` and `docs/IMAGES-WANTED.md` are **generated
and gitignored**: they are derived from `cars.json`, so tracking them would
churn the diff on every wave and conflict on every merge, and they are read in a
local markdown preview rather than on GitHub. Regenerate them rather than
looking for them in a fresh clone. The other `docs/` files are hand-written
decision records and stay tracked — CLAUDE.md links to `BRAND-PASS.md` and
`move-import-wave.mjs` to `IMPORT-REVIEW.md`.

`curation.test.mjs` still checks both reports against `cars.json`, but **only
when they exist**, so it guards the machine that generates them and skips on a
fresh checkout. That is the right place for it: the reports are written and read
locally, so local is where staleness actually bites.

**Park after the image rounds, never before**, and **re-validate the grids after
parking**: the fetcher reads `cars.json` to know what to look for, and removing
cars can drop a square below three answers.

Two measured expectations, so a bad wave is recognisable as normal:
roughly **70–90%** of records survive both image rounds (Škoda 32/35 at best,
Holden 31/43 at worst), and a brand's hit rate tracks **how well its cars are
photographed versus how well its history is** — Volvo's archive is full of
factory line-ups and racing liveries, and Australian photographers strongly
favour the rear three-quarter.

**A car without a photo does not ship.** An empty `image_url` used to render as
a plain text tile, which made the record a correct answer that showed the player
nothing. Records without a verified photo now wait in
`data/incoming/needs-photo.json` instead of sitting in the catalog:

```bash
node scripts/park-imageless-cars.mjs --dry-run   # what has no photo
node scripts/park-imageless-cars.mjs             # move those out of cars.json
node scripts/park-imageless-cars.mjs --restore   # bring back the now-photographed
node scripts/validate-grids.mjs --min 3          # removing cars CAN break a grid
```

Nothing is deleted — the full record is kept and comes back the moment a photo
is verified. `curation.test.mjs` enforces this, so a car with no photo fails CI.
**Park after the image rounds, never before**: the fetcher reads `cars.json` to
know what to look for, so a car parked early is a car it will never retry.

**Give up on a photo rather than lower the bar.** Two fetch rounds is the
budget; what is still wrong after that gets parked and logged, not shipped with
a doubtful picture. Older European models are the hard case — for the Renault
wave, plain Commons search returned a postage stamp of a 1910 car, a line
drawing, a toy in a display box, four crashed cars, three race liveries, a
police car, a fire engine, two interior shots and a close-up of an indicator
lens. 25 of 79 were parked.

**Every image needs the visual check.** A nameplate's lead image on Wikipedia is almost always the *current* generation, so an unreviewed fetch will happily file a 2024 Rogue under the 2008 one. Only entries marked `"verified": true` in `data/image-credits.json` are wired into `cars.json`; anything else leaves `image_url` empty and the grid renders a text tile instead of the wrong car. When automated resolution keeps failing, pin an exact Commons filename in `PINNED_FILES` in `scripts/fetch-car-images.mjs`.

**Read the Commons file name before the picture.** It is in the `source` URL of
the credit entry, not the `file` field, which is only the local path. Check the
leading year against the generation's span, any body style it names against
`body_style`, and words like police, rally, taxi, interior, concept, prototype.
A *trailing* date is when the photo was taken. This catches what a thumbnail
hides — a Ford Laser filed as an Escort, an Econoline van filed as an F-150 —
and it costs nothing. It is not a substitute for looking: Ford's Territory
passed on its filename ("wagon" is Australian for SUV) and failed by eye as a
rear-end shot.

**Neither pass can see a wrong *generation* of the right car**, because the
filename names the right model and the car looks right. Six such errors were
live until 2026-11-11, each off by exactly one generation — `nissan-skyline-g3`
(the 1968-72 C10) held a Prince S54, and `-g4` held the C10 that belongs to g3.
They surfaced only when a later wave drew the same file and the duplicate-source
test collided. Two things catch this class:

```bash
npm run data:audit:years   # photo's stated year vs the record's span
```

and the duplicate-source test in `curation.test.mjs`, which is therefore a
**retroactive audit of the whole catalog**, not just a guard on the current
wave — every new record that draws an older record's file re-examines it. Run
the year audit every few waves and check each hit by eye: most are venues
("2014 Škoda Museum"), events ("Rétromobile 2018"), engine sizes ("Crown 1900
Deluxe") or model names ("Peugeot 2008"). 11 of 17 hits on the first run were
false alarms.

## Deployment

Hosted on **Netlify** as a pure static export. `next.config.ts` sets
`output: "export"`, `images.unoptimized`, and `trailingSlash`; `netlify.toml`
publishes `out/`. There is no Next.js runtime, no serverless function and no
database in production — Netlify just serves files.

```bash
npm run build      # writes out/ (~736 pages, ~27 MB incl. images)
```

- **The daily rotation needs no server and no redeploy.** `data/grids.json` is
  committed with 730 days of grids; each visitor's browser picks the grid for
  *its own* local date, and `/archive` filters the same list to dates already
  past. A site left untouched for six months still rotates daily and keeps
  growing its archive.
- **A redeploy is only needed** to change the dataset, the code, or to extend
  the schedule.
- **The schedule runs out on 2028-11-17.** `validate-grids.mjs --min-days 90`
  exits non-zero once fewer than 90 days remain. This is now wired into
  `.github/workflows/checks.yml` rather than left to memory.

### Checks run automatically

`.github/workflows/checks.yml` runs lint, the curation tests, the car data check, the grid schedule
check and the build on every push and pull request to `main` and `dev`.

It exists because **Netlify only runs `npm run build`, which is `next build`**.
That typechecks and lints, so a code mistake already fails the deploy — but
nothing looks at the data. Measured, not assumed: deleting `honda-cr-v-g1`
drops the `SUV x Honda` square on 2026-10-23 from 3 answers to 2, and
`npm run build` still succeeds and would deploy an unsolvable grid.
`data:validate:grids` catches it and exits 1. 45 squares in the schedule sit at
exactly the 3-answer minimum, so this is one careless edit away at all times.

`validate-cars.mjs` runs there too, since 2027-01-01.

- `trailingSlash` matters: without it the export emits both `archive/<date>.html`
  and a directory `archive/<date>/` holding RSC payloads, and static hosts
  disagree about which wins. Every route is `<path>/index.html` instead.
- Netlify's free Starter plan permits commercial use including ads and affiliate
  links; the restriction is on reselling hosting.

## Architecture

The app is intentionally lightweight and mostly client-side:

- **Grid logic** — a 3x3 grid with a row parameter and column parameter per axis; players guess which car satisfies both parameters for a cell. Gameplay and generation now share `src/lib/parameters.mjs`, re-exported by `scripts/grid-params.mjs`. Add parameter types to `src/lib/types.ts` and shared matching/value/label/tier rules together.
- **Daily rotation** — the schedule is **pre-generated and committed** to `data/grids.json` by `scripts/generate-grids.mjs`, not derived at runtime, so an archived grid cannot change when the car dataset does. Dates roll over at the player's *local* midnight (`src/lib/date.ts`) — never `toISOString()`, which would flip the grid at 8pm ET.
- **Grid solvability** — a grid is only valid if every cell has at least 3 answers *and* 9 **distinct** answers can fill the 9 cells. An "answer" is a **nameplate**, not a record: a square holding five generations of Honda Civic offers one answer, and guessing a nameplate consumes all of its generations. Per-cell counts alone are not enough, because the autocomplete bars reusing an answer; the generator proves it with a bipartite perfect matching. `hasDistinctSolution` in `src/lib/nameplates.mjs` is the single implementation — the generator, `validate-grids.mjs` and `lib/curation.mjs` each had their own copy, which is three chances for a generator to disagree with its own validator. `scripts/validate-grids.mjs` re-checks the whole schedule and must be run after any `cars.json` edit.
- **Grids are built, not guessed.** The generator pairs every two categories once into a compatibility table (does their square hold `minCell` cars without being a giveaway?), then assembles grids by only ever picking partners that table approves — so all nine cells are valid by construction and the per-cell check is redundant. Each date also gets a **featured category** from an even rotation, which is what guarantees breadth: an under-used category appears because its turn came up, not because a random draw got lucky. The long comment at the top of `generate-grids.mjs` has the measurements, including why the previous random-draw search got *worse* as the catalog grew and left a third of the categories permanently unreachable. **Do not replace this with a random search, and do not try to fix category coverage by adjusting the score** — that was tried and provably cannot work, because a losing category never reaches the scorer at all.
- **Two categories on one axis must not be interchangeable.** `maxSameType` only counts *types*, so it misses cross-type clashes: "SUV" is both a `body_style` and a `car_class`, "Electric" both an `engine_layout` and a `fuel_type`. Without a check, an axis renders as `SUV | Inline-4 | SUV` — two columns a player cannot tell apart; 11 of 736 scheduled grids had one. `trioDistinct` in the generator rejects a trio with a repeated label, or with two categories that are **nearly** the same set — shared cars over combined cars above `maxTwinOverlap` (0.8). It used to demand the sets be *exactly* equal, which was too strict to catch anything useful: "Ford" (24 cars) and "Ford Motor Company" (25) differ by one Lincoln, so 2026-11-02 went live with both as columns. The exact test missed 65 of 742 days, all from four pairs that are two names for one idea — Asian/Japanese, 4 cylinders/Inline-4, Ford/Ford Motor Company, Jaguar/Tata Motors. The measure is deliberately two-way: a one-way "is a inside b" test also flags V6 inside 6 cylinders and V8 inside Automatic, which are real distinctions. 0.8 sits in a wide gap — the four bad pairs score 0.90–0.96, the next pair down (6 cylinders/V6) scores 0.71. Cross-*axis* duplicates need no check, because that square would be the whole of both categories and the compatibility table already rejects it as a giveaway.
- **A category needs three workable partners to appear at all.** With `minCell: 3`, a category crossing a 3-category axis needs three partners that each yield a 3-answer square, so a narrow category (Plug-in Hybrid, 8 cars, 2 partners) is unusable no matter how interesting it is. `generate-grids.mjs --report` lists what is unreachable and what is one partner away, which makes it the data-collection to-do list: prefer a new category that crosses many existing ones over one that is merely novel.
- **Archive** — `/archive` lists past dates, `/archive/[date]` replays one. `localStorage` is keyed by date and discards state when the grid id changes, so replays need no extra storage.
- **Client-only game** — `GameClient`/`ArchiveListClient` load their component with `next/dynamic` and `ssr: false`, which lets `localStorage` and the local clock be read in a `useState` initializer rather than a mount effect (React 19 flags that as a cascading render) and rules out hydration mismatches on the date.
- **Keep going** — when nine guesses are spent with squares empty, the player chooses "Keep going" (unlimited, unscored guesses) or "Show answers". Example answers appear only after that choice or a full board. A car found afterwards is stored as `{ solved: false, carId }`: everything that counts a result reads `solved`, so the score, stats and share text cannot move. Do not mark those cells solved.
- **State persistence** — user ID (UUID), guesses, and score history stored in `localStorage`; no login required
- **Server usage** — limit to heavier calculations (e.g., end-of-game stats aggregation); avoid server round-trips for core gameplay

### Answer exposure — a decided trade-off

Both `cars.json` and `grids.json` are inlined into a single client chunk (measured: ~423 KB). Anyone who opens devtools has the complete answer key — every car's specs, the pre-computed `decades` array, and **every scheduled grid for two years**. No reasoning required; the answers are literal values in the bundle.

**This is accepted, not an open bug.** It is inherent to the no-server architecture: the game resolves the daily grid and judges guesses entirely client-side, which is also what makes the archive replayable with no backend. Closing it would mean validating guesses in a serverless function and never shipping the dataset — a different architecture, and the wrong trade for a casual daily puzzle. Casual players will not open devtools; determined ones would cheat regardless. Do not re-raise this as a defect.

Two **friction** measures ship anyway, because they cost nothing and fix the cases a normal player would stumble into:

- The guess autocomplete shows no production years (`nameplateLabel`, `src/lib/cars.ts`). `Decade` is a live parameter, so printing the year span handed over the answer in the UI itself. It shows no generation number either — see "Guessing is Make + Model" below for why that compromise was worse than either alternative.
- `/credits` is sorted by photographer and omits production years, so it reads as the licence-compliance list it is rather than a browsable car index. It still covers **every** published image — that part is a licence obligation and must not be narrowed.

If the exposure ever does matter, the cheapest real improvement is shipping only past-and-present grids and rebuilding daily (a scheduled Netlify build), which removes the two-year preview without touching the architecture.

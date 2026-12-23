# Importing `data/incoming/cargrid-cars.json` (3,812 records)

Plan and decision checklist for the dataset, decisions log and review report
produced in a separate Claude session. Answer the checklist in section 2 and
the import can run.

## 1. Verdict on the data

**It is usable, and it is the single biggest upgrade available to the game.**

| measure | result |
|---|---|
| records | 3,812 |
| schema shape | matches our `Car` interface exactly, all 24 fields on every record |
| overlap with our catalog | 257 records (by id) |
| genuinely new | 3,555 records |
| brands | 98, including **Nissan (139 records)** — the hole in the generation list |
| review report | 0 errors, 20 warnings, all 20 explained as judgment calls |
| `decades` consistent with production years | 3,555 / 3,555 |
| `power_output_ranges` consistent with hp | 3,514 / 3,555 — 41 use `"1001+"` for our `"1000+"` |
| hp min > max, negative hp, end year before start | 0 |
| electric cars carrying a fake displacement | 0 |

The `"1001+"` bug is the only systematic data error and `derive-fields.mjs`
overwrites that field anyway, so it costs nothing.

**Measured payoff.** Eligible categories (the floor is 8 supporting cars) go
from **113 to 207**, with `engine_position`/`powertrains` stripped:

| parameter type | now | after |
|---|---:|---:|
| brand | 22 | **84** |
| engine_layout | 7 | 16 |
| country_of_origin | 7 | 14 |
| car_class | 11 | 14 |
| power_output | 9 | 12 |
| decade | 8 | 11 |
| cylinder_count | 4 | 8 |
| body_style | 7 | 9 |
| everything else | unchanged | unchanged |

Brand nearly quadrupling is the important line: the identity axis was the
bottleneck that forced Region and Parent Group into existence.

### What is wrong with it

1. **`engine_position` and `powertrains` are on all 3,812 records and are
   unsourced.** `validate-cars.mjs` requires an approved record in
   `data/curation/provenance.json` with a source URL per field. Importing them
   as-is means 3,410 × 2 provenance records we cannot evidence. Stripping both
   fields costs **4 categories out of 211** — aspiration, engine_position and
   displacement stay at their current support either way.
2. **`image_url` is pre-filled** as `/cars/<id>.webp` on every record, but only
   the 257 overlapping files exist. 3,555 records would point at missing files.
   Must be blanked on import.
3. **397 records use values our enums reject** (section 2.2).
4. **~40 of our records exist in the file under a different id** — the same car
   twice after a naive merge (section 2.4).
5. **The 257 overlapping records disagree with ours** on nearly every field —
   216 on `engine_position`, 181 on max hp, 118 on min hp, 63 on
   `production_start`. Different conventions, not errors (section 2.3).
6. **Provenance of the facts themselves**: the log states plainly that the data
   is from the author's own knowledge, not web lookups, and that 2025–26 cars
   are least certain. That is weaker than our curation rule, which is why the
   import must not overwrite source-verified records.

## 2. Decisions to answer

### 2.1 Blocking — ANSWERED 2026-11-01

- [x] **D1 · Chinese brands → DROP BYD.** Our 8 BYD records come out, matching
      the other dataset. Consequences, measured: **no published grid is
      affected** — all 21 grids with a `Chinese` or `BYD` axis are future-dated
      and get rebuilt anyway. But the new dataset contains **zero** `Chinese`
      records (that session files Chinese-owned brands under their own
      nationality: Volvo, Polestar, Lotus, Smart, MG), so `Chinese` leaves the
      game entirely rather than shrinking, and `BYD` leaves the brand pool.
      Also removes 8 files from `public/cars/` and 8 credit entries.
      Reversible later from `data/incoming/models-by-generation.json`, which still
      lists BYD 32, Geely 25, Great Wall 23, Xiaomi 3.
- [x] **D2 · Strip `engine_position` and `powertrains` → YES.** Imported
      records carry neither. Costs 4 of 211 categories. Add back per-brand with
      citations later.
- [x] **D3 · Leave the 257 overlapping records untouched → YES.** Import only
      the 3,555 new ones. Write the field diffs to a review file so the
      overlaps can be adjudicated per-brand as a separate pass.
- [x] **D4 · Image gate → NO GATE.** User: "We simply just need to gather the
      images for the cars that do not have any." No generator change.
      **Sequencing replaces the gate**: do not regenerate future grids from the
      enlarged catalog until that wave's images have landed, so cells never
      reveal as text-only. Phase 3 therefore moves after each image wave rather
      than running once before them.

### 2.2 New values to accept — ANSWERED 2026-11-01: add everything

- [x] **D5 · `aspiration`: Supercharged** — 174 records. **Added.**
- [x] **D6 · `country_of_origin`: Australian (69), Czech (35), Romanian (24),
      Russian (21), Vietnamese (12), Dutch (6), Austrian (5), Danish (4)**
      **All added.** Croatian already existed. Note `Chinese` is removed by D1,
      so the net country count goes from 10 to 17.
- [x] **D7 · `engine_layouts`: Inline-8 (20), Flat-2 (7), Flat-12 (5), V2 (3),
      V5 (3), Single-cylinder (2), V16 (1), W8 (1)** — **all added.** Takes
      `engine_layout` from 7 eligible values to 16. Note `cylinderValues` parses
      counts out of the layout string with `/^(?:V|W|Inline-|Flat-)(\d+)$/`, so
      Inline-8, Flat-12, V2, V5, V16 and W8 all yield a cylinder count for free
      — but `Single-cylinder` does not match and must be handled explicitly.
- [x] **D8 · `fuel_type`: Hydrogen** — 6 records. **Added.** Mirai, Nexo,
      Clarity, CR-V e:FCEV. Below the floor of 8, so it will not be a live
      category until more arrive — it just stops those cars being mislabelled.
- [x] **D9 · `body_style` and `car_class`: Van** — 31 records. **Added.**
      Reverse the commercial-van exclusion in `docs/BRAND-PASS.md` and add Van
      to the frozen `car_class` enum in CLAUDE.md with its boundary note
      (Transit, Econoline, Express, Savana, ProMaster, Vandura, Damas).

### 2.3 Convention clashes with decisions we already made

- [x] **D10 · Honda Civic body style → ADOPT THEIRS.** `honda-civic-g8`
      through `-g11` become body **Sedan** and class **Sedan**; g1–g7 stay
      Hatchback. This reverses the 2026-10-29 call and is a deliberate
      exception to D3, since those four are in the overlap set.
      Impact measured before accepting: **92 grid cells lose an answer, none
      drops below the floor of 3, and no published grid is affected.**
      Re-run `validate-grids.mjs` after applying to confirm on the real data.
- [x] **D11 · Performance variants → SEPARATE BY DEFAULT.** This **reverses**
      CLAUDE.md's asterisk rule, which must be rewritten.

      > A performance version gets its own record. Fold it into its parent only
      > when it adds nothing: same `car_class`, same `body_style`, same
      > `drivetrain`, and its power sits inside a 100 hp band the base car
      > already covers. A badge-and-wheels trim 15 hp up folds in; a different
      > machine gets its own record.

      Why the field-count test was rejected: `power_output_hp_min`,
      `power_output_hp_max` and `power_output_ranges` are three fields that
      always move together, so any variant with more power than its parent
      already shows 3 differences before anything else is compared. Measured on
      six real parent/variant pairs: **7 to 9 of 13 comparable fields differ,
      every time.** A threshold that never returns "fold" is not a test.

      Why separating wins anyway — the decisive argument, and the user's:
      folding makes a record claim capability no ordinary example of that car
      had. `dodge-challenger-g3` currently spans 250–1025 hp, so **"Dodge
      Challenger" is today accepted as a correct answer to a 1000+ hp square.**
      Separating makes the Demon right and the base Challenger wrong, which is
      the better puzzle. The guess box disambiguates by name exactly as it
      already does for generations.

      Consequence: parent records must **shrink**. `dodge-challenger-g3`,
      `dodge-charger-g7` and `ford-mustang-g6` are currently the main support
      for the 701-800 and higher bands, so the shrink has to be checked against
      published grids before it lands (see §2.7).

      Also accepts all 141 variant rows in the incoming file, and resolves the
      standing contradiction that our catalog already held 19 standalone
      variant records while CLAUDE.md said to fold them.

### 2.4 Duplicate-identity mapping

~40 of our records appear in the file under a different id and must be mapped,
not imported, or the catalog gets the same car twice. Confirmed pairs include:

| ours | theirs |
|---|---|
| `ferrari-458-g1` | `ferrari-458-italia-g1` |
| `ferrari-488-g1` | `ferrari-488-gtb-spider-g1` |
| `mazda-mx-5-g1` | `mazda-mx-5-miata-g1` |
| `mazda-3-g4` | `mazda-mazda3-g4` |
| `honda-fit-g1` | `honda-fit-jazz-g1` |
| `porsche-boxster-g4` | `porsche-718-boxster-g4` |
| `porsche-cayman-g3` | `porsche-718-cayman-g3` |
| `subaru-crosstrek-g1` / `-g2` | `subaru-xv-crosstrek-g1` / `-g2` |
| `subaru-tribeca-g1` | `subaru-b9-tribeca-tribeca-g1` |
| `subaru-xt-g1` | `subaru-xt-alcyone-g1` |
| `toyota-supra-g1` | `toyota-celica-supra-g1` |
| `kia-optima-g3` | `kia-optima-k5-g3` |
| `mitsubishi-pajero-g2` | `mitsubishi-pajero-montero-g2` |
| `pontiac-firebird-g2` / `-g3` / `-g4` | `pontiac-firebird-trans-am-g2` / `-g3` / `-g4` |
| `plymouth-barracuda-g3` | `plymouth-barracuda-cuda-g3` |
| `land-rover-defender-g3` | `land-rover-90-110-defender-g1` |
| `mclaren-570s-g1` | `mclaren-570s-570gt-540c-g1` |
| `mercedes-benz-300sl-g1` | `mercedes-benz-300-sl-g1` |
| `volvo-v70-g1` | `volvo-s70-v70-g1` |
| `gmc-jimmy-g1` | `gmc-s-15-jimmy-jimmy-g1` |
| `volkswagen-atlas-g1` | `volkswagen-atlas-teramont-g1` |

- [x] **D12 · Which id wins on a mapped pair → OURS.** Their row is dropped
      and logged in `import-map.json` as mapped-and-skipped, so the pairing is
      recorded rather than silently lost. Published grids, `/credits` and the
      files in `public/cars/` all reference our ids.

Also needing a judgment, because the generation numbers disagree rather than
the names:

- [x] **D13 · Clashing generation numbers → WHICHEVER IS ACCURATE.** Where our
      numbering and theirs disagree on a shared nameplate, research the
      nameplate and renumber to the truthful sequence, per CLAUDE.md's existing
      rule. Neither file wins by default. The 2013 Dodge Dart is not g2 when
      ours correctly holds the 1967–76 car at g4. Produce the list of affected
      nameplates during Phase 2 and record each decision with its source.

      **Correction to an earlier draft of this doc:** `chevrolet-malibu-g1`
      (1964–67), `chevrolet-suburban-g1` (1935–40), `ford-f-150-g1` (1975–79)
      and `chevrolet-blazer-g1` (1969–72) are **not** mis-numbered. Ours count
      generations of the nameplate; theirs count the underlying platform
      (their Suburban starts at g7, their F-150 at g10). Two schemes, not a
      bug. Ours matches CLAUDE.md, which scopes `generation` to the nameplate
      as curated. Their rows for these nameplates need renumbering on import,
      not ours.
- [x] **D14 · Our five genuinely mis-numbered records → FIX ALL FIVE NOW.**
      `rolls-royce-phantom-g1` (2003) → g7 · `jaguar-xj-g4` (2009, X351) → g8 ·
      `mercedes-benz-s-class-g1` (1972, W116) → g2 ·
      `jaguar-s-type-g1` (1999) → g2 · `infiniti-q60-g1` (2017) → g2.
      Each is a new id, so the `public/cars/` file, the `image-credits.json`
      key and any `aliases` move with it. Re-run `validate-grids.mjs`
      afterwards — ids are not used in grid matching, but the image/credit
      triple must stay consistent or `make-catalog` drops the car to unplayable.
      **Toyota Land Cruiser is left alone and flagged**: our g1 is the 1951 BJ,
      theirs the 1955 20-Series, and the BJ is a defensible first generation.

### 2.5 Class and body judgment calls — ANSWERED 2026-11-01

**All recommendations accepted as written.** Each is listed below as applied,
so any single one can be overturned later without revisiting the rest.

- [ ] **D15 · Chevrolet Corvette C8** — Sports Car (theirs) or Supercar, given
      the 1,064–1,250 hp ZR1/ZR1X? *Recommend: Sports Car*, matching our C1
      and the "every 911 is a Sports Car" rule.
- [ ] **D16 · Dodge Challenger Demon 170** (1,025 hp, 2023) — its own record?
      *Recommend: no*, fold into `dodge-challenger-g3` per the asterisk rule.
- [ ] **D17 · Ford Falcon (Australian) XR–XY / XA–XC** — Sedan or Muscle Car?
      *Recommend: Muscle Car*, except CLAUDE.md says Muscle Car must be
      American, so *recommend: leave as Sedan* and note the rule blocks it.
- [ ] **D18 · Ferrari 360 vs F430 class line** — theirs splits Sports Car /
      Supercar there. *Recommend: accept.*
- [ ] **D19 · GMC Syclone / Typhoon** — Pickup/SUV (theirs), or Muscle Car /
      Sports Car? *Recommend: accept theirs.*
- [ ] **D20 · Holden Barina** — one catch-all row across four unrelated
      platforms. *Recommend: split*, or drop until split.
- [ ] **D21 · Mazda R360 engine layout** — new `V2` value or fall back to
      `Inline-2`? *Recommend: `V2`*, if D7 is accepted.
- [ ] **D22 · Mini Moke** — Convertible/Off-Road (theirs) or Hatchback?
      *Recommend: accept theirs*, and accept the resulting `class-drive`
      warning (Off-Road without 4WD) for it, the Ariel Nomad and the VW Thing.
- [ ] **D23 · Chinese-built but non-Chinese-badged cars** — Mazda CX-6e / EZ-6,
      SAIC-era MG, Smart #1/#3/#5, Toyota bZ3, Mini Aceman, Volvo EM90/ES90.
      *Recommend: keep all*, country follows the brand.
- [ ] **D24 · Tesla Semi** — classed Van, hp estimated. *Recommend: drop.*
- [ ] **D25 · Holden Commodore VE** — add Pontiac to `brands` for symmetry with
      the G8? *Recommend: yes.*
- [ ] **D26 · GM eAssist and Saturn Green Line** — Hybrid (theirs, because GM
      marketed them as hybrids) or Gasoline (our mild-hybrid rule)?
      *Recommend: Gasoline*, consistent with the Mercedes EQ Boost treatment in
      the same log.

### 2.6 Not decisions — records to re-verify before they reach a grid

Flagged as uncertain by the log itself. These import fine; they just need a
source pass, and they should not be in the first image wave.

Rivian EDV and R2 hp · Rolls-Royce pre-1998 hp (Phantom I–VI, Silver Ghost,
Silver Shadow, Camargue) · RUF RCT and RGT · Subaru Trailseeker, Uncharted,
2026 Crosstrek/Forester hybrids · Saleen S302 · Zenvo Aurora · Audi RS 5 PHEV
(~630 hp) · Buick Electra E5 · Brabus 850 and SV12 S displacement · Maybach W3
and Zeppelin · Renault Twingo E-Tech 2026 · VW T-Roc 2nd gen · Studebaker and
Bentley pre-war figures · every pre-war row with a wide catch-all hp range.

Plus the 20 warnings from `docs/IMPORT-SOURCE-VALIDATION.md`: 15 cars over 1,000 hp not classed
Hypercar, 4 RWD Off-Road cars, and `daewoo-damas-g1` in production under a
defunct brand.

### 2.7 Un-folding queue (consequence of D11)

**Published grids are safe.** Verified by collapsing `dodge-challenger-g3`,
`dodge-charger-g7` and `ford-mustang-g6` to their *minimum* horsepower — a
harsher cut than any real split — and re-running the per-cell count and the
perfect matching over all 11 published grids:

- **0 of 11 broken**, lowest cell count 3, which is exactly the floor.
- No published grid uses a power band above `301-400` at all, so the high bands
  are not load-bearing in the archive.
- The thinnest cell those three appear in is *Ford × Inline-4* at 8 answers,
  and an hp change cannot affect `engine_layouts` membership anyway.

**32 records have an hp span of 2.2× or wider**, which is the signal for a
folded variant. They need a per-record decision, not a mechanical cut — several
are legitimately wide because one generation was sold with both a small diesel
and a big V8. Worst offenders:

| record | span | note |
|---|---|---|
| `dodge-challenger-g3` | 250–1025 (4.1×, 9 bands) | Demon/Hellcat → split |
| `mercedes-benz-e-class-estate-g1` | 87–342 | E55 AMG is AMG-badged → split |
| `kia-ev6-g1` | 168–577 | EV6 GT → split |
| `ford-mustang-g5` / `-g6` | 210–662 / 305–760 | GT500 → split |
| `dodge-charger-g7` | 292–797 | Hellcat Redeye → split |
| `chevrolet-camaro-g6` | 275–650 | ZL1 → split |
| `volkswagen-golf-g8` | 89–242 | GTI/R, different `car_class` → split |
| `tesla-cybertruck-g1`, `rivian-r1s-g1` | 315–845, 402–1025 | top trims of one model → judgment |
| `dodge-challenger-g1`, `chevrolet-chevelle-g2`, `plymouth-barracuda-g3` | 145–425, 140–450, 125–425 | **engine options, not separate models → keep folded** |
| `honda-civic-g4/g5/g6`, `subaru-360-g1` | 70–168 … 16–36 | market engine choices → **keep folded** |

25 of the 32 span three or more power bands. Five are BYD records that D1
deletes, so they drop out of this queue.

Each split is two edits: shrink the parent to its base line-up, and add the
variant as its own record with its own image. The variant needs an image like
any other car, and some variants are visually near-identical to their parent
(an S4 next to an A4), so the contact-sheet review matters more here than
usual — label the sheet with the chassis code.

## 3. Execution plan

### Phase 0 — decisions and enums
Answer section 2. Then extend `src/lib/types.ts` and `src/lib/parameters.mjs`
with the accepted values (D5–D9), and `scripts/make-names.mjs` with the 54 new
brands. Add Van to the `car_class` enum block in CLAUDE.md with its boundary
rule, and reverse the van exclusion in `docs/BRAND-PASS.md`.

### Phase 1 — rules, removals and renumbering

**Status 2026-11-01: steps 1–4 and 6 DONE and verified. Step 5 reopened — see
the note after the list.**

Verification after steps 1–4: catalog 319 → **311 cars, 45 makes, 311/311
playable**. `validate-cars` reports **57 errors, all pre-existing provenance,
zero new**. Published grids **11/11 valid, fingerprint `eba29a625acecafc`
unchanged**. 27 future grids broke on the BYD/Chinese removal and were rebuilt:
schedule regenerated from 2026-11-02 for 731 days, now **742/742 valid**,
runway through 2028-11-01. `tsc`, `eslint` and `npm run build` all clean.
Eligible categories 113 → **111** (lost `Chinese` and `BYD` as expected).

No image gate (D4). Instead:

1. Rewrite the asterisk rule in CLAUDE.md per D11, and add Van to the frozen
   `car_class` enum per D9.
2. Delete the 8 BYD records, their 8 files in `public/cars/` and their 8 credit
   entries (D1).
3. Renumber the five mis-numbered records (D14), moving each image file and
   credit key with its new id.
4. Apply the Civic g8–g11 body change (D10).
5. Work the un-folding queue in §2.7. **Reopened — do this with the import,
   not before it.** Two findings:

   - **The 2.2× hp-span screen under-detects.** It catches 28 records but
     misses `tesla-model-x-g1` (670–1020, Plaid — only 1.5×) and
     `rivian-r1t-g1` (533–1025, Quad — 1.9×). A ratio cannot find a variant
     whose base car is already powerful. The real queue is "records whose top
     figure comes from a separately-badged trim", which needs a pass over all
     311, not a filter.
   - **The import half-covers it, with the opposite convention in places.** It
     supplies `dodge-challenger-srt-demon-g3` (808–840), `volkswagen-golf-r-g6`
     …`-g8`, `mercedes-amg-e-55-amg-g1/g2`, `pontiac-firebird-trans-am-g2`…`g4`
     — but it folds Shelby GT500 into Mustang and ZL1 into Camaro, and has no
     row for Cyberbeast, Rivian Quad, Tesla Plaid, EV6 GT or SVT Cobra.

   So importing first would **double-count**: the catalog would hold our
   `dodge-challenger-g3` at 250–1025 *and* their Demon record at 808–840, with
   the Demon's power counted twice. Shrinking a parent must therefore happen in
   the same operation that imports its variant. Fold this into Phase 2 as a
   per-nameplate reconciliation rather than a separate pass.

   (Unrelated but worth knowing: their `dodge-demon-g1` at 125–275 is the
   1971–72 Dart-based Dodge Demon, a different car from the Challenger SRT
   Demon. Both ids are distinct, so neither collides.)
6. `derive-fields.mjs` → `validate-cars.mjs` → `validate-grids.mjs --min 3`.

### Phase 2 — import

**Status 2026-11-01: staging complete. 3,517 records staged, all passing
`validateCar`. Wave 1 (Nissan, 125) moved into the catalog; images in flight.**

**Staged, not merged — a correction to this plan's original shape.** The game
resolves grid answers client-side from `cars.json`, so a record added there is
a live answer immediately, and with no image it renders a text tile. The
standing rule is that a car ships only with accurate data *and* an accurate
image, so the import lands in `data/incoming/cargrid-import.json` and crosses
into the catalog one brand at a time via `scripts/move-import-wave.mjs`, each
wave finishing its images before the next starts. Nothing reaches players until
a deploy, so a half-finished wave in the working tree is invisible.

The transform: 3,812 incoming → 257 dropped as already ours (D3) → 36 dropped
as mapped duplicates (D12) → 3 renumbered (D13) → 2 deferred as double-counts →
**3,517 staged**. No id collides with the catalog or with another staged record,
and every id encodes its own generation as `validate-cars` requires.

Four classes of defect found and fixed in staging, none left:

| problem | records | fix |
|---|---:|---|
| noncanonical `make` | 83 | `canonicalMakeName` — Citroen→Citroën, Mini→MINI, Vinfast→VinFast |
| noncanonical `brands[]` | 104 | same |
| stale power buckets | 41 | re-derived; the import writes `"1001+"` for our `"1000+"` |
| `make` mangled by title-casing | 4 brands | added RUF, SEAT, SS, SsangYong to `make-names.mjs` |

Also added: the eight new countries to `REGION_BY_COUNTRY` in `parameters.mjs`,
with **Australian mapped to a new `Oceanian` region** (69 cars, comfortably over
the floor). Without that mapping those records would silently drop out of the
Region parameter.
1. Write `data/curation/import-map.json`: the ~40 duplicate-identity mappings
   from 2.4, plus every id excluded by a decision.
2. Transform in the scratchpad, not in place — strip `engine_position` and
   `powertrains` (D2), blank `image_url`, drop mapped and excluded ids, drop
   the 257 overlaps (D3).
3. `node scripts/derive-fields.mjs` (fixes `"1001+"`), `normalize-makes.mjs`,
   `validate-cars.mjs`. Expect 0 new errors; the 57 pre-existing provenance
   errors are unrelated and tracked separately.
4. `make-catalog.mjs` — expect roughly 3,850 cars, 319 playable.

### Phase 3 — grids, after each image wave
There is no image gate, so a car becomes a grid answer the moment it is
imported — which would fill cells with text tiles. **Sequencing replaces the
gate:** do not regenerate the future schedule from the enlarged catalog until
that wave's images have landed. Phases 3 and 4 therefore alternate.

Per wave: keep dates through today, regenerate the future, then
`validate-grids.mjs --min 3 --min-days 90` and `generate-grids.mjs --report`.
Past grids must stay byte-identical; fingerprint before and after.

### Phase 4 — images, in waves
3,555 images cannot be reviewed in one pass. At the observed rate — roughly a
quarter rejected on the first attempt, reviewed by eye on contact sheets — this
is **15 to 20 waves of 150–250 cars**. Each wave is the standard pipeline from
`docs/BRAND-PASS.md` steps 4–5, and each wave is what actually releases that
slice of the catalog into grids.

Wave order, highest value first:

1. **Nissan (125)** — the brand the game is missing entirely.
2. **Brands that cross the 8-car floor for the first time** — the 54 new makes,
   taking brand from 22 to 84 eligible values.
3. **Missing generations of nameplates already in the game** — Corolla, Camry,
   Accord, Impala, Golf, 911, Mustang. Depth, and the easiest photos to source.
4. **Defunct brands** — Pontiac, Mercury, Oldsmobile, Holden, Plymouth,
   Studebaker — which is the thinnest live category at 14 cars.
5. Everything else, newest first; 2,442 of the new records start in 1990 or
   later, and Commons coverage is far better for those than for the 206 pre-1960
   rows.

Wikimedia Commons stays the only source, and the chassis codes in
`data/incoming/models-by-generation.json` are the search keys that make the right
generation come back.

## 4. What I am not doing without being asked

- Touching any of the 257 existing records (D3).
- Adding `engine_position` or `powertrains` without a citation (D2).
- Re-pointing `image_url` at a file that does not exist.
- Importing the Chinese brands the log removed, or re-removing our BYD records.

## 5. Wave log — decisions taken as brands landed

### Jaguar (2026-11-19) — 26 staged, 22 shipped, 4 parked

**Two records excluded outright as competition cars**, under the "road cars
only" rule: `jaguar-c-type-g1` (1951-53) and `jaguar-d-type-g1` (1954-57).
The decisive evidence is a third record in the same wave — the **XKSS** exists
precisely because the D-Type was *not* road legal, so Jaguar converted leftover
chassis into road cars. `jaguar-xkss-g1` ships; the racers do not. This is the
same reasoning that excluded `nissan-r390-gt1-g1`.

**Three nameplates renamed before the wave landed**, all caught by reading the
model strings rather than by a test:

| staged as | shipped as | why |
|---|---|---|
| `Mark 1 (2.4 / 3.4)` | `Mark 1`, aliases `2.4 Litre`, `3.4 Litre` | a stray slash and an unreadable dropdown row |
| `XJ-S / XJS` | `XJ-S`, alias `XJS` | both halves normalise to `xjs`, so the slash carried nothing |
| `XK8 / XKR` | `XK` g1, aliases `XK8`, `XKR` | **the catalog already held `jaguar-xk-g2`** — numbering that asserts a g1 exists. The XK8 is that g1, so shipping it under its own name would have split one lineage across two dropdown rows |

`XK` g1 also took `car_class: Coupe` from g2, per the GT → Coupe rule; one
nameplate had been about to hold two classes. The folded XKR keeps the 290-400
hp span — 1.4x, well inside the 2.2x un-folding signal in §2.7, and a
supercharged engine option rather than a different machine.

**A pinned file was keyed to the wrong generation.** `PINNED_FILES` mapped
`jaguar-s-type-g1` to a photo of the 1999-2007 X200 — which `jaguar-s-type-g2`
was already published with. It went unnoticed while the 1963 S-Type was still
staged; importing it put one photo on two generations. Re-keyed to g2.

**Parked (4):** `jaguar-mark-1-g1` (both rounds returned a grille close-up),
`jaguar-mark-vii-g1` (only a coachbuilt Beutler convertible exists on Commons;
the record is the saloon), `jaguar-xf-g2` (both rounds returned the Sportbrake
estate, adjacent frames from the same motor show), `jaguar-xk-g1` (round 1 gave
the 2007 X150, round 2 a rear three-quarter).

**Round 1 was 14/26 (54%), round 2 took it to 22/26 (85%)** — the recovery the
failure taxonomy predicts, because most round-1 faults were framing and wrong
generation on a *searchable* name. The two that recurred identically were the
XF Sportbrake and the Mark VII convertible: body-variant faults, where the wrong
body is the better-photographed one.

**Jaguar's Mark series is a worked example of the near-identical-name hazard.**
Mark 1, Mark 2, Mark VII, Mark IX and Mark X are five different cars whose names
differ by one token, and search cannot separate them: the Mark 1 record drew a
Mark VIIM, and the Mark 2 record drew a Mark IX. Expect this wherever a marque
numbers its models rather than naming them.

### Chevrolet (2026-11-19) — 131 staged, 95 shipped, 36 parked

The biggest wave so far, and it **unlocked `brand:GMC`** — not from GMC records,
of which none were imported, but from Chevrolet's rebadged twins carrying GMC in
`brands`. GMC reached 12 nameplates and now appears in 10 grids.
`brand:Chevrolet` went from 21 nameplates to 74.

**One record excluded:** `chevrolet-caprice-ppv-g1` (2011-2017). The Caprice PPV
was sold to law-enforcement agencies and never to the public, so it fails
"road cars only" the same way a race car does — and every photo of one is a
police car, which pass 1 rejects anyway.

**Four nameplate splits fixed before landing**, only one of which any test
would have caught:

| staged as | shipped as | caught by |
|---|---|---|
| `Chevy II / Nova` g1-g2 | `Nova` g1-g2, alias `Chevy II` | **the test** — slash variant of the existing `Nova` g3 |
| `Bolt` g2 | `Bolt EV` g2, alias `Bolt` | reading the names: the catalog holds `Bolt EV` g1 |
| `K5 Blazer` g2 (1973-91) | `Blazer` g2 | reading the years |
| `Blazer` g2 (1995-2005) | `S-10 Blazer` g2, alias `Blazer` | reading the years |

Blazer was the interesting one. Three unrelated vehicles sat under one
continuous generation count: the full-size K5, the S-series, and the 2019
crossover. The live `chevrolet-blazer-g1` (1969-72) is a K5, so the K5 lineage
keeps the name and the S-series gets its own:

- **Blazer** g1 1969-72 + g2 1973-91 (one real lineage) + g3 2019- (name reuse)
- **S-10 Blazer** g1 1983-94 + g2 1995-2005 (one real lineage)

**Renaming `Bolt` to `Bolt EV` is what exposed a wrong-generation photo.** Once
the two generations shared a nameplate, the round-2 fetch for the 2026 car
returned the *identical Commons file* already published on the 2017-2023 Bolt.
Unifying a split name makes the duplicate-source test able to see the lineage.

**I skipped the filename pass on round 2 and it cost five records.** Pass 1 ran
properly on round 1 but not on round 2, where only the fetcher's *search terms*
were read, not the filenames it came back with. Running it late caught five
photos my eye had passed: a Malibu **wagon** on a Sedan record, a Caprice
**Convertible**, an Impala **Sport Coupe**, a Monza **Towne Coupe** on a
Hatchback record, and a Nova **Super Sport Coupe**. The wagon only became
obvious when `recrop-wide-images` rendered the *whole* frame and the tailgate
appeared — the contact-sheet crop had hidden it.

**Both passes run on every round, not just the first.** That is the rule this
wave was the counter-example to.

**Round 1 was 77/131 (59%), round 2 took it to 95/131 (73%)** — below the usual
70-90% band at round 1 because of two structural problems with this marque:

- **Body style.** Chevrolet's 1950s-70s nameplates are recorded as `Sedan`, but
  Commons overwhelmingly photographs the 2-door hardtops and convertibles,
  because those are what enthusiasts keep. Bel Air lost 6 of 8 generations this
  way, Impala 4 of 9, Caprice 3 of 4. These are **identity faults**: round 2
  returned another coupe or convertible almost every time.
- **Name ambiguity on short model names.** `Tracker` returned a Corvette in
  front of a MiG, `Montana` a school bus (twice), `Silverado` an ambulance and
  then a Suburban, `Trailblazer` a row of police pickups, and `Nova` a wedding
  photograph.

Also parked: `chevrolet-vega-g1` (a cutout illustration, then a partial crop)
and `chevrolet-suburban-g10` (a presidential motorcade).

### Dacia (2026-11-19) — 21 staged, 20 shipped, 1 parked

**Picked for a new country, not for size.** Dacia was the only brand left in
the queue that opens a `country_of_origin` axis — **Romanian**, at 14
nameplates — alongside `brand:Dacia` at 15. CLAUDE.md calls the identity axis
the game's bottleneck, so a whole new country from 21 records is the best
value-per-record left in the queue. Both now appear in 11 grids. It beat
Bentley (3 unlocks, but two at margin +0) and Audi/BMW/Hyundai/Opel, which
unlock nothing between them.

**Folded away the Sandero Stepway (3 records).** It is a raised trim, not a
model: same `car_class`, same `body_style`, same `drivetrain`, same fuel and
engines, and gens 1 and 2 were **spec-identical** to the Sandero records they
shadowed while gen 3 was a strict subset. That is exactly CLAUDE.md's fold
test. Keeping them would have added three nameplates that answer every square
the Sandero answers — one car counted twice in `minSupport`, which is the
fault the nameplate rule exists to stop. "Sandero Stepway" and "Stepway" live
on as aliases, so search still finds them.

This cost real eligibility and was still right: brand:Dacia fell from 17
nameplates to 15 and Romanian from 16 to 14. **Margin is not a reason to keep
a duplicate nameplate.**

Also renamed `SupeRNova` → `SuperNova` (Dacia's stylised badge reads as a typo
in a dropdown row), keeping the stylisation as an alias.

**19 of 21 on round 1 — 90%, the best wave yet**, and the reason is the
mirror image of Chevrolet's problem: Dacia is a modern, European, volume brand
whose cars are photographed in car parks and at motor shows rather than
preserved by collectors. No body-style drift, no near-identical model names,
no race liveries. Only two faults: a rear three-quarter of the Nova and a
Sandero buried under dealer advertising decals. The Sandero recovered on round
2; the Nova returned the same photo and is parked.

**A side effect of the fold worth noting:** `dacia-sandero-g2` is photographed
as a Stepway. Under the fold that is accurate — the Stepway *is* the Sandero
in this catalog — but it is the kind of thing that looks wrong to someone who
does not know the records were merged.

### Lada (2026-11-19) — 21 staged, 18 shipped, 3 parked

The Dacia play again, and the last one available: **`country_of_origin:Russian`**
at 17 nameplates, alongside `brand:Lada` at 17. Both margin +9. No other staged
brand opens a country. A side benefit — `lada-largus-g1` carries Dacia in
`brands` (it is a rebadged Logan MCV), so it lifted `brand:Dacia` to 16 as well.

Renamed `2101 (Zhiguli)` → `2101`, keeping `Zhiguli` and `VAZ-2101` as aliases;
parentheses in a model name read as a note rather than a name in the dropdown.

**The 210x series was the test this wave was picked to fail, and it passed.**
2101, 2103, 2104, 2105, 2106 and 2107 are six near-identical boxy saloons whose
names differ by one digit — exactly the hazard that sank Mercedes-AMG's C/E/S/SL
63. It worked because **they are separable by headlight**, which a contact sheet
shows plainly even when the filename is useless:

| model | tell |
|---|---|
| 2101, 2102 | single round headlights |
| 2103, 2106 | quad round headlights |
| 2104, 2105 | rectangular headlights |
| 2107 | rectangular, plus the raised chrome radiator grille |

Export names are the other half of it: Lada 1200 = 2101, 1500 = 2103,
1600 = 2106, and "Nova" = the 2105/2107 family, so a filename naming one of
those still identifies the car. Round 1 lost four of the six to **rear
three-quarter shots** — a framing fault, not an identity fault — and round 2
recovered 2103, 2106 and 2107.

**Parked (3):** `lada-2102-g1` (both rounds returned one photo containing two
cars, a Polski Fiat and a 2101 saloon, neither of them the wagon),
`lada-samara-2-g1` (the same snowy rear shot twice), and —
the real loss — **`lada-niva-niva-legend-g1`**. The Niva is Lada's most
recognisable car and its only genuine off-roader, and search returned a trailer
bed on round 1 and a 2104 estate on round 2. `Niva Travel` did ship, so the
nameplate family is represented, but the original 2121 is worth a pinned
`PINNED_FILES` entry rather than another search.

**One photo of a lamp.** `lada-granta-g1` round 1 came back as a German
technical illustration of a daytime running light with green arrows drawn on
it — the filename said "Obere Tagfahrleuchte für Kraftfahrzeuge" and the
contact sheet showed the arrows. Both passes caught it independently.

**The Granta also shows why the four recrop options exist.** At 2.35:1 the
`attention` strategy chose the car's *back half*; only `entropy` contained the
grille and badge. A face identifies a car and a rear quarter does not, so the
automatic winner was the wrong answer again.

### Bugatti (2026-11-19) — 13 staged, 12 shipped, 1 parked

**Picked to repair a fragile category, not just to add one.** With every
country axis taken, the remaining value is in the THIN list from
`generate-grids.mjs --report`, where `car_class:Hypercar` sat at 9 nameplates
with only **3 partners** — one lost photo from falling out of the pool
entirely. Bugatti was the single brand that both unlocks categories and fixes
that:

| category | before | after |
|---|---|---|
| `car_class:Hypercar` | 9 plates, 3 partners | **14 plates, 5 partners** |
| `power_output:1000+` | 13 | **18** |
| `brand:Bugatti` | — | **13** (new) |
| `engine_layout:Inline-8` | — | **11** (new) |

Two unlocks and a repair from 13 records. `Inline-8` is a genuinely new kind of
axis — it exists because Bugatti's pre-war straight-eights (Types 35, 41, 43,
55, 57, 101) arrived all at once.

**Excluded `bugatti-bolide-g1`.** The Bolide is track-only and Bugatti does not
sell it road-legal — the same class as Ferrari's FXX and the Aston Vulcan,
which CLAUDE.md names explicitly.

**Kept the Type 35, and the reasoning is worth recording because it cuts the
other way from the Jaguar C-Type and D-Type.** All three are competition cars
with a road sibling in the same wave (Type 43 here, XKSS there). The difference
is a fact, not a judgment: the D-Type was **not road legal**, which is *why*
Jaguar converted leftover chassis into the XKSS. No equivalent is true of the
Type 35 — it predates type approval, and the detuned Type 35A was sold for road
use. CLAUDE.md's test is "whether a road-legal version was sold", and for the
Type 35 one was.

**Its photo is parked anyway, on photo grounds.** Round 1 returned a blue GP car
carrying race number 13; round 2 a yellow Type 35C carrying number 21. Every
surviving Type 35 wears a roundel, because racing is what they are for. The
record stays in the catalog's parked list and wants a pinned `PINNED_FILES`
entry for a road-equipped car with wings and lamps, not a third search.

**12 of 13 on round 1 — 92%.** Exotic cars are the best-photographed subjects
on Commons: museum pieces shot in good light from the front three-quarter, and
motor-show cars on turntables. The opposite of the Chevrolet problem.

**The Type 55 is a clean case of pass 2 overturning pass 1.** Its filename reads
"1932 Bugatti **Coupe** Type 55" against a `Convertible` record — a body
mismatch on paper. The photograph is plainly an open roadster. "Coupé" in
1930s French coachbuilding is not the modern body term.

### VinFast (2026-11-19) — 12 staged, 10 shipped, 2 parked

**`country_of_origin:Vietnamese`**, the last new country left in the queue, at
10 nameplates alongside `brand:VinFast` at 10. In 9 and 6 grids.

**Both sit at margin +2, and that is a standing risk, not a footnote.** Two
lost photos and either category drops out of the pool and invalidates the
grids built on it — the Tata Motors situation again, and worse, because the
two parked records (`vinfast-vf-6-g1`, `vinfast-vf-e34-g1`) are the obvious
restorations. **Restoring either one is worth more than it looks**: it is the
difference between a fragile axis and a safe one.

**A numeric model family needs a cross-model filename check, not a word list.**
VF 3, 5, 6, 7, 8, 9 and e34 are seven names one character apart, and the
generic "police / rally / interior" word list is blind to the fault that
actually occurs — a photo of the *wrong sibling*. Checking each candidate's
filename against **every other model name in the same wave** caught three
faults in one pass that no amount of looking would have settled:

- `vinfast-vf-6-g1` drew the identical file as `vinfast-vf-7-g1`
- `vinfast-vf-5-g1` drew a photo captioned as holding a VF 5, a VF 8 *and* a
  VF 9 — three cars, and nothing says which is which
- `vinfast-vf-e34-g1` drew a Limo Green taxi

This check is cheap and should be run for any marque whose models differ by a
digit — Lada's 210x, Infiniti's Q/QX, Alpina's B3/B5/B7, BMW's 3/5/7.

**VF 6 is parked as an identity fault, confirmed by the mechanism rather than
guessed.** Round 1 returned a VF 7; round 2 returned a VF 8. A different wrong
sibling each time is the signature of a search that cannot separate the
candidates, and no third round fixes it. It needs a pinned file.

**58% on round 1, 83% after round 2** — below Dacia's 90% despite both being
modern volume brands, and the reason is instructive: VinFast's catalogue is
*one model family of near-identical electric crossovers*, where Dacia's is a
set of visually distinct cars with distinct names. **Model-name distinctiveness
predicts attrition better than era or region does.**

### Bentley and Rolls-Royce (2026-12-22): 34 + 26 staged, 60 shipped, 0 parked

Unlocked `brand:Bentley`, `brand:Rolls-Royce` and `decade:1920s`. W12 stops at 7
nameplates, one short, because folding the split Flying Spur name cost it one.

**Names.** "Continental Flying Spur" and "Flying Spur" were one lineage under two
names; now Flying Spur g1-g3 with an alias. "Continental (convertible)" is now
"Continental": the bracket gave away the body style.

**Class.** Continental GT g2-g4, Continental T, R Type Continental, Bacalar and
Batur moved from Sports Car to Coupe, per the grand-tourer rule in CLAUDE.md.

**Figures checked against Wikipedia.** Racing outputs removed from road cars
(4 1/2 Litre 240 -> 175 hp, Speed Six 200 -> 180). Continental R and T max 420.
T-Series matched to the Silver Shadow it is (172-200, 189-200). 8 Litre ends
1932, Phantom II 1935, Silver Wraith 1958. The already-live Continental GT g1
stopped at 552 hp; the Supersports made 621.

**The fetcher was hiding failures.** Round 1 reported 26 of 34 Bentleys as having
no free image. Commons search was overloaded and said so in an HTTP 200 body.
With retries: 0 genuine misses. Earlier waves ran on the same code, so the 329
parked cars are worth another pass, starting with the 14 that never recorded a
single candidate.

### The set-aside cars (2026-12-22): 329 parked, 325 restored, 3 dropped, 1 still parked

Photos were chosen from Commons category listings with `pick-car-images.mjs`
rather than taken from search. 328 of 329 had a usable one.

**Still parked:** `lincoln-continental-g6` (1980-81). Every candidate was a Mark
VI, which is a separate model, a Town Car of another year, or a postcard.

**Dropped as duplicates of live records:** `mercedes-amg-gt-g1` (live as
`mercedes-benz-amg-gt-g1`), `nissan-patrol-g2` (the same 160 series as
`nissan-patrol-g3`), `holden-gemini-g2` (same name and car as `isuzu-gemini-g2`,
which already lists Holden). Rebadges with a *different* name were kept, as the
catalog already does for Jackaroo/Trooper: C-Zero, iOn, Jackaroo g2, Tracker, Rodeo.

**Corrected from general knowledge, not from a cited source, so worth a check:**

- `chevrolet-bel-air-g1`: Sedan -> Coupe (1950-52 was a two-door hardtop only)
- `ford-mustang-g7`: top figure 815 -> 500 hp; 815 is the GTD, a separate machine
- `isuzu-i-series-g1`: V8 removed, top figure 300 -> 242 hp
- `chrysler-town-and-country-wagon-g1`: 1980s front-drive four-cylinder added,
  floor 115 -> 84 hp
- `renault-megane-rs-g3` (already live) was a copy of g4, with g4's photo. Now the
  2009-2016 car, 247-271 hp per the staged import record, with its own photo

**Known and left alone:** the AMG GT is split across two makes (g1 Mercedes-Benz,
g2 Mercedes-AMG), so it is two guesses. `ford-focus-g4` still includes the ST,
matching g2 and g3.

**Photos:** 110 were wider than 1.7:1. 107 use the `whole` treatment, because a
crop cut off the nose or tail.

**Names unified:** "S40 / V50" is now S40 g2 (alias V50), and "Type 2 / Vanagon" is
Type 2 (Transporter) g3 (alias Vanagon). Each was one car under two names.

### Audi (2026-12-22): 107 added, 0 without a photo, 0 dropped

**Corrected before adding**

- `audi-100-g3`: 2.0 diesel makes 70 PS (69 hp). Wikipedia: Audi 100
- `audi-100-g4`: Floor missed the 2.4 D diesel, 60 kW (80 hp). Wikipedia: Audi 100
- `audi-80-g3`: 168 hp is the Audi 90 20V; the strongest European Audi 80 B3 is the 2.0 16V at 137 PS. Wikipedia: Audi 80
- `audi-80-g4`: 2.3 E five-cylinder was missing; 1.6 export engine is 71 PS. Wikipedia: Audi 80
- `audi-90-g1`: 1.6 turbodiesel four-cylinder (70 PS) was missing. Wikipedia: Audi 80
- `audi-90-g2`: 1.6 turbodiesel four-cylinder (80 PS) was missing. Wikipedia: Audi 80
- `audi-a1-g1`: 252 hp and AWD belong to the A1 quattro (333 built) and S1, different machines; ordinary A1 tops out at 192 PS, front-drive. Wikipedia: Audi A1
- `audi-a1-g2`: Production ended April 2026. Wikipedia: Audi A1
- `audi-a3-g2`: 1.6 TDI came in a 90 PS version. Wikipedia: Audi A3
- `audi-a4-g2`: 1.9 TDI came in a 100 PS (99 hp) version. Wikipedia: Audi A4
- `audi-a5-g3`: e-hybrid quattro (299 and 367 PS) added March 2025. Wikipedia: Audi A5
- `audi-a6-allroad-g4`: allroad C8 ran 2019-2025. Wikipedia: Audi A6
- `audi-a6-e-tron-g1`: Floor missed the 210 kW base model; ceiling was the S6 e-tron. quattro is 340 kW with boost. Wikipedia: Audi A6 e-tron
- `audi-a6-g5`: C8 ended 2025 (C9 since April 2025). Wikipedia: Audi A6
- `audi-a7-g2`: Global production ended 2025; only the China-only A7L continues. Wikipedia: Audi A7
- `audi-a8-g4`: Production ended October 2026. Wikipedia: Audi A8
- `audi-coupe-g2`: 230 hp is the S2, a separate model with its own article; 2.8 V6 is 128 kW. Four-cylinder 2.0E and 2.0 16V were missing. Wikipedia: Audi Coupé, Audi 80 (2.8 E output)
- `audi-e-tron-gt-g1`: 912 hp is the RS e-tron GT performance; base quattro is 390 kW with boost. Four-door, and its twin the live porsche-taycan-g1 is classed Sedan. Wikipedia: Audi e-tron GT
- `audi-e-tron-q8-e-tron-g1`: Two names in one; 496 hp is the S / SQ8 version, the 55 makes 300 kW with boost. Wikipedia: Audi Q8 e-tron
- `audi-q2-g1`: 296 hp is the SQ2; ordinary Q2 tops out at 140 kW. Production ended April 2026. Wikipedia: Audi Q2
- `audi-q6-e-tron-g1`: Floor missed the base model (210 kW peak); ceiling was the SQ6. quattro is 285 kW. Wikipedia: Audi Q6 e-tron
- `audi-q7-g2`: Second generation ran May 2015-2026. Wikipedia: Audi Q7
- `audi-rs-2-avant-g1`: Body style in the name gives away the Wagon answer. Naming rule, no article needed
- `audi-rs-3-g3`: Performance Edition is 407 PS and the 2024 refresh US car 401 hp. Wikipedia: Audi A3
- `audi-rs-4-g4`: Article gives an end year of 2025. Wikipedia: Audi RS 4
- `audi-rs-6-g4`: C8 RS 6 ran 2019-2025. Wikipedia: Audi RS 6
- `audi-rs-7-g2`: Second-generation A7 family ended 2025 globally. Wikipedia: Audi A7
- `audi-s6-g5`: S6 C8 ran 2019-2025. Wikipedia: Audi S6, Audi A6
- `audi-s7-g2`: Second-generation A7 family ended 2025 globally. Wikipedia: Audi A7
- `audi-s8-g4`: Production ended 2026. Wikipedia: Audi S8, Audi A8
- `audi-sq8-g1`: SQ8 TDI launched June 2019, deliveries from September 2019. Wikipedia: Audi Q8
- `audi-sq7-g1`: Ended with the second-generation Q7. Wikipedia: Audi Q7

**Corrected in cars already live**

- `audi-a3-g1`: 1.9 TDI diesels missing (90-130 PS); top non-S3 engine is the 1.8T at 180 PS = 178 hp. Wikipedia: Audi A3
- `audi-a4-g1`: 1.9 diesel starts at 75 PS; 2.8 30v V6 makes 193 PS. S4/RS 4 left out. Wikipedia: Audi A4
- `audi-a5-g1`: Only the 3.2 V6 was recorded. Adds 1.8/2.0 TFSI and 2.0 TDI fours, V6 diesels, non-quattro versions; 100 kW (2.0 TDIe) to 200 kW (3.0 TFSI). S5/RS 5 left out. Wikipedia: Audi A5
- `audi-a6-g1`: 1.9 TDI is 66 kW; 2.8 30v V6 is 142 kW. S6 left out. Wikipedia: Audi A6
- `audi-a7-g1`: Only the US 3.0 TFSI was recorded. Adds 2.0 TFSI four, 2.8 FSI, V6 diesels and front-drive; 204 to 340 PS. S7/RS 7 left out. Wikipedia: Audi A7
- `audi-a8-g1`: 6.0 W12 (420 PS) and the V6/V8 TDI diesels (from 150 PS) were missing. S8 left out. Wikipedia: Audi A8
- `audi-q3-g1`: quattro, manual and 2.0 TDI were missing; 120 PS to 220 PS. RS Q3 left out. Wikipedia: Audi Q3
- `audi-q5-g1`: 2.0/3.0 TDI and the 2.0 TFSI hybrid were missing, as was front-drive (non-quattro 2.0 TDI); 143 PS to 272 PS. SQ5 left out. Wikipedia: Audi Q5
- `audi-q7-g1`: Production began November 2005; 6.0 V12 TDI (500 PS, an engine option rather than a separate model) and the manual were missing; floor is 233 PS = 230 hp. Wikipedia: Audi Q7
- `audi-q8-g1`: 45/50 TDI and 55/60 TFSI e were missing; 170 kW to 456 PS, all V6. SQ8/RS Q8 left out. Wikipedia: Audi Q8
- `audi-r8-g1`: 5.2 V10 was missing. 420 PS V8 to 550 PS V10 plus; the limited GT/LMX (560-570 PS) left out, same power bracket. Wikipedia: Audi R8 (Type 42)
- `audi-rs4-avant-g1`: Same name as its later generations; other facts match. Wikipedia: Audi RS 4
- `audi-rs6-avant-g1`: Same name as its later generations; 2004 RS 6 Plus made 353 kW. Wikipedia: Audi RS 6

**Still unsure**

- `audi-e-tron-gt-g1`: The 2024 facelift (S e-tron GT, stronger base car) is not in the Wikipedia article, so the true ceiling of the non-RS car may be above 523 hp.
- `audi-s4-g1`: Numbered g1, but an earlier Audi S4 existed on the 100 C4 (1991-94). Not in the batch or the game.
- `audi-rs-5-g2`: Ends 2025 while a5-g2 and s5-g2 end 2024; not confirmed.
- `audi-80-g3`: Inline-5 kept: the European table lists only four-cylinder 80s; five-cylinder 80s are believed North American only.

### Aston Martin, Lamborghini, Lancia, Lotus, McLaren (2026-12-22): 111 added, 1 without a photo, 2 dropped

**No usable photo, parked**

- `mclaren-625c-g1`: Searched 'McLaren 625C', '"625C" McLaren', 'McLaren 625 C Singapore Hong Kong' and 625 in the 650S category. No 625C category. Only hit was 'SLY 5625', a 650S-shaped car whose match is just its number plate.

**Dropped**

- `lamborghini-sesto-elemento-g1`: Track-only car, not sold for road use (Wikipedia: Lamborghini Sesto Elemento, 20 cars for track use only; two later converted by owners). Same rule as the FXX.
- `mclaren-solus-gt-g1`: Track-only single-seater, never road legal (Wikipedia: McLaren Solus GT).

**Corrected before adding**

- `aston-martin-db-mark-iii-g1`: Grand tourer, so class Coupe under the project's Aston Martin rule. Wikipedia: Aston Martin DB Mark III.
- `aston-martin-db2-4-g1`: Grand tourer, so class Coupe under the project's Aston Martin rule. Wikipedia: Aston Martin DB2/4.
- `aston-martin-db2-g1`: Grand tourer, so class Coupe under the project's Aston Martin rule. Wikipedia: Aston Martin DB2.
- `aston-martin-db4-g1`: Grand tourer, so class Coupe under the project's Aston Martin rule. Wikipedia: Aston Martin DB4.
- `aston-martin-db6-g1`: Grand tourer, so class Coupe under the project's Aston Martin rule. Wikipedia: Aston Martin DB6.
- `aston-martin-db7-g1`: Grand tourer, so class Coupe under the project's Aston Martin rule. Wikipedia: Aston Martin DB7.
- `aston-martin-dbs-g1`: Grand tourer, so class Coupe under the project's Aston Martin rule. Wikipedia: Aston Martin DBS.
- `aston-martin-dbs-g2`: Grand tourer, so class Coupe under the project's Aston Martin rule. Wikipedia: Aston Martin DBS (live DBS g3 is already Coupe).
- `aston-martin-v12-vanquish-g1`: Grand tourer, so class Coupe under the project's Aston Martin rule. Wikipedia: Aston Martin Vanquish. Same nameplate as live vanquish-g2 and batch vanquish-g3; Wikipedia (Aston Martin Vanquish) lists it as first generation, 2001-2007.
- `aston-martin-vanquish-g3`: Grand tourer, so class Coupe under the project's Aston Martin rule. Wikipedia: Aston Martin Vanquish (live g2 is already Coupe).
- `aston-martin-v8-g1`: Grand tourer, so class Coupe under the project's Aston Martin rule. Wikipedia: Aston Martin V8.
- `aston-martin-virage-g1`: Grand tourer, so class Coupe under the project's Aston Martin rule. Wikipedia: Aston Martin Virage. Wikipedia (Aston Martin Virage): Virage Coupe 1989-1996.
- `aston-martin-virage-g2`: Grand tourer, so class Coupe under the project's Aston Martin rule. Wikipedia: Aston Martin Virage.
- `lamborghini-350-gt-g1`: Wikipedia (Lamborghini 350 GT) classes it as a grand tourer; project puts GTs in Coupe, as the live Espada is.
- `lamborghini-400-gt-g1`: Wikipedia (Lamborghini 400 GT) classes it as a grand tourer; project puts GTs in Coupe, as the live Espada is.
- `lamborghini-islero-g1`: Wikipedia (Lamborghini Islero) classes it as a grand tourer; project puts GTs in Coupe, as the live Espada is.
- `lamborghini-jarama-g1`: Wikipedia (Lamborghini Jarama) classes it as a grand tourer; project puts GTs in Coupe, as the live Espada is.
- `aston-martin-2-litre-sports-db1-g1`: Two names in one model field; moved the second to aliases.
- `aston-martin-vantage-v550-v600-g1`: Two names in one model field.
- `mclaren-mp4-12c-12c-g1`: Two names in one model field.
- `lancia-beta-montecarlo-montecarlo-g1`: Two names in one model field. Wikipedia: Lancia Montecarlo.
- `lancia-lambda-g1`: Wikipedia (Lancia Lambda): torpedo (open tourer) for all nine series, closed saloon only on series 8-9. car_class left as Sedan, see unsure.
- `lancia-prisma-g1`: 143 hp is not in Wikipedia's Prisma engine table; strongest is the 115 PS (113 hp) 4WD.
- `lancia-rally-037-g1`: Wikipedia (Lancia Rally 037): the road Stradale made 205 PS (202 hp); no 212 hp version listed.
- `lancia-thesis-g1`: Wikipedia (Lancia Thesis): 6-speed manual or 5-speed automatic.
- `lancia-ypsilon-g3`: Sold as the Chrysler Ypsilon in the UK, Ireland and Japan. Wikipedia: Lancia Ypsilon.
- `lancia-delta-g3`: Sold as the Chrysler Delta in the UK and Ireland. Wikipedia: Lancia Delta.
- `lancia-ypsilon-g4`: 276 hp is the Ypsilon HF, a separate performance version; the normal EV makes 115 kW (154 hp). Wikipedia: Lancia Ypsilon.
- `lotus-3-eleven-g1`: 460 hp and the sequential gearbox belong to the race version; road cars made 410 and 430 hp, 2015-2019. Wikipedia: Lotus 3-Eleven.
- `lotus-evija-g1`: Wikipedia (Lotus Evija): production from July 2023, 1,500 kW (2,012 hp).
- `lotus-esprit-g3`: g1 and g2 are Sports Car and Wikipedia (Lotus Esprit) classes the whole line so; 350 hp is well under the 500 hp Supercar tiebreaker.
- `aston-martin-v8-g2`: Grand tourer, so class Coupe under the project's Aston Martin rule. Wikipedia: Aston Martin Virage, section V8 Coupe. Renamed from V8 Coupe, which gave away the body style; it is the second car named V8.

**Corrected in cars already live**

- `aston-martin-db11-g1`: V8 (503, later 528 hp) sold from 2017 alongside the V12 (600 hp, then 630 hp in the AMR that replaced it). Wikipedia: Aston Martin DB11.
- `aston-martin-db12-g1`: DB12 S (2025) makes 700 PS (690 hp). Wikipedia: Aston Martin DB12.
- `aston-martin-db9-g1`: 456 PS (450 hp) at launch, 517 PS (510 hp) from 2012, 547 PS (540 hp) in the 2015 DB9 GT. Wikipedia: Aston Martin DB9.
- `aston-martin-dbs-g3`: 770 Ultimate makes 770 PS (759 hp), same 100 hp band. Wikipedia: Aston Martin DBS Superleggera.
- `aston-martin-dbx-g1`: China-only 435 PS (429 hp) straight-six added. DBX707 and DBX S (697-717 hp) left out as a separate performance version. Wikipedia: Aston Martin DBX.
- `aston-martin-vanquish-g2`: Vanquish S makes 603 PS (595 hp), same band. Wikipedia: Aston Martin Vanquish.
- `aston-martin-vantage-g1`: V8 Vantage went from 380 to 420 hp in 2008, 430 hp in the S. V12 Vantage (510-565 hp) left out as a different machine. Wikipedia: Aston Martin Vantage (2005).
- `aston-martin-vantage-g2`: Wikipedia (Aston Martin Vantage (2018)) has one generation, 2018-present: the 2024 facelift makes 665 PS (656 hp) and the Vantage S 680 PS (671 hp). A 7-speed manual was offered. V12 Vantage left out.
- `lamborghini-aventador-g1`: Aventador S 740 PS (730 hp), SV, SVJ and Ultimae up to 780 PS (769 hp), all in the band the S already reaches. Wikipedia: Lamborghini Aventador.
- `lamborghini-countach-g1`: 1974-1978 is only the LP400; the later LP400 S, LP500 S, 5000 QV and 25th Anniversary have no record. Built to 1990; 350 PS (345 hp) LP400 S to 335 kW (449 hp) QV. Wikipedia: Lamborghini Countach.
- `lamborghini-gallardo-g1`: 500 PS (493 hp) at launch, 560 PS (552 hp) LP 560-4, 570 PS (562 hp) LP 570-4; LP 550-2 was rear-wheel drive. Wikipedia: Lamborghini Gallardo.
- `lamborghini-huracan-g1`: 580 PS (572 hp) rear-drive LP 580-2 up to 640 PS (631 hp) Evo. The 602 hp main car was recorded as 610, its PS figure. Wikipedia: Lamborghini Huracán.
- `lamborghini-miura-g1`: 1966-1969 is only the P400; the S and SV have no record. Built to 1973; SV makes 385 PS (380 hp). Wikipedia: Lamborghini Miura.
- `lamborghini-revuelto-g1`: Sold only as a plug-in hybrid. Wikipedia: Lamborghini Revuelto.
- `lamborghini-temerario-g1`: Sold only as a plug-in hybrid. Wikipedia: Lamborghini Temerario.
- `lamborghini-urus-g1`: Urus S/Performante 657 hp; the 2024 Urus SE is a plug-in hybrid with 603 kW (809 hp). Wikipedia: Lamborghini Urus.
- `lancia-delta-hf-integrale-g1`: 1991-1992 covers only the Evoluzione. The integrale began in September 1987 (8v 185 PS, catalyst 8v 177 PS / 175 hp) and ended with the 215 PS (212 hp) Evoluzione II. Wikipedia: Lancia Delta.
- `mclaren-artura-g1`: Sold only as a plug-in hybrid. Wikipedia: McLaren Artura.
- `mclaren-f1-g1`: 627 is the PS figure; 461 kW is 618 hp. Wikipedia: McLaren F1.

**Still unsure**

- `aston-martin-v8-vantage-g1`: Name holds an engine. The 2005 car is live as 'Vantage' g1 and was also sold as V8 Vantage, so a player typing V8 Vantage gets only this 1977 car. Joining them needs the Vantage generations and ids renumbered.
- `aston-martin-vantage-v550-v600-g1`: Belongs to the Vantage nameplate; same renumbering problem as aston-martin-v8-vantage-g1.
- `mclaren-w1-g1`: Fuel is Hybrid; Wikipedia mentions a charging port and 80% charge in 22 minutes, so it may be Plug-in Hybrid. Not stated outright.
- `lancia-lambda-g1`: No car_class fits an open 1920s tourer; Sedan kept.
- `lotus-eleven-g1`: 141 hp maximum looks like a race engine; Wikipedia gives no outputs. Mostly a racing car, though road-trim cars were sold.
- `lotus-2-eleven-g1`: Wikipedia gives only 252 hp; 266 hp maximum unconfirmed.

### Acura, Infiniti, Datsun, Scion, Genesis (2026-12-22): 107 added, 1 without a photo, 6 dropped

**No usable photo, parked**

- `datsun-810-g1`: Tried cat:Datsun 810 (first generation), Datsun 810 (second generation), Datsun Bluebird (810), Datsun 160B/180B/200B (810) and searches for a sedan. The only real six-cylinder 810 is "1977 Datsun 810 Wagon.jpg" (record is a Sedan); the sedans are four-cylinder 180B/200B Bluebirds with a shorter nose and different front.

**Dropped**

- `acura-integra-g1`: Same car, same model name as live honda-integra-g1 (brands already include Acura)
- `acura-integra-g2`: Same car, same model name as live honda-integra-g2 (brands already include Acura)
- `acura-integra-g3`: Same car, same model name as live honda-integra-g3 (brands already include Acura)
- `acura-legend-g1`: Same car, same model name as live honda-legend-g1 (brands already include Acura)
- `acura-legend-g2`: Same car, same model name as live honda-legend-g2 (brands already include Acura)
- `acura-nsx-g2`: Same car, same model name as live honda-nsx-g2 (brands already include Acura)

**Corrected before adding**

- `acura-cl-g1`: Record used model years; production years are 1996-1999 (Wikipedia: Acura CL).
- `acura-cl-g2`: Record used model years; production years are 2000-2003 (Wikipedia: Acura CL).
- `acura-csx-g1`: Record used model years; production years are 2005-2011 (Wikipedia: Acura CSX).
- `acura-ilx-g1`: Record used model years; production years are 2012-2022 (Wikipedia: Acura ILX).
- `acura-integra-g5`: Record used model years; production years are 2022-now (Wikipedia: Honda Integra).
- `acura-integra-type-r-g1`: Record used model years; production years are 1995-2001 (Wikipedia: Honda Integra; the Type R was released in Japan in 1995 and in North America in 1997).
- `acura-mdx-g1`: Record used model years; production years are 2000-2006 (Wikipedia: Acura MDX).
- `acura-mdx-g2`: Record used model years; production years are 2006-2013 (Wikipedia: Acura MDX).
- `acura-mdx-g3`: Record used model years; production years are 2013-2020 (Wikipedia: Acura MDX).
- `acura-mdx-g4`: Record used model years; production years are 2021-now (Wikipedia: Acura MDX).
- `acura-rdx-g1`: Record used model years; production years are 2006-2012 (Wikipedia: Acura RDX).
- `acura-rdx-g2`: Record used model years; production years are 2012-2018 (Wikipedia: Acura RDX). China-only 3.0 V6 makes 263 hp (Wikipedia: Acura RDX).
- `acura-rdx-g3`: Record used model years; production years are 2018-2026 (Wikipedia: Acura RDX; production ended May 2026).
- `acura-rl-g2`: Record used model years; production years are 2004-2012 (Wikipedia: Acura RL).
- `acura-rlx-g1`: Record used model years; production years are 2012-2020 (Wikipedia: Acura RLX; production from December 2012).
- `acura-rsx-g1`: Record used model years; production years are 2001-2006 (Wikipedia: Acura RSX).
- `acura-slx-g1`: Record used model years; production years are 1995-1999 (Wikipedia: Isuzu Trooper, section Acura SLX).
- `acura-tl-g2`: Record used model years; production years are 1998-2003 (Wikipedia: Acura TL).
- `acura-tl-g3`: Record used model years; production years are 2003-2008 (Wikipedia: Acura TL).
- `acura-tl-g4`: Record used model years; production years are 2008-2014 (Wikipedia: Acura TL).
- `acura-tlx-g1`: Record used model years; production years are 2014-2020 (Wikipedia: Acura TLX).
- `acura-tlx-g2`: Record used model years; production years are 2020-2025 (Wikipedia: Acura TLX).
- `acura-tsx-g1`: Record used model years; production years are 2003-2008 (Wikipedia: Acura TSX).
- `acura-tsx-g2`: Record used model years; production years are 2008-2014 (Wikipedia: Acura TSX).
- `acura-vigor-g1`: Record used model years; production years are 1991-1994 (Wikipedia: Honda Vigor).
- `acura-zdx-g1`: Record used model years; production years are 2009-2013 (Wikipedia: Acura ZDX).
- `acura-zdx-g2`: Weakest version (A-Spec RWD) is 358 hp, not 340 (Wikipedia: Acura ZDX).
- `datsun-200sx-g1`: Record used model years; production years are 1976-1979 (Wikipedia: Nissan Silvia; exported as the 200SX from 1976).
- `datsun-260z-g1`: Record used model years; production years are 1974-1978 (Wikipedia: Nissan Fairlady Z (S30); US sales were 1974 only but global production ran to 1978).
- `datsun-320-pickup-g1`: Body style removed from the name. The 320 only had the 1.2 E-1 engine (60 hp, 55 PS in Japan); 48 belongs to the earlier 220 series (Wikipedia: Datsun truck).
- `datsun-510-g1`: Japanese 1.3 made 72 PS (Wikipedia: Datsun 510).
- `datsun-520-pickup-g1`: Body style removed from the name. The record mixed 520 and 521: the 77 hp J15 was only in the 521, the facelift built to 1972, which also got the 95 PS L16. Now covers both, as the Wikipedia article (Datsun truck) does.
- `datsun-620-pickup-g1`: Body style removed from the name. J15 (77 hp) and SD22 diesel (66 hp) were missing (Wikipedia: Datsun truck).
- `datsun-720-pickup-g1`: Body style removed from the name. Production began 1979 in Japan (Wikipedia: Datsun truck).
- `datsun-810-g1`: 1981-84 is the next generation, already live as nissan-maxima-g1 (Wikipedia: Datsun 810, Nissan Maxima).
- `datsun-fairlady-sports-15002000-g1`: Engine sizes removed from the name. First S211 made 37 PS; the 2000 made 135 hp, or 150 hp with the factory Solex package (Wikipedia: Datsun Sports).
- `datsun-go-go-plus-g1`: One name per car. Power is 50-57 kW and a CVT was offered 2018-20 (Wikipedia: Datsun Go).
- `datsun-sunny-g1`: B10 production ceased December 1969 (Wikipedia: Nissan Sunny).
- `genesis-electrified-g80-g1`: Record used model years; production years are 2021-now (Wikipedia: Genesis G80).
- `genesis-g70-g1`: Record used model years; production years are 2017-now (Wikipedia: Genesis G70). 2.2 diesel and 197 PS 2.0T were missing (Wikipedia: Genesis G70).
- `genesis-g80-g1`: Record used model years; production years are 2016-2020 (Wikipedia: Genesis G80). 2.0T four (245 PS) and 2.2 diesel (203 PS) were missing (Wikipedia: Genesis G80).
- `genesis-g80-g2`: Record used model years; production years are 2020-now (Wikipedia: Genesis G80). 2.2 diesel (210 PS) was missing (Wikipedia: Genesis G80).
- `genesis-g90-g1`: Record used model years; production years are 2015-2021 (Wikipedia: Genesis G90). Sold as the EQ900 in Korea before the facelift.
- `genesis-g90-g2`: Record used model years; production years are 2021-now (Wikipedia: Genesis G90). Article lists rear- and all-wheel drive (Wikipedia: Genesis G90).
- `genesis-gv60-g1`: Record used model years; production years are 2021-now (Wikipedia: Genesis GV60).
- `genesis-gv70-g1`: Record used model years; production years are 2020-now (Wikipedia: Genesis GV70). Weakest engine is the 210 PS (207 hp) diesel; 199 put it in the wrong 100 hp bucket (Wikipedia: Genesis GV70).
- `genesis-gv80-g1`: Record used model years; production years are 2020-now (Wikipedia: Genesis GV80). Diesel is 273-278 PS, i.e. 269 hp at the low end (Wikipedia: Genesis GV80).
- `genesis-gv80-coupe-g1`: Record used model years; production years are 2023-now (Wikipedia: Genesis GV80; on sale in Korea October 2023).
- `infiniti-ex35-qx50-g1`: One name across generations: renamed QX50 in 2013, and g2 is already "QX50" (Wikipedia: Infiniti QX50). Record used model years; production years are 2007-2017 (Wikipedia: Infiniti QX50). EX25 made 218 hp.
- `infiniti-qx50-g2`: Record used model years; production years are 2017-2025 (Wikipedia: Infiniti QX50).
- `infiniti-qx55-g1`: Record used model years; production years are 2021-2025 (Wikipedia: Infiniti QX50).
- `infiniti-fx35-fx45-g1`: One name across generations (Wikipedia: Infiniti QX70). Record used model years; production years are 2002-2008 (Wikipedia: Infiniti QX70).
- `infiniti-fx-qx70-g2`: One name across generations (Wikipedia: Infiniti QX70). Record used model years; production years are 2008-2019 (Wikipedia: Infiniti QX70; 2017 was the last US model year).
- `infiniti-g20-g1`: Record used model years; production years are 1990-1996 (Wikipedia: Infiniti G Line).
- `infiniti-g20-g2`: Record used model years; production years are 1998-2002 (Wikipedia: Infiniti G Line). 1998-99 cars made 140 hp.
- `infiniti-g35-g37-g1`: One name; the V35 was only sold as G35. 306 hp is the next generation; this one tops out at 222 kW = 298 hp (Wikipedia: Infiniti G Line). Record used model years; production years are 2002-2007 (Wikipedia: Infiniti G Line).
- `infiniti-g35-g37-g2`: One name across generations. G25 (218 hp) was missing (Wikipedia: Infiniti G Line). Record used model years; production years are 2006-2013 (Wikipedia: Infiniti G Line).
- `infiniti-i30-i35-g1`: One name; this generation was only sold as I30 (Wikipedia: Nissan Cefiro). Record used model years; production years are 1995-1999 (Wikipedia: Nissan Cefiro).
- `infiniti-i30-i35-g2`: One name across generations (Wikipedia: Nissan Cefiro).
- `infiniti-j30-g1`: Record used model years; production years are 1992-1997 (Wikipedia: Infiniti J30).
- `infiniti-m30-g1`: Record used model years; production years are 1989-1992 (Wikipedia: Infiniti M).
- `infiniti-jx35-qx60-g1`: One name across generations (Wikipedia: Infiniti QX60). Record used model years; production years are 2012-2020 (Wikipedia: Infiniti QX60).
- `infiniti-qx60-g2`: Record used model years; production years are 2021-now (Wikipedia: Infiniti QX60).
- `infiniti-m35-m45-g1`: One name across the three M generations (Wikipedia: Infiniti M). Record used model years; production years are 2002-2004 (Wikipedia: Infiniti M).
- `infiniti-m35-m45-g2`: One name across the three M generations (Wikipedia: Infiniti M). Record used model years; production years are 2005-2010 (Wikipedia: Infiniti M).
- `infiniti-m37-m56-g3`: One name across the three M generations; M25 (218 hp) was missing (Wikipedia: Infiniti M). Record used model years; production years are 2010-2013 (Wikipedia: Infiniti M).
- `infiniti-q30-qx30-g1`: One name. 1.5 diesel (109 PS) and 6-speed manual were missing (Wikipedia: Infiniti Q30). Record used model years; production years are 2015-2019 (Wikipedia: Infiniti Q30).
- `infiniti-q45-g1`: Record used model years; production years are 1989-1996 (Wikipedia: Infiniti Q45).
- `infiniti-q45-g2`: Record used model years; production years are 1996-2000 (Wikipedia: Infiniti Q45).
- `infiniti-q45-g3`: Record used model years; production years are 2001-2006 (Wikipedia: Infiniti Q45).
- `infiniti-q50-g1`: Record used model years; production years are 2013-2024 (Wikipedia: Infiniti Q50). The 2.2 diesel was offered with a 6-speed manual (Wikipedia: Infiniti Q50).
- `infiniti-q60-g1`: Record used model years; production years are 2013-2015 (Wikipedia: Infiniti Q60).
- `infiniti-q70-g1`: Record used model years; production years are 2013-2019 (Wikipedia: Infiniti Q70). 2.0t and 170 PS 2.2d fours were missing (Wikipedia: Infiniti Q70).
- `infiniti-qx4-g1`: Record used model years; production years are 1996-2002 (Wikipedia: Nissan Pathfinder, section Infiniti QX4).
- `infiniti-qx56-g1`: One name across generations: the QX56 was renamed QX80 in 2013 (Wikipedia: Infiniti QX80).
- `infiniti-qx56-qx80-g2`: One name across generations: the QX56 was renamed QX80 in 2013 (Wikipedia: Infiniti QX80). Record used model years; production years are 2010-2024 (Wikipedia: Infiniti QX80).
- `infiniti-qx80-g3`: Record used model years; production years are 2024-now (Wikipedia: Infiniti QX80).
- `scion-fr-s-g1`: Record used model years; production years are 2012-2016 (Wikipedia: Toyota 86).
- `scion-ia-g1`: Record used model years; production years are 2015-2016 (Wikipedia: Mazda2).
- `scion-im-g1`: Record used model years; production years are 2015-2016 (Wikipedia: Toyota Auris).
- `scion-tc-g1`: Record used model years; production years are 2004-2010 (Wikipedia: Scion tC). 200 hp needed the TRD supercharger accessory; the factory engine made 160-161 (Wikipedia: Scion tC).
- `scion-tc-g2`: Record used model years; production years are 2010-2016 (Wikipedia: Scion tC).
- `scion-xa-g1`: Record used model years; production years are 2003-2006 (Wikipedia: Scion xA).
- `scion-xb-g1`: Record used model years; production years are 2003-2006 (Wikipedia: Scion xB).
- `scion-xb-g2`: Record used model years; production years are 2007-2015 (Wikipedia: Scion xB).
- `scion-xd-g1`: Record used model years; production years are 2007-2014 (Wikipedia: Scion xD).

**Still unsure**

- `acura-integra-type-s-g1`: Production start 2024 is the model year; sales probably began in 2023 but the article did not state it.
- `infiniti-i30-i35-g2`: Start 2000 is the model year; the A33 platform launched December 1998 and the I30 version probably in 1999. Exact date not found.
- `datsun-cherry-g1`: Wikipedia infobox says 1970-1977 while the successor starts in 1974; end year 1974 left alone.
- `scion-iq-g1`: Same car as the Toyota iQ (2008-2015, 1.0/1.3/1.4 diesel). The record covers only the North American Scion version; there is no Toyota iQ record, live or staged.
- `genesis-g80-g2`: The infobox also lists a 352 PS hybrid and 415 PS engine, but the powertrain table does not; not added.
- `infiniti-q60-g1`: Photo is the right car (2014 Q60 coupe) but dark and nearly head-on; no better Q60-badged coupe exists on Commons.
- `datsun-f10-g1`: Photo is the UK-market F-II coupe (R-plate, 1976-77), the same car as the US F10 with a different grille and bumpers.

**`acura-nsx-g1` removed** as a second copy of `honda-nsx-g1`, which took its photo
(the old one showed an NSX-R). **Search now finds a car under its other badge**, so
"Acura Integra" reaches the Honda Integra. **`nameplate`** is a new optional field
joining generations whose badge changed: Integra g5, and AMG GT g1.

### Mercury, Plymouth, GMC, Daewoo (2026-12-22): 118 added, 0 without a photo, 2 dropped

**Dropped**

- `plymouth-neon-g1`: Same car, same name as the live dodge-neon-g1 (1994-1999) and dodge-neon-g2 (2000-2005, already lists Plymouth). See live note for dodge-neon-g1.
- `plymouth-prowler-g1`: Same car, same name as the live chrysler-prowler-g1 (already lists Plymouth in brands). See live note: the live record should take over this record's earlier years.

**Corrected before adding**

- `daewoo-arcadia-g1`: Said 200 hp; the Arcadia used the 220 hp 3.2 V6 (Wikipedia: Honda Legend)
- `daewoo-lacetti-g1`: Korean production ran to 2009 (Wikipedia: Daewoo Lacetti)
- `daewoo-lemans-racer-g1`: Two names in one; built July 1986 to February 1997 (Wikipedia: Daewoo LeMans)
- `daewoo-matiz-g2`: Second Matiz built in Korea 2005-2009 (Wikipedia: Chevrolet Spark)
- `daewoo-nexia-cielo-g1`: Two names for one car (Wikipedia: Daewoo LeMans)
- `daewoo-tacuma-rezzo-g1`: Two names for one car (Wikipedia: Daewoo Tacuma)
- `daewoo-magnus-g1`: Sold as Evanda in Europe; search alias added (Wikipedia: Daewoo Magnus)
- `daewoo-nubira-g3`: Third Nubira is the Lacetti sold in Europe 2002-2005 (Wikipedia: Daewoo Lacetti)
- `daewoo-korando-g1`: Badged Daewoo 1999-2001 (Wikipedia: SsangYong Korando)
- `daewoo-musso-g1`: Badged Daewoo from 1999, ended in 2002 (Wikipedia: SsangYong Musso)
- `daewoo-royale-g1`: Missed the 44 kW (59 hp) Royale XQ and the Royale Diesel (Wikipedia: Daewoo Royale)
- `daewoo-prince-g1`: Missed the 136 PS 2.0 DOHC; 95 PS is 94 hp (Wikipedia: Daewoo Prince)
- `gmc-s-15-jimmy-jimmy-g1`: Two names in one; the first generation ran model years 1983-1994 (Wikipedia: Chevrolet S-10 Blazer)
- `gmc-jimmy-g2`: Second generation began 1995; 160 hp belonged to the first (Wikipedia: Chevrolet S-10 Blazer)
- `mercury-cougar-g1`: Missed the 390 hp 427 in the 1968 GT-E (Wikipedia: Mercury Cougar)
- `mercury-cougar-g5`: 2.3 four missing (Wikipedia: Mercury Cougar)
- `mercury-cyclone-g1`: 200 hp base V8 and 375 hp 429 Super Cobra Jet were outside the range (Wikipedia: Mercury Cyclone)
- `mercury-montclair-g1`: Returned for 1964-1968; the 1955 base V8 made 195 hp and the 1964 427 V8 up to 425 hp (Wikipedia: Mercury Montclair)
- `mercury-monterey-g1`: Missed the 223 six (Monterey 6, 1962) and the 425 hp 427 (Wikipedia: Mercury Monterey)
- `mercury-marquis-g1`: 200 cu in six missing (1983) (Wikipedia: Mercury Marquis)
- `mercury-sable-g1`: Missed the 90 hp 2.5 four of 1986 (Wikipedia: Mercury Sable)
- `mercury-tracer-g1`: First model year was 1987 (Wikipedia: Mercury Tracer)
- `plymouth-fury-g1`: Missed the 390 hp 440 six-barrel of 1970 (Wikipedia: Plymouth Fury)
- `plymouth-road-runner-g1`: Slant Six was standard by 1979; 145 hp 318 in 1975 (Wikipedia: Plymouth Road Runner)
- `plymouth-tc3-turismo-g1`: Two names for one car (Wikipedia: Dodge Omni 024)
- `mercury-monterey-g2`: Renamed from Monterey (minivan), which gave away the body style; it is the second car of that name.

**Corrected in cars already live**

- `plymouth-barracuda-g3`: 1972 225 six was 110 hp net (Wikipedia: Plymouth Barracuda)
- `chrysler-prowler-g1`: Built 1997-2002, first with a 214 hp 3.5 V6, as a Plymouth before it was a Chrysler (Wikipedia: Plymouth Prowler)
- `dodge-neon-g1`: Same car sold as Plymouth Neon, and as Chrysler Neon outside the US (Wikipedia: Chrysler Neon)
- `chevrolet-express-g1`: CLAUDE.md names the Express as a Van, like its twin the Savana.
- `dodge-super-bee-g1`: dodge-coronet-super-bee-g1 was the same car and is removed.

**Still unsure**

- `daewoo-damas-g1`: production_end is null; Korean production is believed to have ended about 2021, not confirmed on Wikipedia.
- `daewoo-lemans-racer-g1`: 150 hp maximum looks too high; no source found either way.
- `daewoo-tosca-g1`: Wikipedia lists a 110 kW diesel four and manual gearboxes, but does not say which were sold in Korea. Not added.
- `daewoo-winstorm-g1`: 227 hp V6 is a Captiva engine; not confirmed for the Korean Winstorm. Captiva 2.4 four is 138 hp, below the record's 148 minimum.
- `daewoo-nexia-cielo-g1`: The Nexia continues the LeMans; its end year 2016 is Uzbek production.
- `gmc-hummer-ev-pickup-g1`: Name contains the body style, but both Hummer EVs are g1 so both cannot be 'Hummer EV'. 570 hp minimum vs Wikipedia's 625.
- `gmc-hummer-ev-suv-g1`: Name contains the body style, see the pickup. 570 hp minimum not confirmed.
- `mercury-comet-g1`: A few 1966-67 Comets had a 427 of 410/425 hp; left out as very limited.
- `plymouth-plaza-g1`: 230 hp maximum not confirmed.
- `plymouth-voyager-g3`: No AWD listed, though its live twin dodge-caravan-g3 has it. Not confirmed for the Voyager.

**`dodge-coronet-super-bee-g1` removed** as a second copy of `dodge-super-bee-g1`.

## Live Honda and Nissan check (2026-12-23)

All 235 live Honda and Nissan records were compared with Wikipedia; 136 were corrected
(63 Honda, 72 Nissan, and the Infiniti Q60). Most were US model years standing in for
the global launch, or Japanese and European engines, AWD and diesels left out. Power
belonging to a performance version (Integra and Accord Type R, Ariya and Patrol Nismo,
Micra Super Turbo) came out of the ordinary car. "Pulsar NX / NX" had merged two cars
and is now the Pulsar NX only. New photos: Integra g3 and g4 (were Type Rs), Maxima g1
(was a wagon).

Open: `nissan-stanza-g1` covers three generations; `nissan-patrol-g1` shows the 1958
Patrol before it; Patrol generation numbers are one or more too low, because the
first and Y60 generations are missing.

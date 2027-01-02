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
- [x] **D2 · Strip `engine_position` and `powertrains` → YES. REVERSED
      2027-01-01:** the source-link rule was dropped and the data brought in.
      Original decision: Imported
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
- `chrysler-town-and-country-wagon-1951-g3`: 1980s front-drive four-cylinder added,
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
- `audi-s4-b5-g2`: Numbered g1, but an earlier Audi S4 existed on the 100 C4 (1991-94). Not in the batch or the game.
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
- `aston-martin-vantage-2005-g2`: V8 Vantage went from 380 to 420 hp in 2008, 430 hp in the S. V12 Vantage (510-565 hp) left out as a different machine. Wikipedia: Aston Martin Vantage (2005).
- `aston-martin-vantage-2018-g3`: Wikipedia (Aston Martin Vantage (2018)) has one generation, 2018-present: the 2024 facelift makes 665 PS (656 hp) and the Vantage S 680 PS (671 hp). A 7-speed manual was offered. V12 Vantage left out.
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
- `acura-vigor-1991-g3`: Record used model years; production years are 1991-1994 (Wikipedia: Honda Vigor).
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
- `plymouth-voyager-1996-g4`: No AWD listed, though its live twin dodge-caravan-g3 has it. Not confirmed for the Voyager.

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

### Nissan extras: 5 added, 0 without a photo, 0 dropped

**Corrected in cars already live**

- `nissan-stanza-g1`: Limited to the T11 (introduced 1981, ended 1986), FWD only. 73 PS turbodiesel (Belgium); 94 hp US fuel-injected 2.0, same engine as the next car. Sold as sedan and hatchback; Hatchback matches the live photo, a 5-door 1.8 SGL. Nissan Violet

**Still unsure**

- `nissan-stanza-g2`: Japan had a turbo "Stanza Supremo", but no power figure is given for it, so the 94 hp maximum excludes it
- `nissan-patrol-g4`: A turbocharged 4.2 diesel is listed without a power figure; infobox also lists RWD without saying which version. Neither recorded
- `nissan-patrol-g1`: Photo is the file live on nissan-patrol-g1 now; swap that one first (live-photos.json)

### BMW: 100 added, 0 without a photo, 0 dropped

**Corrected before adding**

- `bmw-1-series-coupe-convertible-g1`: Two body styles in one name; named like the live-style "1 Series M Coupé". Not folded into "1 Series" because that name already has a generation 1 from the same years (Wikipedia: BMW 1 Series (E87))
- `bmw-1-series-g3`: 116i makes 80 kW (107 hp) (Wikipedia: BMW 1 Series (F40))
- `bmw-1-series-g4`: 116 makes 91 kW (122 hp) (Wikipedia: BMW 1 Series (F70))
- `bmw-2-series-active-tourer-g1`: 214d makes 70 kW (94 hp) (Wikipedia: BMW 2 Series Active Tourer)
- `bmw-2-series-active-tourer-g2`: 216i makes 90 kW (121 hp) (Wikipedia: BMW 2 Series Active Tourer)
- `bmw-2-series-coupe-convertible-g1`: Body styles in the name, and a different name from the next generation; 218i used the B38 three-cylinder until it changed to the B48 (Wikipedia: BMW 2 Series (F22))
- `bmw-2-series-coupe-g2`: Same car line as F22, so same name; 218i makes 115 kW (154 hp) (Wikipedia: BMW 2 Series (G42))
- `bmw-2-series-gran-coupe-g1`: Production and worldwide launch March 2020 (only revealed Oct 2019); 216i makes 109 hp (Wikipedia: BMW 2 Series Gran Coupé)
- `bmw-2002-g1`: Record spans the whole 02 Series (1966-1977, 74/84-168 hp), so the sister names are aliases (Wikipedia: BMW 02 Series)
- `bmw-3-0-cs-csl-g1`: Two versions in one name; Wikipedia classes the E9 as a grand tourer, which the class rules put under Coupe (Wikipedia: BMW E9)
- `bmw-3-series-g7`: Built October 2018 - 2026; 316d makes 90 kW (121 hp) (Wikipedia: BMW 3 Series (G20))
- `bmw-4-series-g1`: 418i (2016-2019) used the B38 three-cylinder (Wikipedia: BMW 4 Series (F32))
- `bmw-5-series-g4`: 520d used the four-cylinder M47; 525td makes 85 kW (114 hp) (Wikipedia: BMW 5 Series (E39))
- `bmw-7-series-g1`: 725i makes 150 PS (148 hp) (Wikipedia: BMW 7 Series (E23))
- `bmw-7-series-g6`: 730i, 740e and 725d are four-cylinder; 725d makes 170 kW (228 hp) (Wikipedia: BMW 7 Series (G11))
- `bmw-7-series-g7`: 760i xDrive uses the S68 V8 (400 kW) (Wikipedia: BMW 7 Series (G70))
- `bmw-8-series-g1`: Production February 1990 - May 1999, so not a 1980s car; Wikipedia calls it a grand tourer, which the class rules put under Coupe (Wikipedia: BMW 8 Series (E31))
- `bmw-8-series-g2`: Built 2018-2026; grand tourer, so Coupe like the first generation (Wikipedia: BMW 8 Series (G15))
- `bmw-ix3-g2`: iX3 40 and iX3 30L are rear-drive; 30L makes 195 kW (261 hp) (Wikipedia: BMW iX3)
- `bmw-m-roadster-m-coupe-g1`: Two body styles in one name, record body is Convertible; M versions introduced 1997 (Wikipedia: BMW Z3)
- `bmw-m5-g6`: Every F90 is all-wheel drive (rear-drive is only a selectable mode) (Wikipedia: BMW M5)
- `bmw-m8-g1`: Production July 2019 - October 2025 (Wikipedia: BMW M8)
- `bmw-new-class-15002000-g1`: Engine sizes in the name moved to aliases (Wikipedia: BMW New Class)
- `bmw-x1-g3`: sDrive16i makes 91 kW (122 hp), xDrive30e 240 kW (322 hp) (Wikipedia: BMW X1 (U11))
- `bmw-x4-g2`: Production March 2018 - November 2025 (Wikipedia: BMW X4)
- `bmw-x4-m-g1`: Ended with the X4, November 2025 (Wikipedia: BMW X4)
- `bmw-x5-g4`: xDrive25d and xDrive30Li are four-cylinder, 25d makes 170 kW (228 hp); rear-drive sDrive40i sold in the US (Wikipedia: BMW X5 (G05))
- `bmw-xm-g1`: XM 50e uses the six-cylinder B58, 350 kW (469 hp) combined (Wikipedia: BMW XM)

**Corrected in cars already live**

- `bmw-i3-g1`: i3s makes 181 hp (Wikipedia: BMW i3 (hatchback))
- `bmw-i8-g1`: 374 PS (369 hp) from 2018 (Wikipedia: BMW i8)
- `bmw-m2-g1`: M2 Competition makes 302 kW (405 hp); built to 2021. The 444 hp M2 CS is its own record. Wikipedia: BMW M2
- `bmw-m4-g1`: M4 GTS makes 368 kW (493 hp) (Wikipedia: BMW M4)
- `bmw-m5-g1`: All sedans are Sedan regardless of sport intent, and all other M5s are; 210 kW is 282 hp, 286 was the metric figure (Wikipedia: BMW M5)
- `bmw-m6-g1`: 210 kW is 282 hp, 286 was the metric figure (Wikipedia: BMW M6)
- `bmw-x1-g1`: sDrive16d makes 85 kW (114 hp); article lists the xDrive35i up to 302 hp (Wikipedia: BMW X1 (E84))
- `bmw-x2-g1`: Only the 28i was recorded: 16d and 18i are three-cylinder, M35i makes 225 kW, xDrive25e is a plug-in hybrid (Wikipedia: BMW X2)
- `bmw-x3-g1`: Production August 2003; 2.0i/2.0d four-cylinders 110 kW, 3.0sd 210 kW (Wikipedia: BMW X3)
- `bmw-x4-g1`: xDrive20i 181 hp to M40i 265 kW; diesels and a manual were offered (Wikipedia: BMW X4)
- `bmw-x5-g1`: Only the 4.4i was recorded; production September 1999, 3.0d 181 hp to 4.8is 355 hp (Wikipedia: BMW X5 (E53))
- `bmw-x6-g1`: xDrive30d 173 kW to ActiveHybrid X6 357 kW; X6 M is its own record (Wikipedia: BMW X6)
- `bmw-x7-g1`: xDrive30d 195 kW to M50i/M60i 390 kW (Wikipedia: BMW X7)
- `bmw-z3-g1`: Production September 1995; 1.8 at 85 kW to six-cylinder 3.0i at 170 kW; M Roadster is its own record (Wikipedia: BMW Z3)
- `bmw-z4-g1`: Production July 2002; 2.0i four-cylinder 110 kW to 3.0si 195 kW; Z4 M is its own record (Wikipedia: BMW Z4 (E85))

**Still unsure**

- `bmw-isetta-g1`: "Single-cylinder" would be a new engine_layouts value, and cylinderValues() cannot read a count from it, so the car would never answer a cylinder square unless a powertrain with cylinders: 1 is added
- `bmw-m2-g2`: Infobox lists all-wheel drive (M xDrive) from 2026, but the article text never describes it, so drivetrain stays RWD
- `bmw-ix3-g2`: Infobox gives up to 603 hp and names an M60; the article has no details, so the maximum stays 463
- `bmw-z8-g1`: Wikipedia gives 1999-2003 in the infobox and 1998-2003 in the text; the record says 2000. Left alone: changing it would add the 1990s
- `bmw-x6-g3`: Infobox lists four-cylinder engines (B48, B47) but no such version is in the tables
- `bmw-x2-g2`: Minimum of 134 hp has no matching version in the article (lowest listed is 148); same 100 hp band either way

### Hyundai, Mosler, Ultima: 94 added, 2 without a photo, 2 dropped

**No usable photo, parked**

- `mosler-intruder-g1`: No Commons category; two searches ("Mosler Intruder") returned only Consulier GTP, US Electricar and Raptor photos. Wikipedia: only four built, one sold.
- `ultima-mk1mk3-g1`: Only early-Ultima photo on Commons is "Gullwing (8716598955).jpg", which is the one-off Mk1 prototype that was never sold; nothing of the Mk2 or Mk3 that customers could buy.

**Dropped**

- `mosler-mt900-g1`: Same car as mosler-mt900s-g1. Wikipedia (Mosler MT900): only one prototype of the original MT900 was made; the road cars sold were the MT900S. Kept under mosler-mt900s-g1 with alias "MT900".
- `mosler-raptor-g1`: Only two existed, both rebuilt Intruders, and no sale to the public is confirmed.

**Corrected before adding**

- `hyundai-accent-g4`: Korean production ran 2010-2019; the 1.4 Kappa made 100 PS (99 hp). Wikipedia: Hyundai Accent
- `hyundai-accent-g5`: Launched in China 2016; India had 1.4/1.6 diesels (90/128 PS) and a 1.0 three-cylinder turbo; US cars had a 6-speed automatic. Wikipedia: Hyundai Accent
- `hyundai-bayon-g1`: The 1.0 turbo also came with 120 PS (118 hp). Wikipedia: Hyundai Bayon
- `hyundai-creta-g1`: Built in China as the ix25 from 2014; 2.0 made up to 166 PS; AWD offered in Russia. Wikipedia: Hyundai Creta
- `hyundai-creta-g2`: Built in China from 2019; Brazil has a 1.0 three-cylinder and a 196 PS 1.6 turbo; AWD in Russia; Creta Electric. Wikipedia: Hyundai Creta
- `hyundai-dynasty-g1`: 225 is PS, i.e. 222 hp. Wikipedia: Hyundai Dynasty
- `hyundai-elantra-g2`: European 1.9 diesel with 68 PS (67 hp). Wikipedia: Hyundai Elantra
- `hyundai-elantra-g4`: Avante LPi Hybrid with CVT was sold in this generation. Wikipedia: Hyundai Elantra
- `hyundai-elantra-g5`: 1.6 CRDi diesel was offered. Wikipedia: Hyundai Elantra
- `hyundai-elantra-g6`: 120 PS LPG 1.6; diesel; hybrid and Lingdong plug-in in China; CVT on 1.6 and 2.0. Wikipedia: Hyundai Elantra
- `hyundai-entourage-g1`: Went on sale April 2006 as a 2007 model. Wikipedia: Kia Carnival
- `hyundai-equus-g1`: First generation was front-wheel drive; only the second was RWD. Wikipedia: Hyundai Equus
- `hyundai-equus-g2`: 2009-11 3.8 MPi made 290 PS (286 hp). Wikipedia: Hyundai Equus
- `hyundai-excel-presto-g1`: One name (Presto was the Korean sedan). First generation X1 ended 1989; 1989-94 and 81 hp belong to the second generation X2. 1.3/1.5 made 66/71 hp. Wikipedia: Hyundai Excel
- `hyundai-galloper-g1`: Built to 2004; launch diesel made 73 hp. Wikipedia: Hyundai Galloper
- `hyundai-genesis-coupe-g1`: Production began 2008; base 2.0T 210 PS (207 hp). Wikipedia: Hyundai Genesis Coupe
- `hyundai-genesis-sedan-g1`: Body style removed from name; built 2008-2013; 3.3 V6 made 262 PS (258 hp). Wikipedia: Hyundai Genesis
- `hyundai-genesis-sedan-g2`: Body style removed from name; production began November 2013; 3.0 V6 made 257 PS (253 hp). Wikipedia: Hyundai Genesis
- `hyundai-getz-g1`: 1.1 made 62 PS; 1.5 CRDi made 110 PS (108 hp). Wikipedia: Hyundai Getz
- `hyundai-grandeur-azera-g1`: Azera is the export name of the Grandeur; one car, one name. Manual was offered. Wikipedia: Hyundai Grandeur
- `hyundai-grandeur-azera-g2`: Azera is the export name of the Grandeur; one car, one name. Manual was offered. Wikipedia: Hyundai Grandeur
- `hyundai-grandeur-azera-g3`: Azera is the export name of the Grandeur; one car, one name. Exported as the XG. Wikipedia: Hyundai Grandeur
- `hyundai-grandeur-azera-g4`: Azera is the export name of the Grandeur; one car, one name. 2.2 CRDi diesel was offered. Wikipedia: Hyundai Grandeur
- `hyundai-grandeur-azera-g5`: Azera is the export name of the Grandeur; one car, one name. 2.4 MPi made 180 PS; 2.2 diesel offered. Wikipedia: Hyundai Grandeur
- `hyundai-grandeur-g6`: Azera is the export name of the Grandeur; one car, one name. 190/290 are PS; 2.2 diesel offered. Wikipedia: Hyundai Grandeur
- `hyundai-grandeur-g7`: Azera is the export name of the Grandeur; one car, one name. 300 is PS. Wikipedia: Hyundai Grandeur
- `hyundai-i10-g1`: 1.1 three-cylinder diesel listed among the engines. Wikipedia: Hyundai i10
- `hyundai-i10-g2`: 1.1 CRDi (71 PS) offered. Wikipedia: Hyundai i10
- `hyundai-i10-g3`: 1.2 CRDi (75 PS) offered 2019-22. Wikipedia: Hyundai i10
- `hyundai-i20-g3`: 83 PS 1.2, 120 PS 1.0 turbo, 1.5 diesel and a CVT were all offered. Wikipedia: Hyundai i20
- `hyundai-i30-g1`: Built 2007-2012. Wikipedia: Hyundai i30
- `hyundai-i30-g2`: 1.4 CRDi made 90 PS (89 hp). Wikipedia: Hyundai i30
- `hyundai-i30-g3`: Production began December 2016; 1.6 CRDi 95 PS up to 1.6 T-GDi 204 PS (201 hp). The 250-275 PS N is left out. Wikipedia: Hyundai i30
- `hyundai-ioniq-5-n-g1`: Powertrain table gives 2023-present. Wikipedia: Hyundai Ioniq 5
- `hyundai-ioniq-6-g1`: 641 hp belongs to the separate Ioniq 6 N; the ordinary car tops out at 239 kW (320 hp). Wikipedia: Hyundai Ioniq 6
- `hyundai-kona-g1`: 1.0 three-cylinder and 115/136 PS diesels were missing. Wikipedia: Hyundai Kona
- `hyundai-matrix-g1`: Lavita was the Korean name. Wikipedia: Hyundai Lavita
- `hyundai-palisade-g2`: Production began 2024; 2.5T makes 281 PS (277 hp). Wikipedia: Hyundai Palisade
- `hyundai-pony-g1`: 3-speed automatic offered. Wikipedia: Hyundai Pony
- `hyundai-pony-g2`: Car production ended April 1988; only pickups and taxis ran to January 1990. Wikipedia: Hyundai Pony
- `hyundai-santa-fe-g2`: Production began 2005. Wikipedia: Hyundai Santa Fe
- `hyundai-santa-fe-g3`: 2.0 CRDi made 150 PS (148 hp). Wikipedia: Hyundai Santa Fe
- `hyundai-santa-fe-g4`: 3.5 V6 was missing; 281 is PS; 2.4 MPi made 172 PS. Wikipedia: Hyundai Santa Fe
- `hyundai-scoupe-g1`: Launch 1.5 made 81 hp. Wikipedia: Hyundai Scoupe
- `hyundai-sonata-g6`: 2.0 MPi made 165 PS (163 hp). Wikipedia: Hyundai Sonata
- `hyundai-sonata-g7`: 1.7 CRDi diesel made 141 PS (139 hp). Wikipedia: Hyundai Sonata
- `hyundai-starex-h-1-g1`: One name; H-1 is the export badge. Built from 1996; 55 kW diesel to 145 kW V6. Wikipedia: Hyundai Starex
- `hyundai-starex-h-1-g2`: One name; H-1 is the export badge. 100 to 175 PS. Wikipedia: Hyundai Starex
- `hyundai-staria-g1`: 2.2 diesel had a 6-speed manual; 272 is PS. Wikipedia: Hyundai Staria
- `hyundai-stellar-g1`: Ended April 1992; only LPG taxis ran to 1997. Wikipedia: Hyundai Stellar
- `hyundai-tiburon-coupe-g1`: One name; Coupe was the European badge. 1.6 made 111 hp. Wikipedia: Hyundai Tiburon
- `hyundai-tiburon-coupe-g2`: One name; Coupe was the European badge. 1.6 made 105 PS. Wikipedia: Hyundai Tiburon
- `hyundai-tucson-g2`: Sold as the ix35 in Europe. Wikipedia: Hyundai Tucson
- `hyundai-venue-g1`: The first generation is still built for Korea and North America; only India moved to the second. US 1.6 makes 121 hp. Wikipedia: Hyundai Venue
- `hyundai-venue-g2`: Engines are 83, 116 and 120 PS; manual, DCT and automatic, no CVT. Wikipedia: Hyundai Venue
- `hyundai-veracruz-g1`: Sold as the ix55 in Europe. Wikipedia: Hyundai Veracruz
- `mosler-consulier-gtp-g1`: Conceived 1985 but produced 1988-1993; Turbo III made 190 hp. Wikipedia: Consulier GTP
- `mosler-intruder-g1`: Introduced 1993. Wikipedia: Consulier GTP
- `mosler-mt900s-g1`: MT900S section gives 2003-2010, about 20 built. Wikipedia: Mosler MT900
- `ultima-evolution-g1`: Engines are 480, 700 and 1020 hp. Wikipedia: Ultima Evolution
- `ultima-gtr-g1`: Sold until early 2015, when the Evolution replaced it. Wikipedia: Ultima GTR
- `ultima-sports-g1`: The car was called the Sport. Wikipedia: Ultima Sports Ltd
- `hyundai-i20-g1`: 1.1 three-cylinder diesel was missing; weakest diesel 75 PS (74 hp). Wikipedia: Hyundai i20
- `ultima-can-am-g1`: 2006 was too late: Commons has a 2002 car. Start year may be earlier still.

**Corrected in cars already live**

- `hyundai-elantra-g7`: 276 hp is the separate Elantra N; 1.5 MPi makes 115 PS (113 hp), the N Line turbo is the Smartstream 1.6T, listed at up to 204 PS (201 hp). Wikipedia does not state the Elantra-specific figure, so 201 is taken from the engine page. Wikipedia: Hyundai Elantra, Hyundai Smartstream engine
- `hyundai-ioniq-5-g1`: AWD long range makes 239 kW (320 hp); N excluded. Wikipedia: Hyundai Ioniq 5
- `hyundai-kona-g2`: Kona Electric (135-218 PS) belongs to this generation, as it does in kona-g1. Wikipedia: Hyundai Kona
- `hyundai-sonata-g8`: 2.0 MPi makes 152 PS (150 hp). Wikipedia: Hyundai Sonata
- `hyundai-tucson-g4`: Diesel 115 PS (113 hp); plug-in hybrid 268 hp in the US. Wikipedia: Hyundai Tucson

**Still unsure**

- `hyundai-accent-g1`: 1999-on US sources give 88-92 hp; minimum 82 not confirmed.
- `hyundai-elantra-g1`: Minimum 113 hp may miss a weaker 1.5; Wikipedia gives no figure.
- `hyundai-equus-g1`: 233 hp minimum looks high: Wikipedia (Hyundai Sigma engine) lists the 3.0 V6 at 185-205 PS and 3.5 at 203-225 PS, but gives no Equus-specific figure.
- `hyundai-grandeur-azera-g2`: 200 hp maximum may be low: the 3.5 V6 is listed at 203-225 PS across all its cars, with no Grandeur-specific figure.
- `hyundai-excel-presto-g1`: The second generation Excel (X2, 1989-94) has no record; it could be added as Excel g2.
- `hyundai-nexo-g2`: Record says 201 hp (motor); Wikipedia says 190 kW (255 hp). Same power band either way.
- `hyundai-terracan-g1`: Early 2.5 diesel power not given on Wikipedia, so minimum 148 may be high.
- `hyundai-staria-g1`: A Staria Electric arrived in 2026; not added.
- `hyundai-inster-g1`: Same car as the Casper Electric but a different model name, so kept. The Casper record is SUV and this one Hatchback.
- `hyundai-genesis-sedan-g2`: Brands include Genesis; the car only became a Genesis when renamed G80 in 2016.
- `mosler-raptor-g1`: Only two existed (rebuilt Intruders) and no sale is confirmed; coordinator may prefer to drop it.
- `ultima-can-am-g1`: Start year 2006 looks too late: Commons has a photo named "2002 Ultima Can-Am 6.3" and it replaced the Spyder of 1992-99. Wikipedia gives no start year. 345 hp minimum also unconfirmed.
- `ultima-gtr-g1`: 345 hp minimum unconfirmed.
- `ultima-evolution-g1`: Photo: door and engine cover open, number 27 on the car, file name says "2014 or so"; it is Wikipedia's own lead photo of the Evolution and no cleaner one exists. Wikipedia lists production as 2015-present, but the RS replaced it; 2020 end not confirmed.
- `ultima-rs-g1`: Launched June 2019, production from 2020 per Wikipedia; Ultima was bought by a US firm in August 2026.

### Alpina, RUF, Porsche, Brabus, Maybach, Smart: 109 added, 5 without a photo, 1 dropped

**No usable photo, parked**

- `brabus-e-v12-g1`: Categories Brabus E V12, E-class, Classic and searches for W124: only W211/W212 cars, or a W124 Brabus 6.5, which is a V8, not the V12.
- `brabus-e-v12-g2`: Categories Brabus E V12, E-class, automobiles and searches for W210: no W210 at all, only W211/W212 E V12s.
- `brabus-rocket-1000-g1`: Three tries: no Rocket 1000 (GT 63 S E Performance 4-door). 'Brabus 1000 SP26' is a two-door GT and the 2019 GT 63 4-door is the older non-hybrid car.
- `brabus-sv12-s-g1`: Category Brabus S V12 holds SL roadsters. The only W220 saloon shots ('S-Classe W220 Brabus') do not say which engine and look like a plain S-Class with wheels.
- `maybach-w3-g1`: Three searches (W3, 22/70 PS, Typ W3) and the Maybach categories: no photo of the car, only a restaurant called W3 and modern cars. No W3 category exists.

**Dropped**

- `brabus-crawler-g1`: Not a road car: the 900 Crawler is a doorless off-road buggy that cannot be driven on public roads (motor1.com and carbuzz.com reports), so it fails the road-cars-only rule. No duplicate.

**Corrected before adding**

- `alpina-b10-3-5-g1`: 192 kW = 257 hp; 261 was the PS figure. Wikipedia 'Alpina' model tables
- `alpina-b10-3-5-g2`: 187 kW = 251 hp; 254 was PS. Wikipedia 'Alpina' model tables
- `alpina-b12-5-0-g1`: 300 is the standard BMW 750i; Alpina's engine made 350 PS (345 hp). Wikipedia 'Alpina B12'
- `alpina-b12-5-7-coupe-g1`: Body style removed from the name; 306 kW = 410 hp (416 was PS). Wikipedia 'Alpina B12'
- `alpina-b12-g1`: 350 belongs to the older 5.0. The E38 made 285 kW (5.7) and 316 kW (6.0). Wikipedia 'Alpina B12'
- `alpina-b3-g1`: E46 B3 launched 1999; strongest version, the B3 S, made 224 kW (305 PS / 301 hp), not 370. Wikipedia 'Alpina B3' and Wikipedia 'Alpina' model tables
- `alpina-b3-g4`: Wikipedia 'Alpina B3': 2020-2025 (shown 2019)
- `alpina-b4-gran-coupe-g1`: Wikipedia 'Alpina B4': 2022-2025
- `alpina-b5-g2`: 507 and 600 are PS; 373 kW = 500 hp, 441 kW = 592 hp. Wikipedia 'Alpina', F10 B5
- `alpina-b6-2-8-g1`: 147 kW (1978-81) then 160 kW (1981-83). Wikipedia 'Alpina' model tables
- `alpina-b6-3-5-g1`: E30 B6 3.5 ran 1985-1990 at 187-192 kW. Wikipedia 'Alpina' model tables
- `alpina-b6-gran-coupe-g1`: Gran Coupé launched 2014 with 540 PS; 2011 and 507 belong to the two-door B6. Wikipedia 'Alpina', B6 Gran Coupé
- `alpina-b7-turbo-coupe-g1`: E24 car built 1978-82 and 1984-88 at 221-243 kW. Wikipedia 'Alpina' model tables
- `alpina-b7-turbo-g1`: E12 B7 Turbo 1978-1982. Wikipedia 'Alpina' model tables
- `alpina-b8-gran-coupe-g1`: Body style removed from the name (no two-door B8 exists); 2021-2025. Wikipedia 'Alpina' model tables
- `alpina-c1-2-3-g2`: C1 2.3/1 (E30) 1983-1985. Wikipedia 'Alpina' model tables
- `alpina-c2-2-5-2-7-g1`: C2 2.5/2.7 1985-1987, replaced by B3 2.7; 154 kW = 207 hp. Wikipedia 'Alpina' model tables
- `alpina-d3-g1`: D3 Bi-Turbo 2008-2013. Wikipedia 'Alpina' model tables
- `alpina-roadster-v8-g1`: 2002-2003. Wikipedia 'Alpina' model tables
- `alpina-xd3-g2`: 2018-2025; twin-turbo version 333 PS = 328 hp. Wikipedia 'Alpina' model tables
- `alpina-xd4-g1`: 2018-2025. Wikipedia 'Alpina' model tables
- `brabus-brabus-ultimate-g1`: Make was repeated inside the model name. Wikipedia 'Brabus' lists the Ultimate 112 (Smart Fortwo 451)
- `brabus-rocket-1000-g1`: Built on the Mercedes-AMG GT 63 S E Performance 4-Door, not a convertible; matches the live mercedes-amg-gt-4-door-coupe-g1. Wikipedia 'Brabus'
- `brabus-rocket-900-g1`: The 'Rocket 900' name on its own is an S-Class (2015) and a GT 4-door (2020). The V8 SUVs this record describes (GLE and G-Class) are the 900 Rocket Edition. Wikipedia 'Brabus' and 'Brabus Rocket'
- `brabus-rocket-g1`: 730 PS = 720 hp; 789 belongs to the Rocket 800, its own record. Wikipedia 'Brabus Rocket'
- `maybach-mercedes-maybach-eqs-suv-g1`: Name repeated the brand; Maybach has been a Mercedes-Benz sub-brand since 2015. Wikipedia 'Maybach'. SUV removed from the name as it gives away the body style
- `maybach-mercedes-maybach-gls-g1`: Name repeated the brand; Maybach has been a Mercedes-Benz sub-brand since 2015. Wikipedia 'Maybach'
- `maybach-mercedes-maybach-s-class-g1`: Name repeated the brand; Maybach has been a Mercedes-Benz sub-brand since 2015. Wikipedia 'Maybach'
- `maybach-mercedes-maybach-s-class-g2`: Name repeated the brand; Maybach has been a Mercedes-Benz sub-brand since 2015. Wikipedia 'Maybach'
- `maybach-mercedes-maybach-sl-680-g1`: Name repeated the brand; Maybach has been a Mercedes-Benz sub-brand since 2015. Wikipedia 'Maybach'
- `maybach-zeppelin-g1`: Wikipedia 'Maybach Zeppelin': 1928-1938
- `porsche-911-g2`: Max was 296 (930 Turbo), which is a Turbo/GT car, a different machine that needs its own record under the performance-version rule. Strongest Carrera 3.2: 231 PS. Wikipedia 'Porsche 911 (classic)'
- `porsche-911-g3`: Max was 375 (Turbo), which is a Turbo/GT car, a different machine that needs its own record under the performance-version rule. Carrera RS: 260 PS. Wikipedia 'Porsche 911 (964)'
- `porsche-911-g4`: Max was 444 (Turbo S / GT2), which is a Turbo/GT car, a different machine that needs its own record under the performance-version rule. Carrera RS: 300 PS. Wikipedia 'Porsche 911 (993)'
- `porsche-911-g5`: Max was 476 (GT2), which is a Turbo/GT car, a different machine that needs its own record under the performance-version rule. Carrera with power kit: 345 PS. Production began July 1997. Wikipedia 'Porsche 911 (996)'
- `porsche-911-g6`: Max was 611 (GT2 RS), which is a Turbo/GT car, a different machine that needs its own record under the performance-version rule. Carrera GTS: 408 PS
- `porsche-911-g7`: Max was 690 (GT2 RS), which is a Turbo/GT car, a different machine that needs its own record under the performance-version rule. Carrera GTS: 450 PS. Wikipedia 'Porsche 911 (991)'
- `porsche-911-g8`: Max was 701 (Turbo S), which is a Turbo/GT car, a different machine that needs its own record under the performance-version rule. Carrera GTS T-Hybrid: 541 PS. Wikipedia 'Porsche 911 (992)'
- `porsche-924-g1`: 242 is the Carrera GTS homologation special. Strongest regular car: 924 Turbo, 177 PS. Wikipedia 'Porsche 924'
- `ruf-ctr-anniversary-g1`: Wikipedia 'Ruf CTR Anniversary': 2019-present
- `ruf-ctr-yellowbird-g1`: CTR is the model, Yellowbird the nickname; 469 PS = 463 hp. Wikipedia 'Ruf CTR'
- `ruf-ctr2-g1`: Wikipedia 'Ruf CTR2': all-wheel or rear-wheel drive
- `ruf-r-turbo-g1`: Wikipedia 'Ruf RTurbo': 2001-2005, Tiptronic offered
- `ruf-rct-g1`: 285 hp is about the non-turbo RUF 964s; the RCT is turbocharged, 370 PS, 1992-1997. Wikipedia 'Ruf RCT' and 'Ruf Automobile'
- `ruf-rt-12-g1`: Launched autumn 2004 with 530/560 PS engines, up to 730 PS. Wikipedia 'Ruf Rt 12'
- `ruf-rgt-g2`: These figures are the 997-based second generation (2005-2011); the first was 996-based, 2000-2004. Wikipedia 'Ruf RGT'

**Corrected in cars already live**

- `porsche-911-g1`: The 110 PS (108 hp) 911T was missing. 210 PS was the Carrera RS 2.7, a separate performance version; the strongest regular car was the 190 PS (187 hp) 2.4 911S. This REMOVES the 201-300 hp bucket, matching the 911 g2-g8 trims in decisions.json: re-validate grids. Wikipedia 'Porsche 911 (classic)'.
- `porsche-boxster-g1`: Production began 1996. Only the first 2.5 (204 PS) was recorded; the 2.7 and the 3.2 S (up to 258 PS = 254 hp) were missing. Wikipedia 'Porsche Boxster (986)'.
- `porsche-boxster-g4`: The GTS 4.0 (2020-25) has a 4.0 flat-6, 400 PS = 394 hp; Chinese base car 250 PS = 247 hp. The 718 Spyder (414 hp) is left out as a separate performance version. Wikipedia 'Porsche 718 Boxster and Cayman (982)'.
- `porsche-cayman-g3`: The GTS 4.0 (2020-25) has a 4.0 flat-6, 400 PS = 394 hp; Chinese base car 250 PS = 247 hp. GT4 and GT4 RS are left out as separate performance versions. Wikipedia 'Porsche 718 Boxster and Cayman (982)'.
- `porsche-cayenne-g1`: Production began August 2002. The 240 PS (237 hp) Diesel was missing; the 2008 Turbo made 500 PS = 493 hp. Turbo S (550 PS = 542 hp) left out because it would add a new power bucket. Wikipedia 'Porsche Cayenne'.
- `porsche-cayenne-coupe-g1`: The Turbo S E-Hybrid was sold as a Coupe: plug-in hybrid, 680 PS = 671 hp. The 2021 Turbo GT is left out. Wikipedia 'Porsche Cayenne'.
- `porsche-macan-g1`: The four-cylinder base car was missing; Diesel from 211 PS = 208 hp, Turbo and GTS up to 440 PS = 434 hp; petrol Macan ended summer 2026. Wikipedia 'Porsche Macan'.
- `porsche-panamera-g1`: Production began April 2009. Diesel (from 250 PS = 247 hp), S Hybrid and S E-Hybrid were missing. The 2013 Turbo made 520 PS and the Turbo S 570 PS = 562 hp (same bucket). Wikipedia 'Porsche Panamera'.
- `porsche-taycan-g1`: Production began 2019; the base car is rear-wheel drive; the 2024 Turbo makes 650 kW = 872 hp. The 2024 Turbo S (939 hp) and Turbo GT (1019 hp) are left out because each would add a new power bucket. Wikipedia 'Porsche Taycan'.

**Still unsure**

- `brabus-rocket-900-g1`: Start year 2020 not confirmed for the SUVs. The photo is the G-Class version; the GLE was the other one.
- `brabus-850-g1`: Dates (2015-2020) unconfirmed; photo is from the 2014 Geneva show, so the start may be 2014 or earlier.
- `brabus-sv12-s-g1`: Dates and the 631-730 hp span not checked.
- `brabus-e-v12-g1`: Dates and power not checked.
- `brabus-e-v12-g2`: Dates and power not checked.
- `porsche-911-g8`: All 911 power trims (g2-g8) are a rule-based call: a player guessing 'Porsche 911' for 601-700 hp will be marked wrong until a 911 Turbo record exists. Drop the power fixes to keep the old spans.
- `porsche-cayenne-electric-g1`: Shown late 2025, but Wikipedia gives production from February 2026.
- `smart-crossblade-g1`: Filed as car_class Hatchback although body_style is Convertible; no class fits well.
- `smart-forfour-g1`: Wikipedia gives production from 2003; record says 2004.
- `smart-roadster-g1`: Not checked against Wikipedia; nothing looked off.
- `maybach-57-62-g1`: Wikipedia runs production to February 2013; record says 2012.

### Mercedes-Benz, MINI: 99 added, 0 without a photo, 1 dropped

**Dropped**

- `mercedes-benz-s-class-g9`: Same car (W116, 1972-1980) as live mercedes-benz-s-class-g1; its wider engine range is passed on in live-fixes.json.

**Corrected before adding**

- `mercedes-benz-190-g1`: 232 hp was the 190 E 2.5-16 Evolution II, a homologation special; ordinary range tops out at the 190 E 2.6 (166 PS). Mercedes-Benz W201.
- `mercedes-benz-123-series-g1`: Named after the code everybody uses. Mercedes-Benz W123.
- `mercedes-benz-8-stroke-eight-g1`: Name was a nickname with a leading slash; the 240 D 3.0 had a five-cylinder. Mercedes-Benz W114/W115.
- `mercedes-benz-fintail-heckflosse-g1`: Two names in one label; second moved to aliases. Mercedes-Benz W111.
- `mercedes-benz-sl-pagoda-g2`: Same nameplate as the other SL generations. Mercedes-Benz W113.
- `mercedes-benz-a-class-g1`: A 210 Evolution made 103 kW. Mercedes-Benz A-Class.
- `mercedes-benz-a-class-g3`: A 160 CDI made 90 PS. Mercedes-Benz A-Class (W176).
- `mercedes-benz-a-class-g4`: 302 hp was the AMG A 35; A 250 is the top non-AMG. Mercedes-Benz A-Class (W177).
- `mercedes-benz-c-class-g2`: 362 hp and the V8 were the C 55 AMG; top base car C 350 (272 PS). C 270 CDI was a five-cylinder. Mercedes-Benz C-Class (W203).
- `mercedes-benz-c-class-g3`: C 180 CDI made 120 PS. Mercedes-Benz C-Class (W204).
- `mercedes-benz-c-class-g4`: 385 hp was the AMG C 43; C 400 made 333 PS, C 180 d 116 PS. Mercedes-Benz C-Class (W205).
- `mercedes-benz-c-class-g5`: 402 hp was the AMG C 43; top non-AMG is the C 400 e (280 kW combined), C 200 d is 120 kW. Mercedes-Benz C-Class (W206).
- `mercedes-benz-cl-g1`: CL 420 made 205 kW. Mercedes-Benz CL-Class.
- `mercedes-benz-cl-g2`: 604 hp was the CL 65 AMG; CL 600 biturbo made 500 PS. Mercedes-Benz CL-Class (C215).
- `mercedes-benz-cl-g3`: 621 hp was the CL 65 AMG; CL 600 made 380 kW. Mercedes-Benz CL-Class.
- `mercedes-benz-cla-g1`: CLA 180 CDI 80 kW, CLA 250 Sport 4MATIC 165 kW. Mercedes-Benz CLA.
- `mercedes-benz-cla-g2`: 302 hp was the AMG CLA 35. Mercedes-Benz CLA.
- `mercedes-benz-cle-g1`: 443 hp was the AMG CLE 53; a CLE 300 e plug-in is also sold. Mercedes-Benz CLE.
- `mercedes-benz-clk-g1`: 342 hp was the CLK 55 AMG; CLK 430 made 279 PS. Mercedes-Benz CLK-Class (C208).
- `mercedes-benz-clk-g2`: 475 hp was the CLK 63 AMG; CLK 500 (5.5) made 388 PS. Mercedes-Benz CLK-Class (C209).
- `mercedes-benz-cls-g1`: 507 hp was the CLS 63 AMG; CLS 500 (5.5) made 388 PS. Mercedes-Benz CLS-Class (C219).
- `mercedes-benz-cls-g2`: 603 hp was the CLS 63 AMG S; CLS 500 made 300 kW, CLS 220 BlueTEC 125 kW. Mercedes-Benz CLS-Class (C218).
- `mercedes-benz-cls-g3`: 429 hp was the AMG CLS 53; CLS 450 made 367 PS. Mercedes-Benz CLS (C257).
- `mercedes-benz-e-class-g2`: Five-cylinder diesels were missing; E 200 Diesel made 65 kW. Mercedes-Benz E-Class (W210).
- `mercedes-benz-e-class-g3`: E 270 CDI had a five-cylinder. Mercedes-Benz E-Class (W211). A 6-speed manual was offered.
- `mercedes-benz-e-class-g5`: 429 hp was the AMG E 53; E 450 made 367 PS. Mercedes-Benz E-Class (W213).
- `mercedes-benz-e-class-g6`: 603 hp was the AMG E 53 Hybrid; E 450 is the top non-AMG (381 PS). Mercedes-Benz E-Class (W214).
- `mercedes-benz-eqa-g1`: Production ended 2026. Mercedes-Benz EQA.
- `mercedes-benz-eqb-g1`: Production ended 2026. Mercedes-Benz EQB.
- `mercedes-benz-eqc-g1`: Built 2019-2023; EQC 350 made 210 kW. Mercedes-Benz EQC.
- `mercedes-benz-eqe-suv-g1`: 677 hp was the AMG EQE 53 SUV; EQE 500 made 300 kW. Mercedes-Benz EQE SUV.
- `mercedes-benz-g-class-g2`: 621 hp and the V12 were the AMG G 65; G 500 with the 4.0 biturbo made 416 hp. Four- and five-cylinder cars (230 GE, 250 GD, G 270 CDI) were missing. Mercedes-Benz G-Class.
- `mercedes-benz-gl-class-g1`: GL-Class was renamed GLS; one nameplate. GL 350 CDI (2009) 135 kW. Mercedes-Benz GLS / GL-Class (X164).
- `mercedes-benz-gla-g1`: 375 hp was the GLA 45 AMG. Mercedes-Benz GLA.
- `mercedes-benz-gla-g2`: 416 hp was the AMG GLA 45 S. Mercedes-Benz GLA.
- `mercedes-benz-glb-g1`: 302 hp was the AMG GLB 35. Mercedes-Benz GLB.
- `mercedes-benz-glc-g1`: 385 hp was the AMG GLC 43; GLC 300 e 245 kW, GLC 200 d 120 kW, GLC 400 d has an inline-six. Mercedes-Benz GLC.
- `mercedes-benz-glc-g2`: 416 hp was the AMG GLC 43; GLC 400 e is the top non-AMG (381 PS); GLC 450 d has an inline-six; GLC 200 d 163 PS. Mercedes-Benz GLC.
- `mercedes-benz-gle-coupe-g2`: 603 hp and the V8 were the AMG GLE 63 S; top non-AMG GLE 450 / 400 e (381 PS). Mercedes-Benz GLE.
- `mercedes-benz-gle-g4`: GLE 580 rose to 380 kW in 2023. Mercedes-Benz GLE.
- `mercedes-benz-m-class-g1`: 342 hp was the ML 55 AMG; ML 500 made 215 kW. The M-Class was renamed GLE, so one nameplate. Mercedes-Benz GLE.
- `mercedes-benz-m-class-g2`: ML 550 made 290 kW. Same nameplate as GLE. Mercedes-Benz GLE.
- `mercedes-benz-m-class-gle-g3`: GLE 500 made 429 PS. Two names for one car; M-Class moved to aliases. Mercedes-Benz GLE.
- `mercedes-benz-r-class-g1`: 503 hp was the R 63 AMG; R 280 CDI made 140 kW. Mercedes-Benz R-Class.
- `mercedes-benz-sl-g5`: SL 280 made 170 kW. Mercedes-Benz SL-Class (R230).
- `mercedes-benz-sl-g6`: 621 hp and the V12 were the SL 65 AMG; SL 500 made 455 PS. Mercedes-Benz SL-Class (R231).
- `mercedes-benz-slk-g1`: 349 hp was the SLK 32 AMG; SLK 320 made 160 kW. Mercedes-Benz SLK-Class (R170).
- `mercedes-benz-slk-g2`: 355 hp and the V8 were the SLK 55 AMG; SLK 350 made 306 PS. Mercedes-Benz SLK-Class (R171).
- `mercedes-benz-slk-slc-g3`: 415 hp and the V8 were the SLK 55 AMG; SLK 350 made 306 PS. SLC moved to aliases. Mercedes-Benz SLK-Class (R172).
- `mercedes-benz-viano-v-class-g2`: Viano was the V-Class name for this generation. Mercedes-Benz Vito.
- `mini-aceman-g1`: John Cooper Works power removed, since it lands in a higher band than any ordinary version. SE makes 160 kW. Mini Aceman.
- `mini-clubman-g1`: John Cooper Works power removed, since it lands in a higher band than any ordinary version. Cooper S made 184 PS. Mini Clubman (2007) / Mini Hatch.
- `mini-clubman-g2`: John Cooper Works power removed, since it lands in a higher band than any ordinary version. Cooper S made 141 kW. Mini Clubman (2007).
- `mini-convertible-g1`: John Cooper Works power removed, since it lands in a higher band than any ordinary version. Cooper S made up to 125 kW. Tritec engine.
- `mini-convertible-g2`: John Cooper Works power removed, since it lands in a higher band than any ordinary version. Cooper S made 184 PS. Mini Hatch.
- `mini-convertible-g3`: John Cooper Works power removed, since it lands in a higher band than any ordinary version. Cooper S made 141 kW. Mini Hatch.
- `mini-convertible-g4`: John Cooper Works power removed, since it lands in a higher band than any ordinary version. Cooper S makes 204 PS. Mini Hatch.
- `mini-cooper-g4`: John Cooper Works power removed, since it lands in a higher band than any ordinary version. Cooper SE makes 160 kW. Mini Hatch.
- `mini-cooper-hatch-g1`: 215 hp was the John Cooper Works GP; Cooper S made up to 125 kW. Two names joined with a slash. Mini Hatch, Tritec engine.
- `mini-cooper-hatch-g2`: 215 hp was the John Cooper Works GP; Cooper S made 184 PS. Mini Hatch.
- `mini-cooper-hatch-g3`: 302 hp is the John Cooper Works GP, already its own car; Cooper S made 141 kW. Mini Hatch.
- `mini-countryman-g1`: John Cooper Works power removed, since it lands in a higher band than any ordinary version. Cooper S made 190 PS. Mini Countryman.
- `mini-countryman-g2`: John Cooper Works power removed, since it lands in a higher band than any ordinary version. Plug-in Cooper S E: 134 hp engine plus 87 hp motor. Mini Countryman.
- `mini-countryman-g3`: John Cooper Works power removed, since it lands in a higher band than any ordinary version. Electric SE ALL4 makes 230 kW. Mini Countryman.
- `mini-coupe-g1`: John Cooper Works power removed, since it lands in a higher band than any ordinary version. Cooper S 184 PS; a Cooper SD diesel was sold. Mini Coupé and Roadster.
- `mini-roadster-g1`: John Cooper Works power removed, since it lands in a higher band than any ordinary version. Cooper S 184 PS; a Cooper SD diesel was sold. Mini Coupé and Roadster.
- `mini-paceman-g1`: John Cooper Works power removed, since it lands in a higher band than any ordinary version. Cooper S made 184 PS. Mini Paceman.
- `mini-mini-classic-g1`: "(Classic)" is not part of the name. Mini.
- `mini-mini-moke-g1`: Read as "MINI Mini Moke" with the make in front. Mini Moke.
- `mercedes-benz-gl-gls-g2`: 577 hp was the GL 63 AMG; GL 500 made 320 kW. GL-Class was renamed GLS; one nameplate. Mercedes-Benz GLS, Mercedes-Benz M278 engine.
- `mercedes-benz-gle-coupe-g1`: 577 hp was the GLE 63 S; GLE 500 is listed at 429 PS. Mercedes-Benz GLE.
- `mercedes-benz-gls-g3`: Same nameplate as the renamed GL-Class. Mercedes-Benz GLS.
- `mercedes-benz-sl-g7`: Production began March 2022; every version is sold as a Mercedes-AMG. Mercedes-Benz SL (R232).
- `mercedes-benz-s-class-g2`: 300 SD five-cylinder diesel was missing. Mercedes-Benz W126.
- `mercedes-benz-s-class-g3`: 600 SE made 300 kW in 1991-93. Mercedes-Benz W140.
- `mercedes-benz-s-class-g4`: 604 hp was the S 65 AMG; S 600 biturbo made 493 hp; S 320 CDI 194 hp. Mercedes-Benz S-Class (W220).
- `mercedes-benz-s-class-g5`: 621 hp was the S 65 AMG; S 600 made 517 PS. S 250 CDI had four cylinders. Mercedes-Benz S-Class (W221).
- `mercedes-benz-s-class-g6`: 621 hp was the S 65 AMG; S 600 made 530 PS. Mercedes-Benz S-Class (W222).

**Corrected in cars already live**

- `mercedes-benz-c-class-g1`: C 200 Diesel made 55 kW; C 250 Diesel was a five-cylinder; C 240/C 280 had V6 engines from 1997. AMG cars left out. Mercedes-Benz C-Class (W202).
- `mercedes-benz-e-class-g1`: 200 D made 72 PS; 250 D was a five-cylinder; 400 E/E 420 had a 279 PS V8; 4Matic was sold. The 500 E (322 hp) and AMG cars left out as performance versions. Mercedes-Benz W124.
- `mercedes-benz-e-class-estate-g1`: 342 hp was an AMG car; E 430 made 205 kW. Five- and six-cylinder inline engines were missing. Mercedes-Benz E-Class (W210).
- `mercedes-benz-g-class-g1`: 300 GD and 250 GD were five-cylinder diesels. Mercedes-Benz G-Class.
- `mercedes-benz-s-class-g1`: 300 SD was a 110 hp five-cylinder diesel; 450 SEL 6.9 made 286 PS. Mercedes-Benz W116.
- `mercedes-benz-eqs-g1`: EQS 350 makes 215 kW. Mercedes-Benz EQS.
- `mercedes-benz-amg-gt-g1`: Built from October 2014. Mercedes-AMG GT.

**Still unsure**

- `mercedes-benz-sl-g7`: Kept under Mercedes-Benz SL to stay with the other SL generations (Wikipedia titles it that way), but it is only sold as Mercedes-AMG SL 43 / SL 55.
- `mercedes-benz-gle-coupe-g1`: The V8 figure comes from the shared GLE table; no coupé-only figure was confirmed.
- `mini-convertible-g1`: All four MINI Convertibles have car_class Hatchback; most live non-sports convertibles use Coupe. Left alone (Nissan Figaro has the same pairing).
- `mercedes-benz-fintail-heckflosse-g1`: End year 1971 covers the coupé; fintail saloons ended in 1968. The coupé 3.5 V8 is left out.

### Opel, Vauxhall, Saab: 105 added, 0 without a photo, 5 dropped

**Dropped**

- `vauxhall-ampera-g1`: Same car and name as opel-ampera-g1 in this batch, which lists Vauxhall
- `vauxhall-frontera-g1`: Same cars and name as opel-frontera-g1 and -g2 in this batch, which list Vauxhall
- `vauxhall-senator-g1`: Same cars and name as opel-senator-g1 and -g2 in this batch, which list Vauxhall
- `vauxhall-monaro-g1`: Same car and name as live holden-monaro-g3, which lists Vauxhall
- `saab-sonett-g1`: Never sold: six prototype racers built 1955-1957, production cancelled (Wikipedia: Saab Sonett)

**Corrected before adding**

- `opel-adam-g1`: Built from 2012. Wikipedia: Opel Adam
- `opel-agila-g2`: Second generation built 2007-2014. Wikipedia: Opel Agila
- `opel-astra-g1`: Weakest diesel made 57 PS. Wikipedia: Opel Astra
- `opel-astra-g3`: Weakest engine 75 PS (1.4, Austria); 237 hp was the OPC/VXR, a separate hot version, base tops out at 200 PS. Wikipedia: Opel Astra
- `opel-astra-g4`: 276 hp was the OPC/VXR; the rest of the range tops out at 200 PS. Wikipedia: Opel Astra
- `opel-astra-g5`: 1.6 CDTI came with 95 PS. Wikipedia: Opel Astra
- `opel-ascona-g2`: 142 hp was the Ascona 400 homologation car; ordinary range tops out at 110 PS. Wikipedia: Opel Ascona
- `opel-commodore-g1`: Weakest engine is the 2.2 six with 95 PS. Wikipedia: Opel Commodore
- `opel-corsa-g4`: 1.0 made 60 PS; 207 hp was the OPC/VXR, base range tops out at 150 PS. Wikipedia: Opel Corsa
- `opel-corsa-g5`: 204 hp was the OPC/VXR; the rest of the range tops out at 115 PS in the engine table. Wikipedia: Opel Corsa
- `opel-crossland-g1`: Late 1.2 made 75 PS. Sold as Crossland X until the facelift. Wikipedia: Opel Crossland
- `opel-diplomat-g1`: Mixed two generations. This is the Diplomat A (1964-1968), sold only with the 190 and 230 PS V8s; the six-cylinder car is the 1969-1977 Diplomat B. Wikipedia: Opel Diplomat
- `opel-grandland-g1`: Diesels made 118 hp. Sold as Grandland X until the facelift. Wikipedia: Opel Grandland
- `opel-insignia-g1`: 2.0 CDTI came with 110 PS; 321 hp was the OPC/VXR, base V6 made 260 PS. Wikipedia: Opel Insignia
- `opel-insignia-g2`: The 2020 1.5 diesel is a three-cylinder. Wikipedia: Opel Insignia
- `opel-kadett-a-g2`: Strongest Kadett A engine made 48 PS. Wikipedia: Opel Kadett A
- `opel-kadett-c-g4`: 113 hp was the GT/E coupe; saloons top out at the 75 PS 1.6S. Wikipedia: Opel Kadett C
- `opel-kapitan-g1`: One record covered eight generations and 32 years. Narrowed to the first (1938-1940, 2.5 six, 3-speed manual). 54 hp is the record's own floor and matches the 55 PS Wikipedia gives for the same engine in 1948. Wikipedia: Opel Kapitän
- `opel-manta-g2`: 142 hp was the Manta 400 / i240; ordinary range tops out at 110 PS. Wikipedia: Opel Manta
- `opel-meriva-g1`: 178 hp was the OPC/VXR; base range tops out at 125 PS. Wikipedia: Opel Meriva
- `opel-mokka-g2`: 276 hp is the 2025 GSE; base electric car makes 156 PS. Wikipedia: Opel Mokka
- `opel-mokka-mokka-x-g1`: One name across generations. 1.6 CDTI made 110 PS. Wikipedia: Opel Mokka
- `opel-monza-g1`: Weakest engine is the 2.0E with 110 PS. Wikipedia: Opel Senator
- `opel-olympia-g1`: One record covered three generations. Narrowed to the first (1935-1937, 1.3 with 24 PS); 37 PS belongs to the 1937 OL38. Wikipedia: Opel Olympia
- `opel-omega-g1`: 372 hp is the Lotus Omega, which has its own record as the Lotus Carlton; Omega 3000 made 204 PS. Wikipedia: Opel Omega
- `opel-rekord-g1`: One record covered eight generations and 33 years. Narrowed to the first, the Olympia Rekord (1953-1957, 1.5 with 40-45 PS). Wikipedia: Opel Rekord
- `opel-rocks-e-g1`: Sold as an Opel in Germany and the Netherlands only, never as a Vauxhall; renamed Rocks Electric in 2023. Wikipedia: Citroën Ami (electric vehicle)
- `opel-senator-g1`: Four-cylinder petrols and diesels were missing. Weakest documented output is the 95 PS Comprex diesel (the plain turbodiesel was slightly weaker, no figure given). Wikipedia: Opel Senator
- `opel-speedster-g1`: Production began July 2000. Wikipedia: Opel Speedster
- `opel-tigra-g1`: Production ended July 2000. Wikipedia: Opel Tigra
- `opel-tigra-twintop-g2`: Second Tigra; body style in the name split one car in two. Wikipedia: Opel Tigra
- `opel-vectra-g1`: Diesel made 57 PS; 201 hp was the limited-edition 4x4 Turbo, ordinary range tops out at the 170 PS V6. Wikipedia: Opel Vectra
- `opel-vectra-g3`: 276 hp was the OPC/VXR; ordinary V6 made 185 kW (250 PS). Wikipedia: Opel Vectra
- `opel-zafira-g2`: 237 hp was the OPC/VXR; 2.0 Turbo made 200 PS. Wikipedia: Opel Zafira
- `opel-zafira-tourer-g3`: Third Zafira, so one name. 2.0 CDTI came with 110 PS. Wikipedia: Opel Zafira
- `saab-9-3-g1`: Built 1998-2003. Wikipedia: Saab 9-3
- `saab-9-3-g2`: Production began January 2002. Wikipedia: Saab 9-3
- `saab-9-5-g2`: Production ran November 2009 to March 2011. Wikipedia: Saab 9-5
- `saab-9-7x-g1`: Built 2004-2008; all-wheel drive was standard on every one. Wikipedia: Saab 9-7X
- `saab-900-g2`: Record used model years; built 1993-1997. Wikipedia: Saab 900
- `saab-9000-g1`: Catalyst 2.0 made 125 PS. Wikipedia: Saab 9000
- `saab-96-g1`: 1977-1980 V4 made 68 PS. Wikipedia: Saab 96
- `saab-sonett-g2`: The V4 version ran to 1969. Wikipedia: Saab Sonett
- `vauxhall-astra-g1`: 113 hp was the GTE hot hatch; next is the 1.6S, whose 90 PS is given in the Ascona C article (same engine). Wikipedia: Opel Kadett, Opel Ascona Guessed as one car with the later Astras.
- `opel-kadett-d-g5`: 113 hp was the GTE hot hatch; next is the 1.6S, whose 90 PS is given in the Ascona C article (same engine). Wikipedia: Opel Kadett, Opel Ascona
- `vauxhall-belmont-g1`: Saloon-only car classed as a hatchback. Wikipedia: Vauxhall Belmont
- `vauxhall-carlton-g2`: 372 hp is the Lotus Carlton, which has its own record; GSi 3000 24v made 204 PS. Wikipedia: Opel Omega
- `vauxhall-chevette-g1`: 135 bhp was the 2300 HS homologation car. Low-output export version made 49.5 bhp; 56 is the record's own figure for the standard 1256 engine. Wikipedia: Vauxhall Chevette
- `vauxhall-cresta-velox-g1`: One record covered four Crestas plus the older Velox. Narrowed to the first Cresta (E, 1954-1957), whose 2262 cc six made 64 or 68 bhp. Wikipedia: Vauxhall Cresta, Vauxhall Velox
- `vauxhall-firenza-g1`: Launched May 1971. Wikipedia: Vauxhall Firenza
- `vauxhall-lotus-carlton-g1`: 377 bhp, not 372. Officially Lotus Type 104, Lotus-built, with Lotus badges and VIN. Wikipedia: Lotus Carlton, Vauxhall Carlton
- `vauxhall-royale-g1`: 2.8 version made 140 PS. Wikipedia: Opel Senator
- `vauxhall-sintra-g1`: Built 1996-1999. Wikipedia: Opel Sintra
- `vauxhall-victor-g1`: One record covered five generations. Narrowed to the first (F, 1957-1961, 1.5 with 55 bhp). Wikipedia: Vauxhall Victor
- `vauxhall-viva-g3`: 1.8 made 88 hp from 1975. Wikipedia: Vauxhall Viva
- `vauxhall-vxr8-g1`: 2007 car made 411 bhp. Wikipedia: Vauxhall VXR8

**Corrected in cars already live**

- `holden-astra-g1`: The later Holden Astras are the Opel Astra, so all Astras are guessed as one car.
- `holden-astra-g2`: As holden-astra-g1.

**Still unsure**

- `opel-olympia-g1`: Photo is the two-door with the cloth roof closed (record says Sedan). The only sedan photo, "1936 Opel Olympia 4 cylinder.jpg", has a different grille and may be another Opel.
- `opel-kadett-a-g2`: Wikipedia counts a 1936-1940 Kadett first, so the 1962 car is strictly the second. Numbering left alone.
- `opel-kadett-e-g6`: 148 hp is the GSi 16V; kept because the bucket is the same either way.
- `opel-gt-g1`: 59-89 hp are DIN figures; Wikipedia gives 67 and 102 hp SAE gross, which would add the 101-200 bucket.
- `vauxhall-viva-g2`: 104 hp is the Viva GT 2.0. No sourced figure for the next engine down, so left.
- `vauxhall-belmont-g1`: 148 hp looks like the Kadett GSi 16V, which may never have been a Belmont. Not confirmed.
- `opel-karl-g1`: Sold in Britain as the Vauxhall Viva. "Vauxhall Viva" for the 2010s will be judged wrong because that merge kept only the Opel name.
- `opel-ascona-g3`: Merged earlier with the Vauxhall Cavalier Mk2, so no Cavalier 1981-1988 exists.
- `opel-vectra-g1`: Merged earlier with the Vauxhall Cavalier Mk3, so no Cavalier 1988-1995 exists.
- `opel-rekord-g1`: Later Rekords (P1, P2, A, B, C, D, E; 1957-1986) now have no record. Same for Kapitän after 1940, Olympia after 1937, Diplomat B, Victor FB-FE and Cresta PA/PB/PC. All have Commons categories.

### Hyundai N and BMW M2 CS extras: 5 added, 0 without a photo, 0 dropped

**Still unsure**

- `hyundai-excel-g2`: No output is documented for the 1.3, so the minimum may be lower; still inside 0-100 hp. A Philippine run in 1995-98 is left out.
- `bmw-m2-cs-g1`: Different band from the live M2 (365 hp), so separate under the fold rule. That would change if the 405 hp M2 Competition were added to bmw-m2-g1.
- `bmw-m2-cs-g2`: Wikipedia gives the model year (2026) only; 2025 start rests on Commons photos dated 2025.

### Notes on this set of groups

- Nissan Patrol was renumbered to the true generations: old g1 is g2, g4 is g5, g5 is g6, g6 is g7. `nissan-patrol-g2` got a new photo.
- Removed as duplicates of Opel records that list the badge: `buick-cascada-g1`, `holden-astra-g3`, `-g4`, `-g5`, `-g6`.
- "Single-cylinder" now counts as 1 cylinder.

### Porsche 911 Turbo and GT cars: 28 added, 0 without a photo, 0 dropped

**Still unsure**

- `porsche-911-gt2-g1`: Wikipedia GT2 infobox says 1993, but the 993 only entered production in January 1994; 1995 follows the 964 article.
- `porsche-911-gt2-g3`: End year 2009 not confirmed: Wikipedia gives 2007-2012 for GT2 and GT2 RS together.
- `porsche-911-gt3-rs-g4`: End year 2024 is the Wikipedia table entry; production may have run longer.
- `porsche-911-turbo-g4`: Wikipedia gives 2005 or 2006 as the last year of the Turbo S.
- `porsche-cayman-gt4-g2`: Wikipedia table says 2019-2023 for the 420 PS car; the text has GT4/Spyder models running to October 2025.
- `porsche-boxster-spyder-g3`: Same 2023 versus 2025 end-year question as cayman-gt4-g2.
- `porsche-taycan-turbo-gt-g1`: 1019 hp is the short Launch Control peak.

### Tesla, Koenigsegg, Polestar, Rivian and other small makers: 40 added, 2 without a photo, 12 dropped

**No usable photo, parked**

- `ariel-atom-1-g1`: Commons cat:Ariel Atom (164 files) plus searches: nothing identified as the 2000-2003 Rover-engined car. '2003 Ariel Atom 2.jpg' is the Atom 2; 'Ariel Atom 1.jpg' is only a serial number, not the generation.
- `spyker-c4-g1`: Set aside for data, not the photo: the 80 hp figure has no source.

**Dropped**

- `apollo-apollo-n-g1`: Not a separate car: Wikipedia (Gumpert Apollo) lists Apollo N as another name for the Gumpert Apollo; no evidence of customer sales.
- `apollo-intensa-emozione-ie-g1`: Track-focused car; road legality not supported by Wikipedia (Apollo Intensa Emozione). Reverse only if a road-registered customer car is documented.
- `ariel-atom-3-5-g1`: The Atom 3.5 is an update of the Atom 3: same body, class, drivetrain and engine family. Folded into ariel-atom-3-g1 (years extended, alias added).
- `bac-mono-r-g1`: 30-car version of the second-generation Mono, same body, class, drivetrain and 301-400 hp bucket. Folded into bac-mono-g2 (alias added).
- `ktm-x-bow-gt-g1`: X-Bow with a windscreen: same engine, body style, class and 201-300 hp bucket. Folded into ktm-x-bow-g1 (alias added).
- `ktm-x-bow-gt4-g1`: Race car built for the SRO GT4 class (Wikipedia: KTM X-Bow).
- `ktm-x-bow-gtx-g1`: Track-only race car (Wikipedia: KTM X-Bow). The street-legal version is ktm-x-bow-gt-xr-g1.
- `rimac-nevera-r-g1`: Same body, class, drivetrain and 1000+ hp bucket as live rimac-nevera-g1. Folded there (alias, higher hp max in live-fixes.json).
- `spyker-c12-zagato-g1`: One car built, never a production model (Wikipedia: Spyker C12 Zagato).
- `spyker-c8-preliator-g1`: Announced 2016, but no customer deliveries could be confirmed; press reports say only a couple were built, and the 2026 Preliator XXV is due to customers in 2027.
- `tesla-semi-g1`: A Class 8 tractor unit, not a van or a car; no body_style or car_class value fits.
- `zenvo-aurora-g1`: Not delivered: Wikipedia (Zenvo Aurora) says production is to commence in 2027.

**Corrected before adding**

- `apollo-gumpert-apollo-g1`: Sold as the Gumpert Apollo; 'Apollo Gumpert Apollo' was the make twice. Production 2005-2012 (Gumpert Apollo infobox). Company renamed Apollo Automobil in 2016.
- `ariel-atom-1-g1`: One nameplate across generations; production from 2000 (Ariel Atom). RENAME id to ariel-atom-g1 if a photo is ever found.
- `bac-mono-g1`: First generation ran 2011-2020 (German Wikipedia, BAC Mono).
- `bac-mono-g2`: Second generation since 2019 with the Mono R; base car 248 kW, R 343 bhp. 305 hp was the old engine (German Wikipedia BAC Mono; Briggs Automotive Company).
- `czinger-21c-g1`: 1,250 hp, not PS converted twice (Czinger 21C).
- `delorean-dmc-12-g1`: Brand spelling; last car built 24 December 1982 (DMC DeLorean). scripts/make-names.mjs has no delorean entry and would turn it back into 'Delorean': add delorean: 'DeLorean'.
- `fisker-ocean-g1`: One/Extreme make 564 hp (Fisker Ocean).
- `koenigsegg-ccx-ccxr-g1`: One name; 806 and 1018 are PS, so 795 and 1004 hp (Koenigsegg CCX).
- `koenigsegg-gemera-g1`: Production 2026-present; the 3-cylinder was cancelled in 2024; 2,300 hp (Koenigsegg Gemera). First customer cars reported in 2026.
- `koenigsegg-regera-g1`: Plug-in hybrid (Koenigsegg Regera).
- `ktm-x-bow-g1`: X-Bow GT folded in (KTM X-Bow).
- `ktm-x-bow-gt-xr-g1`: 493 hp from a non-exotic maker is under the 500 hp Supercar tiebreaker; matches the other X-Bow.
- `polestar-1-g1`: Production ended in 2022; Wikipedia classes it as a grand tourer, which the class list puts under Coupe (Polestar 1).
- `polestar-2-g1`: Front-wheel drive until the 2024 model year; 221-469 hp; production 2020-2026 (Polestar 2).
- `polestar-3-g1`: Single motor 220 kW, 2026 Performance 500 kW; old figures were PS (German Wikipedia, Polestar 3).
- `polestar-4-g1`: Production from November 2023 (Polestar 4).
- `polestar-5-g1`: Production 2026; 2025 was the reveal (Polestar 5). Trade press reports deliveries began in Q3 2026.
- `rivian-edv-commercial-van-g1`: Name only; AWD version not produced; single-motor rated 320 hp (Rivian EDV).
- `rivian-r1s-g2`: Second generation launched in 2024 as an early 2025 model (Rivian R1T: IIHS table 'Gen 2 - 2024').
- `rivian-r1t-g2`: Second generation launched in 2024 as an early 2025 model (Rivian R1T: IIHS table 'Gen 2 - 2024').
- `rivian-r2-g1`: Performance model is 656 hp (Rivian R2).
- `spyker-c4-g1`: Built 1920-1926 (Spyker). The photographed car and the Dutch article's lead car are the open Torpedo Cabriolet.
- `spyker-c8-aileron-g1`: Aileron 2009-2016 (Spyker C8).
- `zenvo-st1-g1`: 1104 is PS = 1089 hp (Zenvo ST1).
- `zenvo-ts1-gt-g1`: 823 kW = 1104 hp (Zenvo TS1 GT).
- `zenvo-tsr-s-g1`: TSR family production ended 2025 (Zenvo TS1 GT).
- `koenigsegg-cc8s-g1`: CLAUDE.md names Koenigsegg as Hypercar.
- `koenigsegg-ccr-g1`: CLAUDE.md names Koenigsegg as Hypercar.
- `ariel-atom-g2`: One nameplate across generations (Ariel Atom). RENAME id to ariel-atom-g2.
- `ariel-atom-g3`: One nameplate; absorbs the 3.5 (to 2018). The V8/500 hp was the separate 25-car Atom 500. Max 365 hp is the turbo 3S (Ariel Atom). RENAME id to ariel-atom-g3.
- `ariel-atom-g4`: One nameplate across generations (Ariel Atom). RENAME id to ariel-atom-g4.

**Corrected in cars already live**

- `tesla-model-s-g1`: Production June 2012 - May 2026; dual-motor AWD from 2014; Long Range 670 hp. The P-series and the 1,020 hp Plaid are left out as performance versions (Tesla Model S).
- `rivian-r1s-g1`: Generation 2 replaced it in 2024; 1,025 hp is the Gen 2 quad motor. Gen 1 versions made 533, 665 and 835 hp; the 402 hp version was only planned (Rivian R1S, Rivian R1T). Apply only together with rivian-r1s-g2.
- `rivian-r1t-g1`: Generation 2 replaced it in 2024; 1,025 hp is labelled 'Quad Motor Gen 2' (Rivian R1T). Apply only together with rivian-r1t-g2.
- `rimac-nevera-g1`: Production ended in 2026; the Nevera R (2,107 PS = 2,078 hp) is folded in as it changes no category (Rimac Nevera).

**Still unsure**

- `apollo-gumpert-apollo-g1`: The 789 hp maximum is the 'Race' engine option; Wikipedia lists it as available but does not say it was road legal. manufacturer_still_active left true because the company continues as Apollo Automobil.
- `koenigsegg-cc8s-g1`: Class is Supercar while CLAUDE.md names Koenigsegg as Hypercar. Same for koenigsegg-ccr-g1.
- `koenigsegg-jesko-g1`: Start 2021 kept; Wikipedia says 2020 and first customer cars may be 2022. Same decade.
- `lucid-gravity-g1`: 450 hp minimum unconfirmed: the Wikipedia infobox says 480, apparently copied from the Air.
- `rivian-edv-commercial-van-g1`: The dual-motor version's output is not given on Wikipedia, so only the 320 hp figure is recorded.
- `spyker-c4-g1`: 80 hp not found on Wikipedia, which gives only the 30/40 HP rating. Consider parking it if that is not good enough. car_class Sedan is a poor fit for an open tourer.
- `ariel-nomad-g2`: 300 hp and the 2024 start are not covered by Wikipedia.
- `spyker-c8-spyder-g1`: manufacturer_still_active false on all Spykers: bankrupt 2021, but the brand showed a new car in August 2026.

### Subaru: 38 added, 0 without a photo, 0 dropped

**Corrected before adding**

- `subaru-leone-gl-loyale-g3`: slash name; live.txt already uses Leone
- `subaru-brat-g2`: Subaru_BRAT: second generation 1981-1994 (MY1982 on)
- `subaru-justy-g1`: de_Subaru_Justy: weakest engine 37 kW (50 PS) = 49 hp
- `subaru-wrx-sti-g1`: same nameplate as live 'Subaru WRX STI' (subaru-wrx-sti-g1)
- `subaru-wrx-sti-g2`: same nameplate as live 'Subaru WRX STI' (subaru-wrx-sti-g1)
- `subaru-wrx-sti-g3`: same nameplate as live 'Subaru WRX STI' (subaru-wrx-sti-g1)
- `subaru-impreza-g2`: The Saab 9-2X is its own record.

### Kia: 54 added, 0 without a photo, 1 dropped

**Dropped**

- `kia-elan-g1`: twin of live lotus-elan-g2 (same name Elan, already carries brands Lotus/Kia); its 105 hp also looks wrong

**Corrected before adding**

- `kia-amanti-opirus-g1`: Opirus article: built 2003-2011; 2.7 176PS up to 3.8 284PS
- `kia-borrego-mohave-g1`: Mohave article: production ended 2024
- `kia-cadenza-k7-g1`: Cadenza article PS figures converted to hp
- `kia-cadenza-k7-g2`: 190PS is 187 hp (Cadenza article)
- `kia-ceed-g2`: 201 hp was the GT, a performance version; the 1.6 is 132 PS = 130 hp (Hyundai Gamma engine). The 1.0 three-cylinder was missing (Kia Ceed).
- `kia-ceed-g3`: 201 was Ceed GT 204PS; base top 1.5 T-GDi 160PS; Ceed article: ended 2026
- `kia-ev5-g1`: 230 kW is 308 hp (EV5 article)
- `kia-ev9-g1`: 501 was EV9 GT; ordinary top 283 kW (EV9 article)
- `kia-forte-cerato-g3`: Built from 2012; the 201 hp turbo was the Koup, not the sedan (Kia Forte).
- `kia-forte-cerato-g4`: 201 was Forte GT; base top 2.0 149PS (Forte article)
- `kia-k5-g5`: 290 hp was the GT; base 2.5 is 191 hp (Kia K5). One name with Optima.
- `kia-k8-g1`: V6 300PS is 296 hp (K8 article)
- `kia-k900-k9-g1`: 3.8 290PS is 286 hp (K9 article)
- `kia-k900-k9-g2`: K9 article: 3.3 249PS to 5.0 V8 425PS, ended 2026
- `kia-optima-magentis-g1`: not sold as a Hyundai under this name; K5 article: 1.8 131PS to 2.7 170hp
- `kia-picanto-g1`: Picanto article: launched 2003; 61PS is 60 hp
- `kia-pv5-g1`: 89.4kW motor (=120hp) listed; 120kW version is the 161 max. Kia_PV5
- `kia-rio-g1`: European 1.3 was 75hp before facelift. Kia_Rio
- `kia-rio-g4`: Fourth generation production from 2016. Kia_Rio
- `kia-sedona-carnival-g1`: Slash name; weakest engine is 2.9 diesel 126PS=124hp. Kia_Carnival
- `kia-sedona-carnival-g2`: Slash name; VQ generation launched 2005 as 2006 model. Kia_Carnival
- `kia-sedona-carnival-g3`: Slash name. Kia_Carnival
- `kia-sorento-g4`: 3.5 V6 offered; base 2.5 MPi 180PS=178hp. Kia_Sorento
- `kia-soul-g2`: Second generation production 2013-2019. Kia_Soul
- `kia-spectra-cerato-g1`: First generation of the Cerato/Forte/K3 nameplate; matches first-half naming. Kia_Cerato
- `kia-tasman-g1`: 2.2 diesel offers 6-speed manual. Kia_Tasman
- `kia-carens-g2`: Second generation only, 2006-2013; Rondo is its North American name (Kia Carens).
- `kia-sephia-g1`: Mixed two generations; narrowed to the first, which the photo shows: 1992-1997, 79-122 hp (Kia Sephia).
- `kia-pride-g1`: Sold by Ford and Mazda only under other names (Festiva, 121).

**Still unsure**

- `kia-k5-g5`: Renamed to Optima per one-name-across-generations; it is only ever sold as K5 (keep K5 if preferred)
- `kia-optima-k5-g4`: 245 hp 2.0T kept as an ordinary engine option
- `kia-pride-g1`: No power or year data in facts; 57-73hp unchecked
- `kia-sorento-g2`: Facts top out at 276hp (3.5 V6); record max 290 left unchanged
- `kia-spectra-cerato-g1`: Model name Forte chosen though LD was never sold as Forte; hp 101-138 unchecked
- `kia-venga-g1`: No engine/power data in facts
- `kia-stonic-g1`: hp 83-118 not fully checkable

### HSV and Land Rover: 46 added, 4 without a photo, 0 dropped

**No usable photo, parked**

- `hsv-camaro-g1`: not looked up
- `hsv-silverado-g1`: not looked up
- `hsv-gtsr-w1-g1`: Every photo found is titled GTS-R, a different, less powerful model.
- `hsv-maloo-g1`: Only a rear view of a standard car; the front views have aftermarket wheels.

**Corrected before adding**

- `hsv-avalanche-xuv-g1`: LS1 was 270 kW = 362 hp, not 295. Holden_Special_Vehicles
- `hsv-camaro-g1`: Muscle Car is American only and record country is Australian. Brief class rule
- `hsv-clubsport-g1`: Launched June 1990 (VN); 180-200 kW = 241-268 hp. HSV_ClubSport
- `hsv-clubsport-g2`: VT to Z Series 195-297 kW = 261-398 hp. HSV_ClubSport
- `hsv-clubsport-g3`: E Series began at 307 kW = 412 hp. HSV_ClubSport
- `hsv-clubsport-g4`: Gen-F base and R8 317-340 kW = 425-456 hp; supercharged R8 LSA left out. HSV_ClubSport
- `hsv-coupe-gto-gts-g1`: Slash name; production ran to June 2006; 255-300 kW = 342-402 hp; Coupe 4 was AWD; Australian coupe cannot be Muscle Car. HSV_Coupe
- `hsv-gts-g1`: VP launched at 200 kW = 268 hp. HSV_GTS
- `hsv-gts-g2`: 300 kW = 402 hp. HSV_GTS
- `hsv-gts-g3`: E Series began at 307 kW = 412 hp. HSV_GTS
- `hsv-gtsr-w1-g1`: 474 kW = 636 hp. HSV_GTS
- `hsv-maloo-g1`: VG/VP 180 kW = 241 hp, sold until the 1993 VR. HSV_Maloo
- `hsv-maloo-g2`: VR/VS 185-195 kW = 248-261 hp; VR released 1993. HSV_Maloo
- `hsv-maloo-g3`: VU released March 2001; 255-297 kW = 342-398 hp. HSV_Maloo
- `hsv-maloo-g4`: E Series began at 307 kW = 412 hp. HSV_Maloo
- `hsv-maloo-g5`: Gen-F base/R8 317-340 kW = 425-456 hp; LSA specials left out. HSV_Maloo
- `hsv-senator-g1`: VP launched 1992; 180-215 kW = 241-288 hp. HSV_Senator
- `hsv-senator-g2`: VT to VZ 195-300 kW = 261-402 hp. HSV_Senator
- `hsv-senator-g3`: VE 307-325 kW = 412-436 hp. HSV_Senator
- `hsv-senator-g4`: VFII Senator 400 kW = 536 hp. HSV_Senator
- `hsv-w427-g1`: LS7 rated 375 kW = 503 hp, not 563. Holden_Special_Vehicles
- `land-rover-90-110-defender-g1`: Slash name (live.txt uses Defender); Td5 inline-five was offered. Land_Rover_Defender
- `land-rover-discovery-3-lr3-g3`: Slash name; one model name across generations. Land_Rover_Discovery
- `land-rover-discovery-4-lr4-g4`: Slash name; 190 PS to 375 PS = 187-370 hp. Land_Rover_Discovery
- `land-rover-discovery-sport-g1`: Infobox gives production 2014-2026. Land_Rover_Discovery_Sport
- `land-rover-freelander-2-lr2-g2`: Slash name; production ended October 2014. Land_Rover_Freelander
- `land-rover-range-rover-g2`: P38A production ended 2001. Range_Rover__P38A_
- `land-rover-range-rover-g5`: D250 diesel is 246 bhp. Range_Rover__L460_
- `hsv-group-a-ss-g1`: The SV88 is a different, Calais-based car; this is the 1988 VL Group A, 180 kW = 241 hp (Holden Special Vehicles).
- `hsv-grange-g5`: Mixed five series; narrowed to the WN shown in the photo: 2013-2016, 340 kW = 456 hp (HSV Grange).

**Still unsure**

- `hsv-avalanche-xuv-g1`: Years 2003-2004 left; article says released 2004 and LS1 retained under Z Series
- `hsv-camaro-g1`: Power and years not looked up
- `hsv-silverado-g1`: Data not looked up
- `hsv-clubsport-g3`: Max 436 (325 kW) kept; article lists only up to 317 kW for ClubSport
- `hsv-maloo-g4`: Max 436 (325 kW) kept; article lists up to 317 kW for Maloo
- `hsv-senator-g4`: Min 436 kept; article table gives 400 kW LS3 for 2013 with 570 Nm, looks wrong

### Abarth, Alpine, Ram, Morgan: 42 added, 3 without a photo, 2 dropped

**No usable photo, parked**

- `abarth-fiat-abarth-1000-tc-g1`: only race cars, liveries or numbered cars
- `morgan-plus-4-g2`: not looked up
- `ram-promaster-ev-g1`: both options are distant street scenes

**Dropped**

- `abarth-695-g1`: higher trim of the Abarth 595: same class, body, drive and 101-200 hp band
- `ram-1500-classic-g4`: the same DS truck as ram-1500-g4 sold on to 2024 (Ram Trucks article)

**Corrected before adding**

- `abarth-500-abarth-g1`: make repeated in model name
- `abarth-fiat-131-abarth-rally-g1`: make repeated in model name
- `abarth-fiat-abarth-1000-tc-g1`: make repeated in model name
- `abarth-fiat-abarth-850-tc-g1`: make repeated in model name
- `abarth-grande-punto-abarth-g1`: make repeated in model name
- `abarth-punto-evo-abarth-g1`: make repeated in model name
- `abarth-ritmo-abarth-g1`: make repeated in model name; sold as Strada in UK
- `alpine-a106-g1`: Alpine A106: top engine 59 PS = 58 hp, record said 43
- `alpine-a110-g1`: Alpine A110: production launched June 1963 with 956 cc 51 bhp
- `alpine-a110-g2`: Alpine A110 (2017): 340 hp was the limited A110R Ultime; A110R is 300 hp
- `alpine-a310-g1`: Alpine A310: 95 PS (1976 VG) to 193 PS (V6 Pack GT)
- `alpine-gta-v6-gt-v6-turbo-g1`: name carried variants; Renault Alpine GTA/A610: production from Nov 1984
- `morgan-4-4-g1`: Morgan 4/4: 2006-09 Duratec made 125 bhp
- `morgan-aero-8-g1`: Morgan Aero 8: production from 2000; Series 1 is 282 bhp (286 is PS)
- `morgan-aero-8-g2`: Morgan Aero 8: N62 4.8 is 362 hp (367 is PS)
- `morgan-aero-coupe-supersports-g1`: slash name; 367 is PS (Morgan Aero 8 powertrain list)
- `morgan-plus-8-g2`: N62 4.8 is 362 hp (367 is PS), Morgan Aero 8 powertrain list
- `morgan-plus-four-g4`: same name spelled two ways; one nameplate
- `morgan-plus-six-g1`: Morgan Plus Six: production 2019-2025
- `morgan-roadster-g1`: Morgan Motor Company: 3.0 V6 made 223 bhp (226 PS)
- `ram-1500-g4`: Ram Trucks: DS 1500 2009-2024, sold as 1500 Classic from 2019
- `ram-1500-g5`: Ram 1500 (DT): production 2018-present
- `ram-1500-trx-g5`: Ram 1500 TRX: production from December 2020
- `ram-2500-3500-heavy-duty-g4`: slash name
- `ram-2500-3500-heavy-duty-g5`: slash name
- `abarth-595-g1`: slash name; one model name
- `morgan-3-wheeler-g1`: same name as the 2011 3 Wheeler Narrowed to the V-twin cars, 1910-1939; the four-cylinder F-series is a different model.
- `abarth-595-g2`: Second car called 595; the 695 is its higher trim.
- `alpine-a390-g1`: Production from 2026 (Alpine A390).

**Still unsure**

- `abarth-695-g1`: dropped as a 595 trim; restore if 695 should be its own name
- `ram-1500-g4`: same truck as live dodge-ram-g4 under a different name; kept separate. Start 2009 was badged Dodge Ram
- `morgan-aero-coupe-supersports-g1`: SuperSports may date from 2009-2010; years left
- `ram-1500-trx-g5`: class Off-Road left as is; Pickup Truck may be intended
- `ram-2500-3500-heavy-duty-g4`: facts give no power figures; 350-410 left
- `morgan-3-wheeler-g2`: article production 2012-2021 (record 2011); power 80-82 not confirmed

### TVR, Hennessey, Pagani, Saleen: 29 added, 11 without a photo, 6 dropped

**No usable photo, parked**

- `hennessey-goliath-6x6-g1`: not looked up
- `hennessey-velociraptor-6x6-g1`: not looked up
- `hennessey-velociraptor-g2`: not looked up
- `hennessey-velociraptor-g3`: not looked up
- `saleen-s331-sportruck-g1`: not looked up
- `hennessey-velociraptor-g1`: no option shows a 2012-2014 VelociRaptor
- `saleen-s1-g1`: both options show a race livery
- `saleen-s351-g1`: only convertibles or a flame-painted car
- `hennessey-exorcist-g1`: Only photo has the bonnet open and a tent pole across the car.
- `saleen-saleen-mustang-g1`: A person stands in front of the car.
- `saleen-s302-g1`: Photo only says Saleen Mustang, not S302, and the power figure has no source.

**Dropped**

- `hennessey-venom-f5-revolution-g1`: track-pack version of the Venom F5: same class, body, drive and power band
- `pagani-huayra-r-g1`: track-only
- `pagani-huayra-bc-g1`: minor version of the Huayra in live.txt: same class, body, drive and 701-800 band
- `pagani-huayra-roadster-bc-g1`: minor version of the Huayra Roadster: 802PS stays in 701-800
- `pagani-codalunga-g1`: Huayra version with same class, body, drive and 801-900 band as the Imola
- `pagani-zonda-cinque-r-g1`: minor version of the Zonda F (601-700); the R half is track-only

**Corrected before adding**

- `hennessey-venom-f5-g1`: Hennessey_Venom_F5: production 2020-present
- `pagani-imola-g1`: Pagani_Huayra: Imola is 838PS = 827 hp
- `pagani-utopia-g1`: Pagani_Utopia: production 2022-present
- `pagani-zonda-c12-s-g1`: one model name; Pagani_Zonda: lowest C12 output is 408PS = 402 hp
- `saleen-s281-g1`: Saleen_S281: the 1996 car was naturally aspirated at 220 hp
- `saleen-saleen-mustang-g1`: make was doubled in the model name
- `tvr-350i-390se-450se-g1`: slash name: one name plus aliases; TVR_350i: 197 hp
- `tvr-cerbera-g1`: TVR_Cerbera: production 1996-2006
- `tvr-chimaera-g1`: TVR_Chimaera: production 1992-2003
- `tvr-m-series-g1`: the cars were sold as 1600M, 2500M and 3000M (TVR_M_series engines)
- `tvr-s-series-g1`: TVR_S_series: 3.9 V8S is 250 bhp
- `tvr-tasmin-280i-g1`: slash name; TVR_Tasmin: the Tasmin 200 had a 101 bhp inline-four
- `saleen-s7-g2`: engine does not belong in the model name
- `tvr-tuscan-g2`: engine does not belong in the model name; same name as the 1967 Tuscan

**Still unsure**

- `pagani-imola-g1`: only about 5 built; keep or drop as a very limited Huayra version
- `hennessey-venom-gt-g1`: 1451 hp top figure belongs to the 2016 Spyder, but body is Coupe
- `saleen-s1-g1`: facts give 2018 and record 2019-2020; unclear whether customer cars were delivered
- `saleen-s302-g2`: no power line for the S302 in facts
- `saleen-s281-g2`: facts infobox gives 320 hp minimum across both generations; 335 kept
- `tvr-350i-390se-450se-g1`: 450SE maximum power not found
- `tvr-t350-g1`: 400 hp maximum not confirmed in facts

### Pontiac, Oldsmobile, Studebaker, Saturn, Hummer (split by generation): 169 added, 5 without a photo, 2 dropped

**No usable photo, parked**

- `pontiac-tempest-g2`: Only two-door cars, convertibles or wagons found in two searches; the record is a sedan.
- `pontiac-tempest-g3`: Only two-door cars, convertibles or wagons found in two searches; the record is a sedan.
- `pontiac-bonneville-g5`: Only two-door cars, convertibles or wagons found in two searches; the record is a sedan.
- `pontiac-bonneville-g7`: Only two-door cars, convertibles or wagons found in two searches; the record is a sedan.
- `studebaker-land-cruiser-g3`: No 1953-54 Land Cruiser on Commons in two searches; the hits are Champions.

**Dropped**

- `saturn-astra-g1`: Same car and name as opel-astra-g3 (batch j), which lists Saturn in its brands. Dropped on the team lead's decision.
- `studebaker-land-cruiser-g1`: Prewar Land Cruiser (1934-42): Wikipedia gives no power figure, so it cannot be sourced. The 1947-52 and 1953-54 cars are the new records studebaker-land-cruiser-g2 and -g3.

**Corrected before adding**

- `oldsmobile-88-delta-88-g1`: Narrowed to one generation (1949-1953); later ones are separate records. Wikipedia: Oldsmobile 88; Oldsmobile V8 engine; de: Oldsmobile 88
- `oldsmobile-98-ninety-eight-g1`: Narrowed to one generation (1941-1941); later ones are separate records. Wikipedia: Oldsmobile 98; Oldsmobile V8 engine; de: Oldsmobile 98
- `oldsmobile-442-g1`: Narrowed to one generation (1964-1967); later ones are separate records. Wikipedia: Oldsmobile 442; Oldsmobile V8 engine; Oldsmobile Cutlass
- `oldsmobile-bravada-g3`: Article states the Bravada was not offered with the 5.3 V8; only the 270 hp 4.2 inline-6. Wikipedia: Oldsmobile Bravada
- `oldsmobile-custom-cruiser-g1`: Narrowed to one generation (1971-1976); later ones are separate records. Wikipedia: Oldsmobile Custom Cruiser
- `oldsmobile-cutlass-calais-calais-g1`: Two names in one field. Wikipedia: Oldsmobile Cutlass Calais
- `oldsmobile-starfire-g1`: The 1954-57 Starfire was a trim of the 98 (convertible); Wikipedia's first-generation Starfire model is 1961-66, 330 hp in 1961 to 375 hp. Wikipedia: Oldsmobile Starfire
- `pontiac-astre-g1`: Launched in Canada for 1973, US 1975; global launch counts. Wikipedia: Pontiac Astre
- `pontiac-bonneville-g1`: Narrowed to one generation (1958-1958); later ones are separate records. Wikipedia: Pontiac Bonneville; Pontiac V8 engine; Pontiac Star Chief
- `pontiac-catalina-g1`: Narrowed to one generation (1959-1960); later ones are separate records. Wikipedia: Pontiac Catalina; Pontiac V8 engine
- `pontiac-grand-prix-g3`: 1969 428 HO was 390 hp. Wikipedia: Pontiac Grand Prix
- `pontiac-grand-am-g3`: 2.5 I4 was 90 hp in 1985-86. Wikipedia: Pontiac Grand Am
- `pontiac-grand-am-g4`: Quad 4 HO was 180 hp in 1992. Wikipedia: Pontiac Grand Am
- `pontiac-montana-sv6-g2`: Same model line as Montana g1; all-wheel drive was optional. Wikipedia: Pontiac Montana
- `saturn-s-series-sl-sc-sw-g1`: Several names in one field. Wikipedia: Saturn S-Series
- `saturn-s-series-sl-sc-sw-g2`: Narrowed to one generation (1996-1999); later ones are separate records. Wikipedia: Saturn S-Series
- `saturn-sky-g1`: Base 2.4 is 177 hp, not 173. The 260 hp turbo Red Line is a performance version, kept out the same way the live Solstice leaves out the GXP. Wikipedia: Pontiac Solstice
- `studebaker-champ-pickup-g1`: Body style was in the name. Wikipedia: Studebaker Champ
- `studebaker-president-g1`: Narrowed to one generation (1926-1933); later ones are separate records. Wikipedia: Studebaker President
- `studebaker-starlight-starliner-coupe-g1`: Two names plus a body style in the name; Starliner is the hardtop, Starlight the pillared coupe of the same car. Wikipedia: Studebaker Starlight
- `oldsmobile-omega-g1`: Narrowed to one generation (1973-1974); later ones are separate records. Wikipedia: Oldsmobile Omega; Chevrolet Citation (same X-body engines); de: Oldsmobile Omega
- `pontiac-phoenix-g1`: Narrowed to one generation (1977-1979); later ones are separate records. Wikipedia: Pontiac Phoenix; Iron Duke engine; Chevrolet Citation (same X-body engines)
- `oldsmobile-f-85-g1`: Narrowed to one generation (1961-1963); later ones are separate records. Wikipedia: Oldsmobile Cutlass; de: Oldsmobile F-85
- `oldsmobile-vista-cruiser-g1`: Narrowed to one generation (1964-1967); later ones are separate records. Wikipedia: Oldsmobile Vista Cruiser; de: Oldsmobile Vista Cruiser
- `pontiac-chieftain-g1`: Narrowed to one generation (1949-1954); later ones are separate records. Wikipedia: Pontiac Chieftain
- `pontiac-star-chief-g1`: Narrowed to one generation (1954-1954); later ones are separate records. Wikipedia: Pontiac Star Chief; de: Pontiac Star Chief
- `pontiac-tempest-g1`: Narrowed to one generation (1961-1963); later ones are separate records. Wikipedia: Pontiac Tempest; Chevrolet Turbo-Thrift engine
- `pontiac-trans-sport-g1`: Narrowed to one generation (1990-1996); later ones are separate records. Wikipedia: Pontiac Trans Sport
- `studebaker-champion-g1`: Narrowed to one generation (1939-1941); later ones are separate records. Wikipedia: Studebaker Champion
- `studebaker-commander-g1`: Narrowed to one generation (1927-1935); later ones are separate records. Wikipedia: Studebaker Commander; Studebaker Power Hawk; Studebaker E-series truck; Studebaker Lark
- `studebaker-lark-g1`: Narrowed to one generation (1959-1961); later ones are separate records. Wikipedia: Studebaker Lark; Studebaker Silver Hawk
- `pontiac-lemans-g1`: Narrowed to one generation (1961-1963); later ones are separate records. Wikipedia: Pontiac LeMans; Pontiac Tempest; Pontiac V8 engine
- `saturn-vue-g2`: Brands limited to Saturn on the team lead's decision; the Opel Antara and Chevrolet Captiva Sport are separate cars.
- `pontiac-ventura-g1`: Iron Duke four was offered at the end of the run. Wikipedia: Pontiac Ventura

**Corrected in cars already live**

- `pontiac-firebird-g2`: Buick V6 was the base engine 1977-81; the inline-6 fell to 100 hp net in 1973-76. Wikipedia: Pontiac Firebird
- `pontiac-firebird-g3`: The 2.5 I4 was 88 hp in 1985. Wikipedia: Pontiac Firebird
- `pontiac-g6-g1`: Listed only the 200 hp V6. Also sold with a 2.4 four (164-169 hp), V6s up to 252 hp, and a six-speed manual. Wikipedia: Pontiac G6
- `pontiac-grand-prix-g1`: 421 HO Tri-Power was 370 hp in 1963-64. Wikipedia: Pontiac Grand Prix
- `pontiac-gto-g1`: Tri-Power was 360 hp from 1965; the 1967 economy two-barrel engine was 265 hp. Wikipedia: Pontiac GTO
- `pontiac-vibe-g1`: The GT was rated 180 hp until 2005. Wikipedia: Pontiac Vibe

**Still unsure**

- `pontiac-ventura-g1`: One generation in Wikipedia (1971-77), so not split. Its lowest power stays 100 hp: Wikipedia gives no figure for the 1977 four. The 1960-70 Ventura was a Catalina trim.
- `oldsmobile-cutlass-g1`: 215 hp max is the turbo Jetfire, not the ordinary Cutlass (185 hp).
- `oldsmobile-starfire-g2`: Weakest photo: titled "Oldsmobile Starfire?" by its photographer, and part of the grille is missing. The nose matches the 1975 car; the clearer Starfire photos on Commons are too small.
- `pontiac-grand-prix-g8`: 303 hp V8 belongs only to the GXP performance trim; left in as an engine option.
- `saturn-ion-g1`: 205 hp belongs only to the supercharged Red Line; left in.
- `pontiac-t1000-g1`: No usable T1000/1000 photo on Commons; the pick is a 1986 Pontiac Acadian, the Canadian-market name for the same car.
- `studebaker-champ-pickup-g1`: 180 hp max is probably low: the 289 V8 was offered but the article gives no output.
- `pontiac-grand-am-g2`: 180 hp max not confirmed; the article's highest is 170.
- `studebaker-commander-g1`: Only one power figure is given (75 hp, 1928); the eight added in 1929 has none, so the range may be too narrow. 1937-42 skipped: no power figure.
- `studebaker-commander-g3`: 120 hp for the V8 comes from the old Land Cruiser record (same engine), not Wikipedia; 102 hp is Wikipedia's figure for the same six in 1955 trucks, and earlier ones may have been under 100.
- `studebaker-land-cruiser-g2`: Same power sources as studebaker-commander-g3.
- `studebaker-land-cruiser-g3`: 127 hp (1954) is from Wikipedia; 120 is carried over from the old record.
- `studebaker-champion-g1`: 1942-46 generation skipped: no power figure in Wikipedia.
- `studebaker-president-g1`: The 1926-27 six has no power figure in Wikipedia. 1934-40 and 1941-42 skipped for the same reason.
- `oldsmobile-omega-g2`: The optional 350 V8 has no power figure in Wikipedia; it would still fall in the 101-200 band.
- `pontiac-star-chief-g5`: A 405 hp Super Duty was listed in 1962 but 'probably never ordered', so left out.
- `pontiac-bonneville-g6`: A 425 hp Super Duty was listed for 1963; left out as a racing option.
- `studebaker-lark-g2`: 289 hp is the supercharged R2 option; the figure is from the old record, the engine from Wikipedia.
- `pontiac-gto-g5`: This is really the fourth GTO, but the live 2004-06 car already has pontiac-gto-g4 and saved boards store that id, so this one takes the next free number.
- `studebaker-champion-g5`: Wikipedia also lists a 210 hp V8 for this car. Left out: the V8 sedans of these years were sold as Commander and President.
- `oldsmobile-f-85-g3`: Set to Coupe: these years sold mainly as a two-door; a four-door was also offered early on.

## Parked cars: photo search, 2026-12-23

Ten of the 35 parked cars found a correct photo (3,782 cars live, 25 still parked). Found through Commons categories; text search was refusing most requests.

**Facts changed on the way in**

- `spyker-c4-g1`: 70-72 hp, was an unsourced 80. Louwman Museum (70), Motor Sport June 1995 (72).
- `abarth-fiat-abarth-1000-tc-g1`: starts 1962, not 1961 (that was the 850 TC); 60-66 hp, was 60-85. Stellantis Heritage gives 60.
- `morgan-plus-4-g2`: top figure 138 hp (Rover M16), was 136.
- `saleen-s302-g1`: 2011-2014 and 440-625 hp, was 2010-2014 and 450-730. 440 is from GTspirit, April 2011; 625 is inferred from Top Speed calling the 2015 car's 650 hp a 25 hp gain.

**Photo notes**

- `abarth-fiat-abarth-1000-tc-g1`: cropped to the left of two cars; it is the 1970 one.
- `pontiac-bonneville-g5`, `pontiac-bonneville-g7`: four-door hardtops.

**Still parked (25)**

- Nothing on Commons: `hennessey-goliath-6x6-g1`, `hennessey-velociraptor-6x6-g1`, `hennessey-velociraptor-g1`, `-g2`, `-g3`, `hsv-camaro-g1`, `hsv-gtsr-w1-g1`, `hsv-silverado-g1`, `saleen-s331-sportruck-g1` (the one Saleen F-150 is a 2021+ truck), `mosler-intruder-g1`, `maybach-w3-g1`, `brabus-rocket-1000-g1`, `brabus-e-v12-g2` (only the later W211/W212 cars), `ultima-mk1mk3-g1` (only the later Sport).
- `brabus-e-v12-g1`: the W124 photos are the 6.5 V8, not the V12.
- `brabus-sv12-s-g1`: a Brabus W220 exists, but nothing says it is the SV12 S.
- `mclaren-625c-g1`: only 650S photos.
- `ariel-atom-1-g1`: no photo identifiable as the first series.
- `ram-promaster-ev-g1`: only the petrol van.
- `saleen-s1-g1`: only a race-liveried car. `saleen-s351-g1`: only convertibles, or coupes not named as S351.
- `hennessey-exorcist-g1`: bonnet open and a tent pole across the car in both photos. Its years are also wrong: launched 2017, final edition announced October 2023.
- `pontiac-tempest-g3`, `lincoln-continental-g6`: only two-doors. `datsun-810-g1`: only a wagon.

## Power ranges against the import, 2027-01-01

139 cars had a narrower power range than the import. 99 have a note above, and
nearly all of those are performance versions left off on purpose. **Read those
notes before widening a car**: a batch that day put AMG and V12 engines back on
eight of them and had to be reversed.

Of the 40 with no note, 18 were corrected (Wikipedia, or a manufacturer or spec
source where it was silent), as were the S-Type g2 and Optima g3, whose notes
were about other things. The rest stay as they are: performance versions
(Caliber SRT-4, HHR SS, Taurus SHO, G8/Solstice/Torrent GXP, F430 Scuderia, Juke
and Patrol Nismo, XKR, Agera R/RS) or figures not confirmed (Maverick 82 hp,
Bronco 205 hp, Maxima diesel 80 hp, Impreza 89 hp, first RAV4 178 hp).

Also checked: the Oldsmobile Bravada g3 and
Isuzu i-Series never had a V8.

## Regular cars trimmed, 2027-01-01

Each of these carried the power or engine of a performance version that has its
own entry. `versionClash` in `scripts/lib/versions.mjs` now fails the tests if
that happens again; allowed matches are in `data/curation/shared-power.json`.

| Car | Top power | Removed |
|---|---|---|
| Volkswagen Golf 1974–1983 | 110 → 78 hp | 101-200 hp |
| Volkswagen Golf 1983–1992 | 207 → 100 hp | 101-200 hp, 201-300 hp, 1.8 G60 Supercharged |
| Volkswagen Golf 2003–2009 | 227 → 170 hp | 201-300 hp |
| Volkswagen Golf 2008–2013 | 232 → 170 hp | 201-300 hp |
| Volkswagen Golf 2012–2020 | 306 → 202 hp | 301-400 hp |
| Alfa Romeo Giulia 2016–now | 533 → 276 hp | 301-400 hp, 401-500 hp, 501-600 hp, V6 |
| Ford Taurus 1992–1995 | 220 → 140 hp | 201-300 hp, 3.2 SHO V6, Manual |
| Ford Taurus 1996–1999 | 235 → 200 hp | 201-300 hp, 3.4 SHO V8, V8 |
| Ford Taurus 2010–2019 | 365 → 288 hp | 301-400 hp, 3.5 EcoBoost SHO |
| Ford Fiesta 2008–2017 | 197 → 138 hp | no clue changes |
| Peugeot 205 1983–1998 | 128 → 101 hp | no clue changes |
| Renault Clio 1990–1998 | 148 → 135 hp | 2.0 Williams |
| Ford Bronco 2021–now | 418 → 330 hp | 401-500 hp |
| Porsche 911 1974–1989 | 228 → 228 hp | 3.3 Turbo (930) Flat-6 |
| Porsche Boxster 2012–2016 | 370 → 325 hp | 3.8 Spyder Flat-6 |
| Porsche Cayman 2013–2016 | 380 → 335 hp | 3.8 GT4 Flat-6 |

Still open: the 2017–23 Fiesta keeps the ST 1.5 because that ST has no entry of
its own yet. Hellcat, GT500, ZL1, Trackhawk, EV6 GT and Escalade-V have none either.

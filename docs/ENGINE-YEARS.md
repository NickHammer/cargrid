# Engine years

## The problem

A car's record lists its engines and its years, but not which engine was sold
when. So a square such as 4 cylinders × 2000s accepted the Chevrolet Express,
whose only 4-cylinder was sold from 2017 to 2022.

## How the fix works

Each engine in `data/cars.json` (`powertrains`) can have `start` and `end` years.
`end: null` means it is still on sale. It can also have `layout`, `fuel` and
`hp: [lowest, highest]`, which tie it to those clues.

When a square pairs a decade with an engine clue (cylinders, layout, size, turbo,
fuel or horsepower), **one single engine must match the clue and have been sold in
that decade**. The rule is `answersSquare` in `src/lib/parameters.mjs`. The game,
the board generator and the checks all use it, so never pair two `MATCH` calls.

The car is only refused when the data proves it:

- An engine without years still counts for every decade of the car.
- An engine that does not record the clue (no `hp`, no `fuel`) also still counts.
  To rule out a power band, every engine of the car needs `hp`.
- If none of the listed engines fits the clue, our list is incomplete and the car
  still counts.

**The danger is an engine we never listed.** Many cars list only four or five
typical engines. If a V8 is dated to 2003 but the car had another V8 in the 1990s
that is not in our list, a right answer becomes wrong. Add the missing engine, or
leave the years off.

## How to use the tracker

`docs/engine-years.csv` has one row per car and engine, soonest board first.
`docs/engine-decade-candidates.csv` is the original list it was built from.

| Status | Meaning |
|---|---|
| to check | Nobody has looked yet |
| fixed | Years added, and they stop a wrong answer |
| confirmed | Years added and sourced; no answer changes |
| no change needed | Source read; this engine does not cause a wrong answer, so it has no years |
| can't confirm | No source with years. The game still accepts it, as before |

1. `node scripts/engine-years.mjs next 50` lists the next 50 cars.
2. Find each car's engine table. Every year needs a source link. Do not guess: use
   `can't confirm` and move on.
3. Write the batch as JSON (the format is at the top of the script) and run
   `node scripts/engine-years.mjs apply batch.json`. It updates `cars.json`, the
   tracker and the count below, and prints every answer each car loses.
   **Check each loss against the source.**
4. Run `npm run lint`, `npm run data:test`, `npm run data:validate:cars`,
   `npm run data:validate:grids` and `npm run build`. If a future board has too few
   answers, replace that date only. Never change today's or a past board.
5. Commit locally.

Edit the years through the script, not in the CSV. A test fails if the two differ.

## New cars

A new car with more than one engine needs years for every engine and a source in
the tracker before it goes live. `data/curation/engine-years-legacy.json` lists the
cars that were in the game before this rule. Never add to it.

## Progress

<!-- progress -->
| Status | Cars | Engines |
|---|---|---|
| fixed | 266 | 440 |
| confirmed | 1012 | 3390 |
| no change needed | 203 | 612 |
| can't confirm | 404 | 1028 |
| to check | 251 | 763 |

1446 of 1697 cars done. A car can have engines in more than one row of this table.
<!-- /progress -->

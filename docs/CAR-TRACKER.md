# Car tracker

Two lists compare the whole catalog with Wikipedia. Every row has a source link.

1. **`docs/missing-generations.csv`** comes first: generations Wikipedia describes
   that we do not have. Best-known models are at the top.
2. **`docs/car-tracker.csv`** has one row per car and one column per field: years,
   bodies, drivetrain, engine position, engine layouts, fuel, transmission, power and
   engine years. Engine years have their own list, `docs/engine-years.csv`
   (see `ENGINE-YEARS.md`).

## Reading them

- **matches**: the fact box says the same. Years may be one apart, because sources
  mix production years and model years.
- **differs**: a person has to look. It is not proof that we are wrong. A fact box
  lists the whole range, so it includes AMG and SS engines we leave out on purpose,
  and sometimes covers several generations.
- **no data**: the fact box does not say, or no fact box matches the car's years.

Missing generations use `to check`, `numbering only` (our numbers skip one, often
because a fast version is numbered after the regular car) and `not on sale yet`.
Change `status` to `added` or `skip` when one is settled. Before adding one, read
`same maker and years`: it lists cars we already have that may be the same car under
another name.

Class, brand, country and price are not compared: the first is our own choice and
fact boxes do not state the others reliably.

## Sources, in order

1. English Wikipedia, read by the script.
2. German and French Wikipedia, which often give exact months for each engine.
3. A web search for the rest, mostly niche and performance cars.

**autoevolution cannot be read by Claude.** The site blocks it in `robots.txt` and
answers 403. Do not work around that. A person can open the page and add the link.

## Using it

```bash
node scripts/car-tracker.mjs fetch   # save new Wikipedia pages, then rebuild
node scripts/car-tracker.mjs         # rebuild from the saved pages, in seconds
```

It never changes `cars.json`. What you type in `status`, `reviewed` and `notes` is
kept. If the wrong article is used, correct it in `data/curation/wiki-titles.json`.

## Progress

<!-- progress -->
- **43 generations to check**, in 31 models. 39 more models only skip a number.
- **3947 cars**, 3947 with a source link, 3188 matched to a dated fact box.

| Field | Matches | Differs | No data |
|---|---|---|---|
| start year | 3057 | 131 | 759 |
| end year | 2763 | 425 | 759 |
| body | 2310 | 110 | 1527 |
| other bodies | 1898 | 522 | 1527 |
| drivetrain | 1921 | 93 | 1933 |
| engine position | 1812 | 4 | 2131 |
| engine layouts | 2564 | 247 | 1136 |
| fuel | 1011 | 522 | 2414 |
| transmission | 2511 | 203 | 1233 |
| power | 62 | 28 | 3857 |
<!-- /progress -->

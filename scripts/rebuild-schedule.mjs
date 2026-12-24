/**
 * Rebuilds the schedule from a date onward and keeps every earlier grid exactly.
 *
 *   node scripts/rebuild-schedule.mjs 2027-01-06
 *
 * Pick a date safely AFTER the next deploy, not tomorrow: until dev is merged,
 * the live site keeps serving the old schedule, so any date rebuilt here that
 * passes before the merge changes a board people have already played. On
 * 2026-12-22 that had happened to 47 dates.
 */
import fs from "fs";
import { execFileSync as x } from "child_process";
const F = "data/grids.json",
  from = process.argv[2];
const old = JSON.parse(fs.readFileSync(F, "utf8")),
  keep = old.grids.filter((g) => g.date < from),
  end = old.grids.at(-1).date;
const days = (Date.parse(end) - Date.parse(from)) / 864e5 + 1;
process.stdout.write(
  x("node", [
    "scripts/generate-grids.mjs",
    "--from",
    from,
    "--days",
    "" + days,
    "--force",
  ])
    .toString()
    .split("\n")
    .slice(-14)
    .join("\n"),
);
const n = JSON.parse(fs.readFileSync(F, "utf8"));
n.grids = [...keep, ...n.grids];
fs.writeFileSync(F, JSON.stringify(n, null, 2) + "\n");
const b = JSON.parse(fs.readFileSync(F, "utf8")).grids;
console.log(
  "kept",
  keep.length,
  "identical",
  JSON.stringify(b.slice(0, keep.length)) === JSON.stringify(keep),
  "total",
  b.length,
  "end",
  b.at(-1).date,
);

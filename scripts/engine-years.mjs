/**
 * The engine-year tracker: docs/engine-years.csv. Read docs/ENGINE-YEARS.md first.
 *
 *   node scripts/engine-years.mjs next 50        # the next cars to check, soonest board first
 *   node scripts/engine-years.mjs apply b.json   # write a batch to cars.json and the tracker
 *   node scripts/engine-years.mjs sync           # refresh dates and the progress count
 *
 * b.json: { "<car id>": { "src": "https://...", "status"?: "can't confirm", "note"?: "...",
 *   "engines": { "<engine name>": [2015, 2019] | [2015, null] | { ...powertrain fields } },
 *   "add": [ { ...powertrain with start and end } ] } }
 * `apply` prints every clue and decade the car stops answering. Check each one
 * against the source: an engine missing from our list makes a right answer wrong.
 */
import fs from "node:fs";
import { validateCar } from "./lib/curation.mjs";
import { answersSquare, engineMatches, ENGINE_TYPES, MATCH, PAUSED_TYPES, VALUES } from "./grid-params.mjs";

const CARS = "data/cars.json", TRACKER = "docs/engine-years.csv", DOC = "docs/ENGINE-YEARS.md";
const HEAD = ["car", "engine", "start year", "end year", "source link", "status", "next board date affected", "notes"];
const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const now = new Date();
const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-");

export function parseCsv(text) {
  const rows = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i], row = rows.at(-1);
    if (quoted) {
      if (ch !== '"') row[row.length - 1] += ch;
      else if (text[i + 1] === '"') row[row.length - 1] += text[++i];
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") row.push("");
    else if (ch === "\n") rows.push([""]);
    else if (ch !== "\r") row[row.length - 1] += ch;
  }
  const [head, ...body] = rows.filter((r) => r.length > 1);
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}
const cell = (v) => (/[",\n]/.test(v ?? "") ? `"${v.replaceAll('"', '""')}"` : (v ?? ""));
const key = (r) => `${r.car}|${r.engine}`;

// Upcoming squares that cross a decade with an engine clue, soonest first.
const squares = read("data/grids.json").grids.filter((g) => g.date > today).sort((a, b) => a.date.localeCompare(b.date))
  .flatMap((g) => g.rows.flatMap((a) => g.columns.map((b) => ({ date: g.date, a, b }))))
  .flatMap(({ date, a, b }) => (a.type === "decade" && ENGINE_TYPES.has(b.type) ? [{ date, decade: a, clue: b }] : b.type === "decade" && ENGINE_TYPES.has(a.type) ? [{ date, decade: b, clue: a }] : []));

/** Open row: next board the engine could be wrong on. Dated row: next board its years change. */
function nextBoard(car, engine, open) {
  return squares.find(({ decade, clue }) =>
    MATCH.decade(car, decade.value) && MATCH[clue.type](car, clue.value) && engineMatches(engine, clue.type, clue.value) !== false &&
    (open || !answersSquare(car, decade, clue)))?.date ?? "";
}

/** Every clue and decade this car answers, for showing what a batch takes away. */
function answers(car) {
  const out = new Set();
  for (const type of ENGINE_TYPES) if (!PAUSED_TYPES.has(type)) for (const value of VALUES[type](car)) for (const d of car.decades)
    if (answersSquare(car, { type, value }, { type: "decade", value: d })) out.add(`${value} x ${d}`);
  return out;
}

function save(cars, rows) {
  const byId = new Map(cars.map((c) => [c.id, c]));
  const kept = [];
  for (const r of rows) {
    const car = byId.get(r.car);
    if (!car) continue;
    const engine = car.powertrains?.find((p) => p.name === r.engine);
    if (!engine && r.engine !== "(none listed)") continue;
    const p = engine ?? { name: r.engine };
    r["start year"] = p.start === undefined ? "" : String(p.start);
    r["end year"] = p.start === undefined ? "" : p.end === null ? "now" : String(p.end);
    r["next board date affected"] = r.status === "no change needed" ? "" : nextBoard(car, p, p.start === undefined);
    kept.push(r);
  }
  const first = new Map();
  for (const r of kept) if (r["next board date affected"] && (first.get(r.car) ?? "9") > r["next board date affected"]) first.set(r.car, r["next board date affected"]);
  const open = new Set(kept.filter((r) => r.status === "to check").map((r) => r.car));
  kept.sort((a, b) => open.has(a.car) - open.has(b.car) || (first.get(a.car) ?? "9").localeCompare(first.get(b.car) ?? "9") || a.car.localeCompare(b.car));
  fs.writeFileSync(TRACKER, [HEAD, ...kept.map((r) => HEAD.map((h) => r[h]))].map((r) => r.map(cell).join(",")).join("\n") + "\n");
  if (fs.existsSync(DOC)) {
    const count = (s) => kept.filter((r) => r.status === s);
    const lines = ["| Status | Cars | Engines |", "|---|---|---|", ...["fixed", "confirmed", "no change needed", "can't confirm", "to check"].map((s) => `| ${s} | ${new Set(count(s).map((r) => r.car)).size} | ${count(s).length} |`),
      "", `${new Set(kept.map((r) => r.car)).size - open.size} of ${new Set(kept.map((r) => r.car)).size} cars done. A car can have engines in more than one row of this table.`];
    fs.writeFileSync(DOC, fs.readFileSync(DOC, "utf8").replace(/(<!-- progress -->\n)[\s\S]*?(<!-- \/progress -->)/, `$1${lines.join("\n")}\n$2`));
  }
  return { kept, open };
}

function main([command, arg]) {
  const cars = read(CARS), byId = new Map(cars.map((c) => [c.id, c]));
  const rows = fs.existsSync(TRACKER) ? parseCsv(fs.readFileSync(TRACKER, "utf8")) : [];
  if (command === "seed") {
    // First run only: one row per engine of every car in the original candidate list.
    const have = new Set(rows.map(key));
    for (const { id } of parseCsv(fs.readFileSync(arg, "utf8")))
      for (const p of byId.get(id)?.powertrains ?? [{ name: "(none listed)" }]) if (byId.has(id) && !have.has(`${id}|${p.name}`)) rows.push({ car: id, engine: p.name, status: "to check", notes: "" });
  } else if (command === "next") {
    const ids = [...new Set(rows.filter((r) => r.status === "to check").map((r) => r.car))].slice(0, Number(arg) || 50);
    for (const id of ids) {
      const c = byId.get(id);
      console.log(`${id} | ${c.production_start}-${c.production_end ?? "now"} | ${c.power_output_hp_min}-${c.power_output_hp_max} hp | ${c.engine_layouts.join("/")} | ${c.fuel_type.join("/")} | ${(c.powertrains ?? []).map((p) => p.name).join("; ")}`);
    }
    return;
  } else if (command === "apply") {
    for (const [id, entry] of Object.entries(read(arg))) {
      const car = byId.get(id);
      if (!car) throw new Error(`no car ${id}`);
      const before = answers(car), dated = new Set();
      for (const [name, v] of Object.entries(entry.engines ?? {})) {
        const p = car.powertrains.find((p) => p.name === name);
        if (!p) throw new Error(`${id} has no engine "${name}"`);
        Object.assign(p, Array.isArray(v) ? { start: v[0], end: v[1] } : v);
        dated.add(name);
      }
      for (const p of entry.add ?? []) { (car.powertrains ??= []).push(p); dated.add(p.name); }
      const problems = validateCar(car);
      if (problems.length) throw new Error(`${id}: ${problems.join("; ")}`);
      const after = answers(car), lost = [...before].filter((x) => !after.has(x));
      for (const p of car.powertrains ?? [{ name: "(none listed)" }]) {
        let row = rows.find((r) => r.car === id && r.engine === p.name);
        if (!row) rows.push((row = { car: id, engine: p.name }));
        const hasYears = p.start !== undefined;
        if (hasYears && !entry.src) throw new Error(`${id}: years need a source`);
        // "fixed" when these years take away a wrong answer, "confirmed" when they change nothing.
        const changes = lost.some((x) => { const [value] = x.split(" x "); return [...ENGINE_TYPES].some((t) => !PAUSED_TYPES.has(t) && VALUES[t](car).includes(value) && engineMatches(p, t, value)); });
        Object.assign(row, { "source link": entry.src ?? "", notes: entry.note ?? row.notes ?? "", status: !hasYears ? (entry.status ?? (dated.size ? "no change needed" : "can't confirm")) : changes || entry.status === "fixed" ? "fixed" : "confirmed" });
      }
      console.log(`${id}: ${lost.length ? "no longer " + lost.join(", ") : "nothing changes"}`);
    }
    fs.writeFileSync(CARS, JSON.stringify(cars, null, 2));
  } else if (command !== "sync") throw new Error("use next, apply or sync");
  const { kept, open } = save(cars, rows);
  console.log(`${kept.length} rows, ${open.size} cars still to check`);
}

if (process.argv[1]?.endsWith("engine-years.mjs")) main(process.argv.slice(2));

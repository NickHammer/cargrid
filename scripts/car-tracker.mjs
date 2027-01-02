/**
 * Compares every car with Wikipedia and writes two lists. Read docs/CAR-TRACKER.md.
 *
 *   node scripts/car-tracker.mjs fetch   # save the Wikipedia pages (only the new ones)
 *   node scripts/car-tracker.mjs         # rebuild both lists from the saved pages
 *
 * docs/missing-generations.csv  generations Wikipedia describes that we do not have
 * docs/car-tracker.csv          one row per car, one column per field
 *
 * It never edits cars.json. "differs" means a person has to look: a fact box covers
 * the whole range, so it also lists engines and bodies we leave out on purpose.
 * Anything typed in the "reviewed" and "notes" columns is kept when it is rebuilt.
 */
import fs from "node:fs";
import { parseCsv, toCsv } from "./lib/csv.mjs";
import { TITLES, carBoxes, fetchPages, linkedTitles, overlap, pagesFor, wikiUrl } from "./lib/wiki-cars.mjs";

const cars = JSON.parse(fs.readFileSync("data/cars.json", "utf8"));
const old = (f, key) => new Map(fs.existsSync(f) ? parseCsv(fs.readFileSync(f, "utf8")).map((r) => [key(r), r]) : []);
const norm = (s) => s.normalize("NFD").replace(/[^a-z0-9]/gi, "").toLowerCase();

if (process.argv[2] === "fetch") {
  await fetchPages([...new Set(cars.flatMap((c) => [`${c.make} ${c.model}`, c.nameplate].filter(Boolean).map((n) => TITLES[n] ?? n)))]);
  await fetchPages([...new Set(cars.flatMap((c) => pagesFor(c).main.flatMap(linkedTitles)))]);
}

const span = (c) => ({ start: c.production_start, end: c.production_end });
const show = (s) => (s ? `${s.start}-${s.end ?? "now"}` : "");
const SKIP = /concept|race|racing|rally|prototype|nascar|motorsport|touring car champ|supercars|replica|scale model/i;
const TYPE = /^(?:fwd|rwd|awd|four|all|front|rear|electric|hybrid)$/i;

/** The fact box that describes this car, or undefined. */
function boxFor(car) {
  const model = norm(car.model.split(/ \/ | \(/)[0]), { all } = pagesFor(car);
  return all.flatMap(carBoxes).filter((b) => b.span)
    .map((b) => ({ ...b, fit: overlap(span(car), b.span), named: norm(b.title + b.heading + b.name).includes(model) }))
    .filter((b) => b.fit >= 0.3 && b.named).sort((a, b) => b.fit - a.fit)[0];
}

// How well known each model is, 1 to 5, so the gaps players will notice come first.
const fame = new Map(Object.entries(JSON.parse(fs.readFileSync("data/niche.json", "utf8"))).flatMap(([n, names]) => names.map((x) => [x, n])));
const points = (c) => fame.get(c.nameplate ?? `${c.make} ${c.model}`) ?? "";

// --- missing generations -------------------------------------------------------
// Grouped the way the game groups them: "MX-5" and "MX-5 Miata" are one car.
const byModel = Map.groupBy(cars, (c) => c.nameplate ?? `${c.make} ${c.model}`);
const byMake = Map.groupBy(cars, (c) => c.make);
// Badge twins share an article: a Honda Integra covers a generation of the Acura one.
const byPage = new Map();
for (const c of cars) for (const t of pagesFor(c).main) byPage.set(t, [...(byPage.get(t) ?? []), c]);
/** Cars of the same maker and years under another name: check these before adding one. */
const family = (make) => (["Datsun", "Nissan"].includes(make) ? ["Datsun", "Nissan"] : [make]);
const alike = (make, list, years) => family(make).flatMap((m) => byMake.get(m) ?? []).filter((c) => !list.includes(c) && overlap(span(c), years) >= 0.6)
  .sort((a, b) => overlap(span(b), years) - overlap(span(a), years)).slice(0, 5).map((c) => c.id).join("; ");
const missingOld = old("docs/missing-generations.csv", (r) => r["source link"] + r.years);
const missingNumbers = old("docs/missing-generations.csv", (r) => (r.generation.startsWith("our numbers") ? `${r.make} ${r.model}` : ""));
const missing = new Map();
for (const list of byModel.values()) {
  const { make, model } = list.at(-1), { main, all } = pagesFor(list[0]), key = norm(model.split(/ \/ | \(/)[0]);
  if (!main.length || !norm(main[0]).includes(key)) continue;
  for (const b of all.filter((t) => t === main[0] || norm(t).startsWith(norm(main[0]))).flatMap(carBoxes)) {
    if (!b.span || SKIP.test(b.heading + b.name + b.title + b.class) || TYPE.test(b.heading)) continue;
    const same = [...byMake.get(make).filter((c) => norm(c.model).includes(key) || key.includes(norm(c.model))), ...byPage.get(main[0])];
    const near = Math.max(0, ...same.map((c) => overlap(span(c), b.span)));
    // A box mostly inside one of our cars' years is a version of that car, not a generation.
    const years = (b.span.end ?? 2027) - b.span.start + 1;
    const inside = same.some((c) => Math.min(b.span.end ?? 2027, c.production_end ?? 2027) - Math.max(b.span.start, c.production_start) + 1 >= 0.7 * years);
    // A box that covers a whole car of ours is the article's overview, or the same car with other years.
    const overview = same.some((c) => b.span.start <= c.production_start + 1 && (b.span.end ?? 2027) >= (c.production_end ?? 2027) - 1);
    if (near >= 0.5 || inside || overview) continue;
    const link = wikiUrl(b.title, b.heading), had = missingOld.get(link + show(b.span));
    missing.set(link, {
      make, model, points: points(list[0]), generation: b.heading || b.name, years: show(b.span), body: b.body.join("/"), engines: b.layout.join("/"), "power hp": b.power.length ? `${Math.min(...b.power)}-${Math.max(...b.power)}` : "",
      "we have": list.map((c) => `g${c.generation} ${show(span(c))}`).join("; "), "same maker and years": alike(make, list, b.span), "source link": link, status: had?.status || (b.span.start > new Date().getFullYear() ? "not on sale yet" : "to check"), notes: had?.notes ?? "",
    });
  }
}
// Numbers our own list skips, where no fact box explains the gap.
const explained = new Set([...missing.values()].map((m) => `${m.make} ${m.model}`));
for (const [id, list] of byModel) {
  const { make, model } = list.at(-1), have = new Set(list.map((c) => c.generation)), skipped = [];
  for (let n = 1; n < Math.max(...have); n++) if (!have.has(n)) skipped.push("g" + n);
  if (!skipped.length || explained.has(`${make} ${model}`)) continue;
  const title = pagesFor(list[0]).main[0], link = title ? wikiUrl(title) : "", had = missingNumbers.get(`${make} ${model}`);
  missing.set(id, { make, model, points: points(list[0]), generation: `our numbers skip ${skipped.join(", ")}`, years: "", body: "", engines: "", "power hp": "", "we have": list.map((c) => `g${c.generation} ${show(span(c))}`).join("; "), "same maker and years": "", "source link": link, status: had?.status || "numbering only", notes: had?.notes ?? "" });
}
const ORDER = ["to check", "numbering only", "not on sale yet"];
const rank = (s) => (ORDER.includes(s) ? ORDER.indexOf(s) : 9);
const gaps = [...missing.values()].sort((a, b) => rank(a.status) - rank(b.status) || a.points.localeCompare(b.points) || a.make.localeCompare(b.make) || a.model.localeCompare(b.model) || a.years.localeCompare(b.years));
fs.writeFileSync("docs/missing-generations.csv", toCsv(["make", "model", "points", "generation", "years", "body", "engines", "power hp", "we have", "same maker and years", "source link", "status", "notes"], gaps));

// --- every car, every field -----------------------------------------------------
const engineRows = Map.groupBy(parseCsv(fs.readFileSync("docs/engine-years.csv", "utf8")), (r) => r.car);
const carOld = old("docs/car-tracker.csv", (r) => r.car);
const FIELDS = ["start year", "end year", "body", "other bodies", "drivetrain", "engine position", "engine layouts", "fuel", "transmission", "power", "engine years"];
const count = Object.fromEntries(FIELDS.map((f) => [f, { matches: 0, differs: 0, "no data": 0 }]));
const list = (a) => (a.length ? a.join("/") : "-");
const rows = cars.map((c) => {
  const b = boxFor(c), says = [], row = { car: c.id, name: `${c.make} ${c.model}`, years: show(span(c)) };
  const put = (field, state, theirs) => { row[field] = state; if (count[field][state] !== undefined) count[field][state]++; if (state === "differs") says.push(`${field}: ${theirs}`); };
  const compare = (field, mine, theirs, same) => put(field, !theirs || (Array.isArray(theirs) && !theirs.length) ? "no data" : same ? "matches" : "differs", Array.isArray(theirs) ? list(theirs) : theirs);
  const sameSet = (m, t) => m.length === t.length && m.every((v) => t.includes(v));
  const bodies = [c.body_style, ...(c.also_body_styles ?? [])];
  const all4 = (v) => [...new Set(v.map((x) => (x === "4WD" ? "AWD" : x)))];
  const auto = (v) => [...new Set(v.map((x) => (x === "CVT" ? "Automatic" : x)))];
  // One year either way is normal: sources mix production years and model years.
  compare("start year", 0, b && String(b.span.start), b && Math.abs(b.span.start - c.production_start) <= 1);
  compare("end year", 0, b && String(b.span.end ?? "now"), b && Math.abs((b.span.end ?? 2027) - (c.production_end ?? 2027)) <= 1);
  compare("body", 0, b?.body, b?.body.includes(c.body_style));
  compare("other bodies", 0, b?.body, b && ["Sedan", "Hatchback", "Coupe", "Wagon", "Convertible"].every((v) => !b.body.includes(v) || bodies.includes(v)) && bodies.every((v) => b.body.includes(v)));
  compare("drivetrain", 0, b?.drivetrain, b && sameSet(all4(c.drivetrain), b.drivetrain));
  compare("engine position", 0, c.engine_position ? b?.position : [], b?.position.includes(c.engine_position));
  compare("engine layouts", 0, b?.layout, b && sameSet(c.engine_layouts.filter((v) => v !== "Electric"), b.layout));
  compare("fuel", 0, b?.fuel, b && sameSet(c.fuel_type, b.fuel));
  compare("transmission", 0, b?.transmission, b && sameSet(auto(c.transmission), auto(b.transmission)));
  const top = b?.power.length ? Math.max(...b.power) : 0, low = top ? Math.min(...b.power) : 0;
  compare("power", 0, top ? `${low}-${top} hp` : "", top && low >= c.power_output_hp_min - 5 && top <= c.power_output_hp_max + 5);
  const eng = engineRows.get(c.id);
  put("engine years", !eng ? (c.decades.length < 2 || (c.powertrains ?? []).length === 1 ? "not needed" : "to check") : eng.some((r) => r.status === "to check") ? "to check" : eng.some((r) => r.status === "can't confirm") ? "can't confirm" : "done");
  const differs = FIELDS.filter((f) => row[f] === "differs").length, had = carOld.get(c.id);
  return { ...row, differs: String(differs), "what the source says": says.join("; "), "source link": b ? wikiUrl(b.title, b.heading) : pagesFor(c).main[0] ? wikiUrl(pagesFor(c).main[0]) : "", reviewed: had?.reviewed ?? "", notes: had?.notes ?? "" };
});
fs.writeFileSync("docs/car-tracker.csv", toCsv(["car", "name", "years", "differs", ...FIELDS, "what the source says", "source link", "reviewed", "notes"], rows));
const real = gaps.filter((g) => g.status === "to check");
const summary = [`- **${real.length} generations to check**, in ${new Set(real.map((g) => g.make + g.model)).size} models. ${gaps.filter((g) => g.status === "numbering only").length} more models only skip a number.`, `- **${rows.length} cars**, ${rows.filter((r) => r["source link"]).length} with a source link, ${rows.filter((r) => r["start year"] !== "no data").length} matched to a dated fact box.`, "", "| Field | Matches | Differs | No data |", "|---|---|---|---|", ...Object.entries(count).filter(([f]) => f !== "engine years").map(([f, c]) => `| ${f} | ${c.matches} | ${c.differs} | ${c["no data"]} |`)].join("\n");
fs.writeFileSync("docs/CAR-TRACKER.md", fs.readFileSync("docs/CAR-TRACKER.md", "utf8").replace(/(<!-- progress -->\n)[\s\S]*?(<!-- \/progress -->)/, `$1${summary}\n$2`));
console.log(summary);

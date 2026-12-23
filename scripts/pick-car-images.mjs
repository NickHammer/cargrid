/**
 * Lays the 8 most promising Commons photos per car in a row, so a person picks
 * the photo instead of accepting whatever a search returned first.
 *
 *   node scripts/pick-car-images.mjs queries.json <outdir>
 *   node scripts/pick-car-images.mjs --pin picks.json <outdir>/res.json...
 *
 * queries.json: { "<car id>": "cat:Bentley Turbo R" | "search terms" | [several] }
 *               add " ~regex" to keep only matching names: "cat:Honda Accord (1981) ~sedan"
 * picks.json:   { "<car id>": 3 }   the position in the row, 1-8; written to
 *               data/curation/pinned-files.json for fetch-car-images.mjs <ids>
 *
 * Prefer "cat:". Commons search is often overloaded; category listings are not.
 * Category names: api.php?action=query&list=allcategories&acprefix=Bentley
 */
import fs from "node:fs";
import sharp from "sharp";
import { reviewImageLicense } from "./lib/image-license.mjs";

const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));

if (process.argv[2] === "--pin") {
  const [picks, ...sheets] = process.argv.slice(3);
  const found = Object.assign({}, ...sheets.map(read));
  const file = "data/curation/pinned-files.json";
  const data = read(file);
  for (const [id, n] of Object.entries(read(picks))) {
    const name = found[id]?.[n - 1];
    if (!name) throw new Error(`no candidate ${n} for ${id}`);
    data.pins[id] = name;
    console.log(`${id} <- ${name}`);
  }
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
  process.exit(0);
}

const [queryFile, out] = process.argv.slice(2);
const queries = read(queryFile);
fs.mkdirSync(out, { recursive: true });
const credits = read("data/image-credits.json");
const records = new Map(
  ["data/incoming/cargrid-import.json", "data/incoming/needs-photo.json", "data/cars.json"].flatMap(read).map((c) => [c.id, c]),
);
// A file already on another car would put one photo on two cars.
const inUse = new Set(Object.values(credits).filter((c) => c.verified).map((c) => c.source));

const HEADERS = { "User-Agent": "CarGridCuration/1.0 (https://cargrid.fun)" };
const API = "https://commons.wikimedia.org/w/api.php?action=query&format=json&";
const PER_ROW = 8;
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

/** One request at a time, waiting out overload; null when it never clears. */
async function get(url, json = false) {
  for (let i = 0; i < 4; i++) {
    const res = await fetch(url, { headers: HEADERS });
    if (res.status === 429 || res.status === 503) {
      await sleep(Math.max(Number(res.headers.get("retry-after")) || 0, 3 * 2 ** i));
      continue;
    }
    if (!res.ok) return null;
    if (!json) return Buffer.from(await res.arrayBuffer());
    const data = await res.json();
    if (!data.error) return data;
    await sleep(3 * 2 ** i);
  }
  return null;
}

const UNUSABLE =
  /interior|interieur|innenraum|engine|motor bay|dashboard|armaturen|badge|logo|emblem|wheel|brochure|rear|\bheck|\btail|back\b|cockpit|steering|mascot|grille|detail|arrière|arriere|trasera|posteriore|trunk|seats?\b|police|polizei|taxi|rally|race|racing|crash|wreck|scale|model car|\btoys?\b|\bad\b|advert|\brr\b|\brl\b|\brvl\b|\brvr\b|headl|badging|plaque/i;

/** Best guess from the filename alone; the eye decides afterwards. */
function score(name, car) {
  let s = 0;
  if (/front|frontansicht|\bf[lr]\b|\bfv[lr]\b|vorne|avant|anteriore/i.test(name)) s += 4;
  if (car) {
    const years = [...name.matchAll(/(?<!\d)(19|20)\d\d(?!\d)/g)].map((m) => Number(m[0]));
    const end = car.production_end ?? 2100;
    if (years.some((y) => y >= car.production_start && y <= end)) s += 3;
    const lead = /^'?(\d{4})\b/.exec(name);
    if (lead && (Number(lead[1]) < car.production_start - 1 || Number(lead[1]) > end + 1)) s -= 4;
  }
  if (/side|profile|seite/i.test(name)) s -= 2;
  return s;
}

const results = {};
const rows = [];
for (const [id, query] of Object.entries(queries)) {
  const names = new Set();
  let failed = false;
  for (const entry of [].concat(query)) {
    const [q, only] = entry.split(" ~"); // "cat:X ~sedan" keeps names matching /sedan/i
    const wanted = only && new RegExp(only.trim(), "i");
    const data = await get(
      API +
        (q.startsWith("cat:")
          ? "list=categorymembers&cmtype=file&cmlimit=500&cmtitle=" + encodeURIComponent("Category:" + q.slice(4))
          : "list=search&srnamespace=6&srlimit=50&srsearch=" + encodeURIComponent(q)),
      true,
    );
    if (!data) failed = true;
    for (const m of data?.query?.categorymembers ?? data?.query?.search ?? [])
      if (!wanted || wanted.test(m.title)) names.add(m.title);
  }
  if (!names.size) {
    console.log(`${id}: ${failed ? "LOOKUP FAILED" : "nothing found"}`);
    continue;
  }

  const rejected = new Set(credits[id]?.rejectedFiles ?? []);
  const perSeries = new Map(); // no more than two of one photographer's burst
  const shortlist = [...names]
    // Without the car's own name, or "Acura RL" is refused as "rear left".
    .filter((t) => /\.(jpe?g|png)$/i.test(t) && !UNUSABLE.test(t.slice(5).replace(records.get(id)?.model ?? "", "")))
    .map((title) => ({ title, s: score(title.slice(5), records.get(id)) }))
    .sort((a, b) => b.s - a.s)
    .filter(({ title }) => {
      const key = title.slice(5, 27);
      perSeries.set(key, (perSeries.get(key) ?? 0) + 1);
      return perSeries.get(key) <= 2;
    })
    .slice(0, 24)
    .map((c) => c.title);
  if (!shortlist.length) {
    console.log(`${id}: ${names.size} files, none usable by name`);
    continue;
  }
  const info = await get(
    API + "prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=330&titles=" + encodeURIComponent(shortlist.join("|")),
    true,
  );
  const byTitle = new Map(Object.values(info?.query?.pages ?? {}).map((p) => [p.title, p.imageinfo?.[0]]));
  const chosen = shortlist
    .map((title) => ({ title, i: byTitle.get(title) }))
    .filter(
      ({ i }) =>
        i && i.width >= 640 && i.width > i.height && !rejected.has(i.descriptionurl) &&
        !inUse.has(i.descriptionurl) && reviewImageLicense(i.extmetadata ?? {}),
    );

  const cells = [];
  const kept = [];
  for (const { title, i } of chosen) {
    if (kept.length === PER_ROW) break;
    const thumb = await get(i.thumburl);
    await sleep(0.1);
    if (!thumb) continue;
    const input = await sharp(thumb).resize(198, 148, { fit: "contain", background: "#222" }).toBuffer();
    cells.push({ input, left: kept.length * 200, top: 18 });
    kept.push(title.slice(5));
  }
  results[id] = kept;
  console.log(`${id} (${names.size} files)`);
  kept.forEach((t, n) => console.log(`  ${n + 1} ${t}`));
  const car = records.get(id);
  const label = `${id}  ${car ? `${car.production_start}-${car.production_end ?? "now"} ${car.body_style}` : ""}`;
  cells.push({
    input: Buffer.from(
      `<svg width="1600" height="18"><text x="4" y="14" font-size="14" font-family="Arial" fill="#fd0">${label}</text></svg>`,
    ),
    left: 0,
    top: 0,
  });
  rows.push(
    await sharp({ create: { width: 1600, height: 168, channels: 3, background: "#111" } })
      .composite(cells)
      .jpeg()
      .toBuffer(),
  );
}

const PER_SHEET = 6;
for (let s = 0; s * PER_SHEET < rows.length; s++) {
  const batch = rows.slice(s * PER_SHEET, (s + 1) * PER_SHEET);
  await sharp({ create: { width: 1600, height: 170 * batch.length, channels: 3, background: "#000" } })
    .composite(batch.map((input, i) => ({ input, left: 0, top: i * 170 })))
    .jpeg({ quality: 82 })
    .toFile(`${out}/p${s + 1}.jpg`);
}
fs.writeFileSync(`${out}/res.json`, JSON.stringify(results, null, 1));

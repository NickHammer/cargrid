/**
 * Draws chosen Commons files large, six to a sheet, for the second look a
 * 200px thumbnail cannot give. Writes nothing to the catalog.
 *
 *   node scripts/preview-picks.mjs decisions.json <outdir> [id ...]
 *
 * decisions.json: { "photos": { "<car id>": "Exact Commons name.jpg" } }
 */
import fs from "node:fs";
import sharp from "sharp";
import { reviewImageLicense } from "./lib/image-license.mjs";

const read = (f) => JSON.parse(fs.readFileSync(f, "utf8"));
const [file, out, ...only] = process.argv.slice(2);
const photos = Object.entries(read(file).photos).filter(([id]) => !only.length || only.includes(id));
const cars = new Map(
  ["data/incoming/cargrid-import.json", "data/incoming/needs-photo.json", "data/cars.json"]
    .flatMap(read)
    .map((c) => [c.id, c]),
);
const used = new Map(
  Object.entries(read("data/image-credits.json")).filter(([, c]) => c.verified).map(([id, c]) => [c.source, id]),
);
fs.mkdirSync(out, { recursive: true });
const HEADERS = { "User-Agent": "CarGridCuration/1.0 (https://cargrid.fun)" };
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));
async function get(url, json) {
  for (let i = 0; i < 5; i++) {
    const res = await fetch(url, { headers: HEADERS });
    if (res.ok) {
      if (!json) return Buffer.from(await res.arrayBuffer());
      const data = await res.json();
      if (!data.error) return data;
    } else if (res.status === 404) return null;
    await sleep(Math.max(Number(res.headers.get("retry-after")) || 0, 3 * 2 ** i));
  }
  return null;
}
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const seen = new Map();
const cells = [];
for (const [id, name] of photos) {
  const data = await get(
    "https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|size|extmetadata&iiurlwidth=960&titles=" +
      encodeURIComponent("File:" + name),
    true,
  );
  const i = Object.values(data?.query?.pages ?? {})[0]?.imageinfo?.[0];
  const problems = [];
  if (!cars.has(id)) problems.push("no such record");
  if (!i) problems.push(data ? "file not found" : "LOOKUP FAILED");
  else {
    if (!reviewImageLicense(i.extmetadata ?? {})) problems.push("licence refused");
    if (i.width < 640) problems.push("too small");
    if (used.has(i.descriptionurl)) problems.push("already on " + used.get(i.descriptionurl));
    if (seen.has(i.descriptionurl)) problems.push("also picked for " + seen.get(i.descriptionurl));
    seen.set(i.descriptionurl, id);
  }
  if (problems.length) console.log(`! ${id}: ${problems.join(", ")}  [${name}]`);
  const img = i && (await get(i.thumburl));
  await sleep(0.1);
  if (!img) {
    if (i) console.log(`! ${id}: preview download failed`);
    continue;
  }
  const c = cars.get(id);
  cells.push({ img, label: `${id}  ${c?.production_start}-${c?.production_end ?? "now"} ${c?.body_style}`, name });
}
for (let s = 0; s * 6 < cells.length; s++) {
  const parts = [];
  let svg = '<svg width="1590" height="840">';
  for (const [n, c] of cells.slice(s * 6, s * 6 + 6).entries()) {
    const left = (n % 3) * 530, top = Math.floor(n / 3) * 420;
    parts.push({ input: await sharp(c.img).resize(526, 380, { fit: "contain", background: "#222" }).toBuffer(), left, top: top + 36 });
    svg += `<text x="${left + 4}" y="${top + 15}" font-size="15" font-family="Arial" fill="#fd0">${esc(c.label)}</text><text x="${left + 4}" y="${top + 31}" font-size="12" font-family="Arial" fill="#ccc">${esc(c.name.slice(0, 80))}</text>`;
  }
  await sharp({ create: { width: 1590, height: 840, channels: 3, background: "#000" } })
    .composite([...parts, { input: Buffer.from(svg + "</svg>"), left: 0, top: 0 }])
    .jpeg({ quality: 82 })
    .toFile(`${out}/v${s + 1}.jpg`);
}
console.log(`${cells.length} previewed on ${Math.ceil(cells.length / 6)} sheet(s) in ${out}`);

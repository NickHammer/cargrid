/**
 * Lays up to 12 Commons candidates per car side by side, so a person picks the
 * photo instead of accepting whatever a search returned first.
 *
 *   node scripts/pick-car-images.mjs queries.json <outdir>
 *   node scripts/pick-car-images.mjs --pin picks.json <outdir>/res.json...
 *
 * queries.json: { "<car id>": "cat:Bentley Turbo R" | "search terms" | [several] }
 * picks.json:   { "<car id>": 3 }   the number in the sheet; written to
 *               data/curation/pinned-files.json for fetch-car-images.mjs <ids>
 *
 * Prefer "cat:". Commons search is often overloaded; category listings are not.
 * Category names: api.php?action=query&list=allcategories&acprefix=Bentley
 */
import fs from "node:fs";
import sharp from "sharp";

if (process.argv[2] === "--pin") {
  const [picks, ...sheets] = process.argv.slice(3);
  const found = Object.assign(
    {},
    ...sheets.map((f) => JSON.parse(fs.readFileSync(f, "utf8"))),
  );
  const file = "data/curation/pinned-files.json";
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  for (const [id, n] of Object.entries(
    JSON.parse(fs.readFileSync(picks, "utf8")),
  )) {
    const name = found[id]?.[n - 1];
    if (!name) throw new Error(`no candidate ${n} for ${id}`);
    data.pins[id] = name;
  }
  fs.writeFileSync(file, JSON.stringify(data, null, 2) + "\n");
  process.exit(0);
}

const [, , qf, out] = process.argv;
const Q = JSON.parse(fs.readFileSync(qf, "utf8"));
fs.mkdirSync(out, { recursive: true });
const H = { "User-Agent": "CarGridCuration/1.0 (https://cargrid.fun)" },
  zz = (s) => new Promise((r) => setTimeout(r, s * 1000));
const cr = JSON.parse(fs.readFileSync("data/image-credits.json"));
const get = async (u, json) => {
  for (let i = 0; i < 4; i++) {
    const r = await fetch(u, { headers: H });
    if (r.status === 429 || r.status === 503) {
      await zz(Math.max(+r.headers.get("retry-after") || 0, 3 * 2 ** i));
      continue;
    }
    if (!r.ok) return null;
    if (!json) return Buffer.from(await r.arrayBuffer());
    const j = await r.json();
    if (!j.error) return j;
    await zz(3 * 2 ** i);
  }
  return null;
};
const res = {},
  rows = [];
for (const [id, q] of Object.entries(Q)) {
  const pages = {};
  let bad = 0;
  for (const one of [].concat(q)) {
    const g = one.startsWith("cat:")
      ? "generator=categorymembers&gcmtype=file&gcmlimit=50&gcmtitle=" +
        encodeURIComponent("Category:" + one.slice(4))
      : "generator=search&gsrnamespace=6&gsrlimit=30&gsrsearch=" +
        encodeURIComponent(one);
    const r = await get(
      "https://commons.wikimedia.org/w/api.php?action=query&format=json&prop=imageinfo&iiprop=url|size&iiurlwidth=330&" +
        g,
      1,
    );
    if (!r) bad = 1;
    else Object.assign(pages, r.query?.pages);
  }
  const j = bad && !Object.keys(pages).length ? null : { query: { pages } };
  if (!j) {
    console.log(id, "LOOKUP FAILED");
    continue;
  }
  const used = new Set(cr[id]?.rejectedFiles ?? []);
  const c = Object.values(j.query?.pages ?? {})
    .sort((a, b) => (a.index ?? 0) - (b.index ?? 0))
    .filter(
      (p) =>
        /\.(jpe?g|png)$/i.test(p.title) &&
        !/interior|engine|dashboard|badge|logo|emblem|wheel|brochure|rear|heck|tail|cockpit|steering|mascot|grille|detail|arrière/i.test(
          p.title,
        ) &&
        p.imageinfo?.[0].width > 700 &&
        !used.has(p.imageinfo[0].descriptionurl),
    )
    .slice(0, 12);
  const cells = [];
  for (const [i, p] of c.entries()) {
    const b = await get(p.imageinfo[0].thumburl);
    if (b)
      try {
        cells.push({
          input: await sharp(b)
            .resize(210, 158, { fit: "contain", background: "#222" })
            .toBuffer(),
          left: (i % 6) * 213,
          top: 20 + 160 * ((i / 6) | 0),
        });
      } catch {}
    await zz(0.15);
  }
  res[id] = c.map((p) => p.title.slice(5));
  console.log(id);
  res[id].forEach((t, i) => console.log("  " + (i + 1), t));
  cells.push({
    input: Buffer.from(
      `<svg width="1278" height="20"><text x="4" y="15" font-size="14" font-family="Arial" fill="#fd0">${id}   (1-6 top, 7-12 below)</text></svg>`,
    ),
    left: 0,
    top: 0,
  });
  rows.push(
    await sharp({
      create: {
        width: 1278,
        height: c.length > 6 ? 340 : 180,
        channels: 3,
        background: "#111",
      },
    })
      .composite(cells)
      .jpeg()
      .toBuffer(),
  );
  await zz(0.3);
}
for (let s = 0; s * 3 < rows.length; s++) {
  const R = rows.slice(s * 3, s * 3 + 3);
  const hs = await Promise.all(
    R.map(async (r) => (await sharp(r).metadata()).height),
  );
  let y = 0;
  await sharp({
    create: {
      width: 1278,
      height: hs.reduce((a, b) => a + b + 2, 0),
      channels: 3,
      background: "#000",
    },
  })
    .composite(
      R.map((r, i) => {
        const o = { input: r, left: 0, top: y };
        y += hs[i] + 2;
        return o;
      }),
    )
    .jpeg({ quality: 82 })
    .toFile(`${out}/p${s + 1}.jpg`);
}
fs.writeFileSync(out + "/res.json", JSON.stringify(res, null, 1));

/** Reads car fact boxes out of saved Wikipedia pages. Used by scripts/car-tracker.mjs. */
import fs from "node:fs";

export const CACHE = "node_modules/.cache/wiki/";
const HEADERS = { headers: { "User-Agent": "CarGridCuration/1.0 (https://cargrid.fun)" } };
const file = (title) => CACHE + encodeURIComponent(title).slice(0, 200) + ".txt";
// Articles that do not carry our own name for the car. Checked by hand.
export const TITLES = JSON.parse(fs.readFileSync("data/curation/wiki-titles.json", "utf8"));
let saved;
const json = (f, d) => (saved ??= fs.existsSync(CACHE + f) ? JSON.parse(fs.readFileSync(CACHE + f, "utf8")) : d);
export const page = (title) => (fs.existsSync(file(title)) ? fs.readFileSync(file(title), "utf8") : "");
export const wikiUrl = (title, anchor) => `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replaceAll(" ", "_")).replaceAll("%2C", ",")}${anchor ? "#" + encodeURIComponent(anchor.replaceAll(" ", "_")) : ""}`;

/** Saves every page not saved yet, 50 titles a request and two requests at a time. */
export async function fetchPages(titles) {
  fs.mkdirSync(CACHE, { recursive: true });
  const index = json("_index.json", {}), todo = titles.filter((t) => !(t in index));
  const batch = async (names) => {
    const final = Object.fromEntries(names.map((n) => [n, n]));
    let more = {};
    do {
      let data;
      for (let n = 0; n < 5 && !data; n++) {
        const res = await fetch("https://en.wikipedia.org/w/api.php?" + new URLSearchParams({ action: "query", format: "json", redirects: 1, prop: "revisions", rvprop: "content", rvslots: "main", maxlag: 5, titles: names.join("|"), ...more }), HEADERS).catch(() => null);
        const body = res?.ok ? await res.json() : null;
        if (body?.query) data = body; else await new Promise((r) => setTimeout(r, 2000 * (n + 1)));
      }
      if (!data) throw new Error("Wikipedia did not answer; run it again to carry on");
      for (const { from, to } of [...(data.query.normalized ?? []), ...(data.query.redirects ?? [])]) for (const n of names) if (final[n] === from) final[n] = to;
      for (const p of Object.values(data.query.pages)) { const text = p.revisions?.[0]?.slots?.main?.["*"]; if (text) fs.writeFileSync(file(p.title), text); }
      more = data.continue;
    } while (more);
    for (const n of names) index[n] = page(final[n]) ? final[n] : null;
  };
  for (let i = 0; i < todo.length; i += 100) {
    await Promise.all([todo.slice(i, i + 50), todo.slice(i + 50, i + 100)].filter((b) => b.length).map(batch));
    fs.writeFileSync(CACHE + "_index.json", JSON.stringify(index));
  }
}

const links = (text) => [...text.matchAll(/\{\{\s*(?:main|see also|further|main article)\s*\|([^}]*)\}\}/gi)]
  .flatMap((m) => m[1].split("|").map((x) => x.split("#")[0].trim()).filter((x) => x && !x.includes("=") && !/^l\d/.test(x)));

/** The pages to read for a car: its own article first, then the ones that article points to. */
export function pagesFor(car) {
  const index = json("_index.json", {});
  const names = [...new Set([`${car.make} ${car.model}`, car.nameplate].filter(Boolean))];
  const main = [...new Set(names.map((n) => index[TITLES[n] ?? n]).filter(Boolean))];
  return { main, all: [...new Set([...main, ...main.flatMap((t) => links(page(t)).map((l) => index[l]).filter(Boolean))])] };
}
export const linkedTitles = (title) => links(page(title));

const plain = (s) => s
  .replace(/<!--[\s\S]*?-->|<ref[^>]*\/>|<ref[\s\S]*?<\/ref>/g, "")
  .replace(/\{\{(?:cvt|convert)\|([^|}]*)\|([^|}]*)[^}]*\}\}/gi, "$1 $2")
  .replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/&nbsp;| /g, " ").replace(/&ndash;|&#8211;/g, "–")
  .replace(/<br\s*\/?>/gi, " ; ").replace(/<[^>]+>|'''?/g, " ").replace(/[{}]/g, " ").replace(/[ \t]+/g, " ").trim();

function template(text, at) {
  let depth = 0;
  for (let i = at; i < text.length - 1; i++) {
    if (text[i] === "{" && text[i + 1] === "{") { depth++; i++; } else if (text[i] === "}" && text[i + 1] === "}") { depth--; i++; if (!depth) return text.slice(at, i + 1); }
  }
  return text.slice(at);
}
function fields(box) {
  const out = {}, inner = box.slice(2, -2);
  let depth = 0, part = "";
  const push = () => { const i = part.indexOf("="); if (i > 0) out[part.slice(0, i).trim().toLowerCase().replaceAll(" ", "_")] = part.slice(i + 1).trim(); part = ""; };
  for (let i = 0; i < inner.length; i++) {
    const two = inner.slice(i, i + 2);
    if (two === "{{" || two === "[[") { depth++; part += two; i++; } else if (two === "}}" || two === "]]") { depth--; part += two; i++; } else if (inner[i] === "|" && !depth) push(); else part += inner[i];
  }
  push();
  return out;
}

const NOW = new Date().getFullYear();
/** First and last year named in a production line; end is null while the car is still built. */
export function yearSpan(raw) {
  const text = plain(raw ?? "");
  const years = [...text.matchAll(/(?<!\d)(18[89]\d|19\d\d|20[0-3]\d)(?!\d)/g)].map((m) => +m[1]);
  for (const m of text.matchAll(/(?<!\d)((?:19|20)\d\d)[–-](\d\d)(?!\d)/g)) years.push(+(m[1].slice(0, 2) + m[2]));
  if (!years.length) return null;
  const going = /present|current|ongoing|[–-]\s*(?:;|$|\()/i.test(text);
  return { start: Math.min(...years), end: going ? null : Math.max(...years) };
}

const RULES = {
  body: [["Sedan", /sedan|saloon|berlina|fastback|notchback/i], ["Hatchback", /hatch|liftback/i], ["Coupe", /coup[eé]|hardtop|fastback|liftback|berlinetta/i], ["Convertible", /convertible|cabrio|roadster|spyder|spider|drophead|targa|speedster|barchetta/i], ["Wagon", /wagon|estate|touring|shooting|avant|break/i], ["SUV", /suv|crossover|sport utility|off-road/i], ["Pickup Truck", /pick-?\s?up|truck|ute\b|utility|chassis cab/i], ["Minivan", /mini-?van|mpv|people|van\b/i], ["Van", /van\b|minibus|bus\b/i]],
  drivetrain: [["FWD", /front[- ]wheel|\bFF\b|\bFWD\b/i], ["RWD", /rear[- ]wheel|\b(?:FR|RR|MR|RMR|FMR)\b|\bRWD\b/i], ["AWD", /all[- ]wheel|four[- ]wheel|\bAWD\b|4WD|4×4|4x4|F4\b|M4\b|R4\b|quattro|xDrive|4matic/i]],
  position: [["Front-engine", /front[- ](?:mid[- ])?engine|\b(?:FF|FR|F4|FMR)\b/i], ["Mid-engine", /(?<!front[- ])mid[- ]engine|\b(?:MR|RMR|M4)\b/i], ["Rear-engine", /rear[- ]engine|\b(?:RR|R4)\b/i]],
  transmission: [["Manual", /manual/i], ["Automatic", /automat|dual[- ]clutch|DSG|DCT|PDK|tronic|matic|steptronic|speed AT|auto\b|direct[- ]drive|single[- ]speed|1-speed|reduction/i], ["CVT", /CVT|continuously/i]],
  fuel: [["Diesel", /diesel|\bTDI?\b|\bHDi|dCi|CDI|CRD|TDCi|JTD|d-4d|multijet/i], ["Plug-in Hybrid", /plug-in|PHEV/i], ["Hybrid", /hybrid|HEV/i], ["Electric", /electric|\bBEV\b|synchronous|induction motor/i], ["Gasoline", /petrol|gasoline|flex/i]],
  layout: [["Inline-2", /\b(?:I|L|straight-|inline-)2\b|straight-twin|two-cyl|parallel twin/i], ["Inline-3", /\b(?:I|L|straight-|inline-)3\b|straight-three|three-cyl/i], ["Inline-4", /\b(?:I-?|L|straight-|inline-)4\b|straight-four|inline-four|four-cyl/i], ["Inline-5", /\b(?:I-?|L|straight-|inline-)5\b|straight-five/i], ["Inline-6", /\b(?:I-?|L|straight-|inline-)6\b|straight-six|inline-six|slant.?six/i], ["Inline-8", /\b(?:I-?|straight-|inline-)8\b|straight-eight/i], ["V4", /\bV-?4\b/], ["V6", /\b(?:V-?6|VR6)\b/], ["V8", /\bV-?8\b/], ["V10", /\bV-?10\b/], ["V12", /\bV-?12\b/], ["W12", /\bW-?12\b/], ["W16", /\bW-?16\b/], ["Flat-2", /(?:flat|boxer)[- ]?(?:2|twin|two)|\bF2\b|\bH2\b/i], ["Flat-4", /(?:flat|boxer)[- ]?(?:4|four)|\bH4\b|\bF4\b|\bB4\b/i], ["Flat-6", /(?:flat|boxer)[- ]?(?:6|six)|\bH6\b|\bB6\b/i], ["Rotary", /rotary|wankel/i]],
};
const values = (rule, raw) => { const t = plain(raw ?? ""); return RULES[rule].filter(([, re]) => re.test(t)).map(([v]) => v); };
const power = (raw) => [...plain(raw ?? "").matchAll(/(\d{2,4}(?:\.\d)?)(?:\s*[–-]\s*(\d{2,4}))?\s*(hp|PS|bhp|kW|metric horsepower)\b/g)]
  .flatMap((m) => [m[1], m[2]].filter(Boolean).map((n) => Math.round(n * ({ PS: 0.9863, kW: 1.341 }[m[3]] ?? 1))));

const boxes = new Map();
/** Every car fact box on a page, with the heading it sits under. */
export function carBoxes(title) {
  if (boxes.has(title)) return boxes.get(title);
  const text = page(title), out = [], heads = [...text.matchAll(/^(={2,4})\s*(.*?)\s*\1\s*$/gm)];
  for (const m of text.matchAll(/\{\{\s*infobox (?:automobile|electric vehicle)/gi)) {
    const f = fields(template(text, m.index)), head = heads.filter((h) => h.index < m.index).at(-1);
    const span = yearSpan(f.production) ?? yearSpan(f.model_years);
    out.push({
      title, heading: head ? plain(head[2]).replace(/\s+/g, " ") : "", name: plain(f.name ?? "").replace(/\s+/g, " "), span, modelYears: yearSpan(f.model_years),
      class: plain(f.class ?? ""), body: values("body", f.body_style), drivetrain: values("drivetrain", f.layout), position: values("position", f.layout),
      transmission: values("transmission", f.transmission), fuel: values("fuel", `${f.engine ?? ""} ${f.motor ?? ""} ${f.fuel_type ?? ""} ${f.hybrid_drivetrain ?? ""}`), layout: values("layout", f.engine), power: power(`${f.engine ?? ""} ${f.power ?? ""} ${f.powerout ?? ""}`), engine: plain(f.engine ?? ""),
    });
  }
  boxes.set(title, out);
  return out;
}

/** How well two spans line up: years shared over years covered. */
export function overlap(a, b) {
  const ae = (a.end ?? NOW) + 1, be = (b.end ?? NOW) + 1, shared = Math.min(ae, be) - Math.max(a.start, b.start);
  return shared <= 0 ? 0 : shared / (Math.max(ae, be) - Math.min(a.start, b.start));
}

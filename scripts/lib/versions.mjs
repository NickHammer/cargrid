/**
 * Which records are performance versions, and of what.
 *
 * A performance version has its own entry, so its engines and power must never
 * sit on the regular car as well. `curation.test.mjs` uses this to fail when
 * they do; reviewed exceptions are in data/curation/shared-power.json.
 */
const SUFFIX =
  /^(GTI|GTS|GT|R|RS|RS ?\d|S|SS|ST|SVR|SHO|SRT.*|GXP|Red Line|Plaid|Raptor|Quadrifoglio|Type R|Type S|GT-R.*|STI|VXR|OPC|Nismo.*|N|Williams|HF Integrale|Grand National|GT[234].*|Turbo.*|Spyder|M|M Coupe|F|V|GT500|Black Series|Competition|John Cooper Works.*|R32|Cup|Trophy|Abarth|Demon.*|Hellcat.*|SRT Demon|2\.3-16|Scuderia|ZL1|Z\/28|Z06|ZR-?1|Trackhawk|SVT Cobra|Shelby GT\d+|IROC R\/T)$/i;

// Versions whose name does not start with the regular car's name.
const NAMED = [
  [/^Mercedes-AMG (?:GLA|GLB|GLC|GLE|GLS|CLA|CLS|SLK|SL|CLK) ?\d\d/, (m) => "Mercedes-Benz " + m.replace(/^Mercedes-AMG (\w+?) ?\d\d.*/, "$1")],
  [/^Mercedes-AMG [ACEGS] ?\d\d/, (m) => "Mercedes-Benz " + m.replace(/^Mercedes-AMG (\w) ?\d\d.*/, "$1-Class")],
  [/^Mercedes-Benz 500 E$/, () => "Mercedes-Benz E-Class"],
  [/^MINI John Cooper Works/, () => "MINI Cooper"],
  [/^Ferrari 430 Scuderia$/, () => "Ferrari F430"],
  [/^Aston Martin V12 Vantage$/, () => "Aston Martin Vantage"],
  [/^BMW M([3-8])$/, (m) => `BMW ${m.at(-1)} Series`],
  [/^BMW M2$/, () => "BMW 2 Series"],
  [/^BMW (X\d) M$/, (m) => m.slice(0, -2)],
  [/^Audi (?:RS|S) ?\d/, (m) => m.replace(/(?:RS|S) ?(\d).*/, "A$1")],
  [/^Cadillac STS-V$/, () => "Cadillac STS"],
  [/^Jaguar XFR$/, () => "Jaguar XF"],
];

const name = (car) => `${car.make} ${car.model}`;
const overlap = (a, b) =>
  Math.min(a.production_end ?? 9999, b.production_end ?? 9999) - Math.max(a.production_start, b.production_start);

/** Every [regular car, performance version] pair sold side by side for over a year. */
export function versionPairs(cars) {
  const byName = Map.groupBy(cars, name);
  const pairs = [];
  for (const version of cars) {
    const full = name(version);
    const mains = new Set(NAMED.filter(([re]) => re.test(full)).map(([, main]) => main(full)));
    for (let i = full.lastIndexOf(" "); i > 0; i = full.lastIndexOf(" ", i - 1))
      if (byName.has(full.slice(0, i)) && SUFFIX.test(full.slice(i + 1))) mains.add(full.slice(0, i));
    for (const main of mains)
      for (const car of byName.get(main) ?? []) {
        const years = overlap(car, version);
        if (years > 1 || (years >= 0 && version.production_end !== null && version.production_end - version.production_start <= 1)) pairs.push([car, version]);
      }
  }
  return pairs;
}

/** Why a regular car looks like it carries its performance version's engine, or null. */
export function versionClash(car, version) {
  if (car.power_output_hp_max >= version.power_output_hp_min)
    return `${car.power_output_hp_max} hp reaches the ${version.power_output_hp_min} hp of ${name(version)}`;
  const badge = name(version).split(" ").at(-1);
  const named = (car.powertrains ?? []).find((p) => badge.length > 1 && p.name.split(/\s+/).includes(badge));
  return named ? `engine "${named.name}" is named after ${name(version)}` : null;
}

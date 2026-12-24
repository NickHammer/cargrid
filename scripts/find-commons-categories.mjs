/**
 * Lists Commons categories by prefix with their file counts, so a query for
 * pick-car-images.mjs uses a category that exists instead of a guessed one.
 *
 *   node scripts/find-commons-categories.mjs "Audi A4" "Audi 80"
 */
const HEADERS = { "User-Agent": "CarGridCuration/1.0 (https://cargrid.fun)" };
const sleep = (s) => new Promise((r) => setTimeout(r, s * 1000));

for (const prefix of process.argv.slice(2)) {
  let found = null;
  for (let i = 0; i < 4 && !found; i++) {
    const res = await fetch(
      "https://commons.wikimedia.org/w/api.php?action=query&format=json&list=allcategories&acprop=size&aclimit=100&acmin=1&acprefix=" +
        encodeURIComponent(prefix),
      { headers: HEADERS },
    );
    const data = res.ok ? await res.json() : { error: true };
    if (data.error) await sleep(3 * 2 ** i);
    else found = data.query.allcategories.filter((c) => c.files);
  }
  console.log(`\n[${prefix}]${found ? "" : " LOOKUP FAILED"}`);
  for (const c of found ?? []) console.log(`  ${c["*"]}  (${c.files})`);
  await sleep(0.2);
}

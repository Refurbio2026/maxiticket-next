// Doplní kraj a krajinu miestam konania bez súradníc podľa adresy a mesta
// (OpenStreetMap Nominatim, vyhľadávanie). Nikdy neprepíše vyplnenú hodnotu.
//
//   node scripts/geo/kraj-z-adresy.mjs --nasucho   # nič nezapíše, len vypíše
//   node scripts/geo/kraj-z-adresy.mjs
//
// Potrebuje SUPABASE_URL a SUPABASE_SERVICE_ROLE_KEY v prostredí.
import { createClient } from "@supabase/supabase-js";

const nasucho = process.argv.includes("--nasucho");
const sb = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});
const pauza = (ms) => new Promise((r) => setTimeout(r, ms));

async function hladaj(q) {
  const u = new URL("https://nominatim.openstreetmap.org/search");
  u.search = new URLSearchParams({
    q,
    format: "jsonv2",
    addressdetails: "1",
    limit: "1",
    countrycodes: "sk,cz,at,hu,pl",
    "accept-language": "sk",
  }).toString();
  const r = await fetch(u, { headers: { "user-agent": "eticketo-geokoder/1.0" } });
  if (!r.ok) throw new Error(`Nominatim ${r.status}`);
  const [v] = await r.json();
  return v?.address ?? null;
}

const { data, error } = await sb
  .from("venues")
  .select("id, name, address, city, region, country")
  .or("region.is.null,country.is.null");
if (error) throw error;

let zapisane = 0;
for (const m of data) {
  const mesto = (m.city ?? "").trim();
  const adresa = (m.address ?? "").trim();
  let a = null;
  for (const q of [`${adresa}, ${mesto}`, mesto, mesto.split(/[-–]/)[0].trim()]) {
    if (!q.replace(/[, ]/g, "")) continue;
    a = await hladaj(q).catch(() => null);
    await pauza(1100);
    if (a?.state || a?.region) break;
  }
  const kraj = a?.state || a?.region || null;
  const krajina = a?.country || null;
  const zmena = {};
  if (!m.region && kraj) zmena.region = kraj;
  if (!m.country && krajina) zmena.country = krajina;
  console.log(
    `${Object.keys(zmena).length ? "✓" : "✗"} ${m.name} (${mesto}) → ${kraj ?? "?"} / ${krajina ?? "?"}`,
  );
  if (!nasucho && Object.keys(zmena).length) {
    const { error: e } = await sb.from("venues").update(zmena).eq("id", m.id);
    if (e) console.error("  chyba:", e.message);
    else zapisane++;
  }
}
console.log(nasucho ? "nanečisto, nič nezapísané" : `zapísané: ${zapisane}`);

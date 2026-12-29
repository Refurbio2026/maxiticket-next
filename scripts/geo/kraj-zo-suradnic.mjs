#!/usr/bin/env node
// Doplní miestam konania kraj a krajinu (venues.region / country) zo súradníc
// cez OpenStreetMap (Nominatim, reverzné geokódovanie). Slúži štítkom
// custom_label_3 a custom_label_4 v Meta katalógu.
//
//   node scripts/geo/kraj-zo-suradnic.mjs            # len miesta bez kraja alebo krajiny
//   node scripts/geo/kraj-zo-suradnic.mjs --nasucho  # nič nezapíše, len vypíše
//
// Posielajú sa len súradnice miesta (verejný údaj), nič o zákazníkoch.
// Pravidlá Nominatimu: najviac 1 dotaz/s a vlastný User-Agent.
// Ručne vyplnený kraj ani krajinu neprepíše; čo OSM nevráti, ostane prázdne.
import { createClient } from "@supabase/supabase-js";

const nasucho = process.argv.includes("--nasucho");
const url = process.env.SUPABASE_URL;
const kluc = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !kluc) {
  console.error("Chýba SUPABASE_URL alebo SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(2);
}
const db = createClient(url, kluc, { auth: { persistSession: false } });
const UA = "eticketo-geokoder/1.0";
const pauza = (ms) => new Promise((r) => setTimeout(r, ms));

const { data: miesta, error } = await db
  .from("venues")
  .select("id, name, city, lat, lng, region, country")
  .not("lat", "is", null)
  .not("lng", "is", null)
  .or("region.is.null,country.is.null");
if (error) {
  console.error(error.message);
  process.exit(1);
}

let zapisane = 0;
for (const m of miesta ?? []) {
  const q = new URLSearchParams({
    format: "jsonv2",
    lat: String(m.lat),
    lon: String(m.lng),
    zoom: "8",
    addressdetails: "1",
  });
  const r = await fetch(`https://nominatim.openstreetmap.org/reverse?${q}`, {
    headers: { "User-Agent": UA, "Accept-Language": "sk" },
  });
  await pauza(1100);
  if (!r.ok) {
    console.log(`✗ ${m.name} (${m.city}): HTTP ${r.status}`);
    continue;
  }
  const a = (await r.json()).address ?? {};
  // Kraj na Slovensku = `state`; inde môže byť región len v `region`/`county`.
  const kraj = a.state || a.region || null;
  const krajina = a.country || null;
  const zmena = {
    ...(m.region ? {} : kraj ? { region: kraj } : {}),
    ...(m.country ? {} : krajina ? { country: krajina } : {}),
  };
  console.log(
    `${Object.keys(zmena).length ? "✓" : "–"} ${m.name} (${m.city}): ${kraj ?? "?"} / ${krajina ?? "?"}`,
  );
  if (nasucho || !Object.keys(zmena).length) continue;
  const { error: e } = await db.from("venues").update(zmena).eq("id", m.id);
  if (e) console.log(`  zápis zlyhal: ${e.message}`);
  else zapisane++;
}
console.log(
  `${nasucho ? "nanečisto" : "zapísané"}: ${nasucho ? (miesta ?? []).length : zapisane} z ${(miesta ?? []).length}`,
);

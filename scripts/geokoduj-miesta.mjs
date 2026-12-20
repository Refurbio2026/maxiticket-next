#!/usr/bin/env node
// Doplní súradnice miestam konania (venues.lat/lng) z OpenStreetMap (Nominatim).
//
//   node scripts/geokoduj-miesta.mjs            # len miesta bez súradníc
//   node scripts/geokoduj-miesta.mjs --nasucho  # nič nezapíše, len vypíše
//
// Posiela sa len adresa a mesto (verejné údaje miesta), nič o zákazníkoch.
// Pravidlá Nominatimu: najviac 1 dotaz/s a vlastný User-Agent.
// Poradie: ulica + mesto → názov + mesto → samotné mesto (geo_zdroj 'mesto',
// presnosť na mesto — na „v okolí“ to stačí). Ručne zadané ('rucne') neprepíše.
import { createClient } from "@supabase/supabase-js";

const nasucho = process.argv.includes("--nasucho");
// --over: prejde aj miesta so súradnicami z OSM a zmaže tie, čo sú od mesta ďalej než MAX_KM.
const over = process.argv.includes("--over");
const MAX_KM = 10;
const km = (a, b) => {
  const r = (x) => (x * Math.PI) / 180;
  const h =
    Math.sin(r(b.lat - a.lat) / 2) ** 2 +
    Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lng - a.lng) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
};
const url = process.env.SUPABASE_URL;
const kluc = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !kluc) {
  console.error("Chýba SUPABASE_URL alebo SUPABASE_SERVICE_ROLE_KEY.");
  process.exit(2);
}
const db = createClient(url, kluc, { auth: { persistSession: false } });
const UA = "eticketo-geokoder/1.0";
const pauza = (ms) => new Promise((r) => setTimeout(r, ms));
// Slovensko s rezervou — výsledok mimo neho je takmer iste omyl (rovnaké meno obce v Česku).
const mesto = (c) => (c ?? "").split(/\s+[-–]\s+/)[0].replace(/-[A-ZÁ-Ž].*$/, "").trim();
const naSlovensku = (lat, lng) => lat > 47.6 && lat < 49.7 && lng > 16.7 && lng < 22.7;

async function hladaj(params) {
  const q = new URLSearchParams({ format: "jsonv2", limit: "1", countrycodes: "sk", ...params });
  const r = await fetch(`https://nominatim.openstreetmap.org/search?${q}`, {
    headers: { "User-Agent": UA, "Accept-Language": "sk" },
  });
  await pauza(1100);
  if (r.status === 503 || r.status === 429) {
    await pauza(5000);
    return hladaj(params);
  }
  if (!r.ok) throw new Error(`Nominatim ${r.status}`);
  const [v] = await r.json();
  if (!v) return null;
  const lat = Number(v.lat), lng = Number(v.lon);
  return naSlovensku(lat, lng) ? { lat, lng } : null;
}


const strediska = new Map();
async function stredMesta(c) {
  if (!strediska.has(c)) strediska.set(c, c ? await hladaj({ city: c }) : null);
  return strediska.get(c);
}

if (over) {
  const { data: s, error: e } = await db
    .from("venues")
    .select("id, name, city, lat, lng")
    .eq("geo_zdroj", "osm");
  if (e) throw e;
  for (const m of s) {
    const stred = await stredMesta(mesto(m.city));
    const d = stred ? km(stred, m) : 0;
    if (d > MAX_KM) {
      console.log(`✗  ${m.name} (${m.city}) ${d.toFixed(0)} km od mesta — zmažem a hľadám znova`);
      if (!nasucho)
        await db.from("venues").update({ lat: null, lng: null, geo_zdroj: null, geo_at: null }).eq("id", m.id);
    }
  }
}

const { data: miesta, error } = await db
  .from("venues")
  .select("id, name, city, address, lat, geo_zdroj")
  .is("lat", null)
  .order("name");
if (error) throw error;

let ok = 0, lenMesto = 0, nic = 0;
for (const m of miesta) {
  if (m.geo_zdroj === "rucne") continue;
  const c = mesto(m.city);
  let v = null, zdroj = "osm";
  try {
    const stred = await stredMesta(c);
    // Výsledok ďalej než MAX_KM od mesta je iná obec s rovnakou ulicou — zahodiť.
    const blizko = (x) => (x && (!stred || km(stred, x) <= MAX_KM) ? x : null);
    if (m.address && !/^\d+$/.test(m.address.trim()))
      v = blizko(await hladaj({ street: m.address, city: c }));
    if (!v && m.name) v = blizko(await hladaj({ q: `${m.name.split(",")[0]}, ${c}` }));
    if (!v && stred) {
      v = stred;
      zdroj = "mesto";
    }
  } catch (e) {
    console.error(`! ${m.name}: ${e.message}`);
    continue;
  }
  if (!v) {
    nic++;
    console.log(`—  ${m.name} (${m.city}) nenájdené`);
    continue;
  }
  zdroj === "mesto" ? lenMesto++ : ok++;
  console.log(`${zdroj === "osm" ? "✓ " : "~ "} ${m.name} (${m.city}) ${v.lat.toFixed(5)}, ${v.lng.toFixed(5)}`);
  if (!nasucho) {
    const { error: e2 } = await db
      .from("venues")
      .update({ lat: v.lat, lng: v.lng, geo_zdroj: zdroj, geo_at: new Date().toISOString() })
      .eq("id", m.id)
      .is("lat", null);
    if (e2) console.error(`! zápis ${m.name}: ${e2.message}`);
  }
}
console.log(`\nadresa/názov: ${ok}, len mesto: ${lenMesto}, nenájdené: ${nic}${nasucho ? " (nasucho)" : ""}`);

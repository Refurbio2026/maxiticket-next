#!/usr/bin/env node
// Prenos umelcov zo starého webu vstupenky.maxiticket.sk do `performers`.
//
//   node scripts/import-umelcov-om.mjs            nanečisto: nič nezapíše, vypíše plán
//   node scripts/import-umelcov-om.mjs --zapis    založí / doplní umelcov a nahrá fotky
//
// Zdroj je verejné API starého webu (zoznam + detail cez seo-request). Fotka sa
// skopíruje do bucketu `event-images` (ucinkujuci/<slug>.<ext>), aby nezávisela
// od starého CDN. Umelec so zhodným menom (bez diakritiky a veľkosti písmen)
// sa nezakladá znova — len sa mu doplnia prázdne polia. Žáner sa prekladá
// zo schema.org typu (aj existujúcim, ktorí ho majú po starom anglicky).
//
// Každý beh so --zapis uloží denník do /opt/maxiticket/logs/import-umelcov-<čas>.json
// (založené id + pôvodné hodnoty doplnených polí) — podľa neho sa dá vrátiť späť.
import fs from "node:fs";
import { createClient } from "@supabase/supabase-js";

const ZAPIS = process.argv.includes("--zapis");
const API = "https://vstupenky-api.maxiticket.sk/restapi-v1";
const BUCKET = "event-images";
const ZANRE = {
  MusicGroup: "Hudba",
  TheaterGroup: "Divadlo",
  DanceGroup: "Tanec",
  PerformingGroup: "Show",
  SportsTeam: "Šport",
};

function env() {
  const out = { ...process.env };
  for (const f of ["/opt/maxiticket/.env", "/opt/maxiticket/app/.env"]) {
    if (!fs.existsSync(f)) continue;
    for (const l of fs.readFileSync(f, "utf8").split("\n")) {
      const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)$/);
      if (m && out[m[1]] === undefined) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  return out;
}
const E = env();
const db = createClient(E.SUPABASE_URL || E.VITE_SUPABASE_URL, E.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false },
});

const kluc = (s) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim().replace(/\s+/g, " ");
const slugify = (s) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

/** HTML popisu na čistý text: odseky ostanú oddelené prázdnym riadkom. */
function textZHtml(html) {
  if (!html) return "";
  return html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6])>/gi, "\n\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, 4000);
}

const bezpecnyOdkaz = (u) =>
  typeof u === "string" && /^https?:\/\/[^\s]+$/i.test(u) ? u.slice(0, 500) : null;
const pauza = (ms) => new Promise((r) => setTimeout(r, ms));

async function json(url) {
  for (let pokus = 0; pokus < 3; pokus++) {
    try {
      const r = await fetch(url, { headers: { "user-agent": "eticketo-import/1.0" } });
      if (r.ok) return await r.json();
    } catch {
      /* skúsi znova */
    }
    await pauza(1000 * (pokus + 1));
  }
  return null;
}

async function detail(seoUrl) {
  const cesta = new URL(seoUrl).pathname;
  const j = await json(
    `${API}/seo-request?url=${encodeURIComponent(`https://vstupenky-api.maxiticket.sk${cesta}`)}&lang=sk`,
  );
  return j?.performer ?? null;
}

async function nahrajFotku(url, slug) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`fotka ${r.status}`);
  const typ = r.headers.get("content-type")?.split(";")[0] ?? "image/jpeg";
  if (!/^image\/(jpeg|png|webp|gif|avif)$/.test(typ)) throw new Error(`fotka typ ${typ}`);
  const telo = Buffer.from(await r.arrayBuffer());
  if (telo.length > 5 * 1024 * 1024) throw new Error("fotka nad 5 MB");
  const ext = typ.split("/")[1].replace("jpeg", "jpg");
  const cesta = `ucinkujuci/${slug}.${ext}`;
  const { error } = await db.storage
    .from(BUCKET)
    .upload(cesta, telo, { contentType: typ, upsert: true });
  if (error) throw new Error(`upload: ${error.message}`);
  return db.storage.from(BUCKET).getPublicUrl(cesta).data.publicUrl;
}

const zoznam = (await json(`${API}/performers`))?.performers;
if (!Array.isArray(zoznam) || !zoznam.length) {
  console.error("Zoznam umelcov sa nepodarilo načítať.");
  process.exit(1);
}

const { data: nasi, error: chybaNasi } = await db
  .from("performers")
  .select("id, name, slug, genre, bio, image_url, website");
if (chybaNasi) throw chybaNasi;
const podlaMena = new Map(nasi.map((p) => [kluc(p.name), p]));
const slugy = new Set(nasi.map((p) => p.slug));

const dennik = { cas: new Date().toISOString(), zalozene: [], doplnene: [], chyby: [] };
let noveSpolu = 0;
let doplnSpolu = 0;

for (const [i, p] of zoznam.entries()) {
  const meno = String(p.name ?? "")
    .trim()
    .replace(/\s+/g, " ");
  if (!meno) continue;
  const d = await detail(p.seo_url);
  await pauza(250); // ohľaduplne k starému serveru
  const zaner = ZANRE[p.schemaType] ?? null;
  const bio = textZHtml(d?.description) || (d?.description_short ?? "").trim() || null;
  const web = bezpecnyOdkaz(d?.website) ?? bezpecnyOdkaz(d?.url_fb) ?? null;
  const fotkaZdroj = d?.image_url || p.image_url || null;
  const nas = podlaMena.get(kluc(meno));

  try {
    if (nas) {
      const zmena = {};
      if (!nas.image_url && fotkaZdroj) zmena.image_url = fotkaZdroj;
      if (!nas.bio && bio) zmena.bio = bio;
      if (!nas.website && web) zmena.website = web;
      if (zaner && (!nas.genre || ZANRE[nas.genre])) zmena.genre = zaner;
      if (!Object.keys(zmena).length) continue;
      doplnSpolu++;
      if (ZAPIS) {
        if (zmena.image_url) zmena.image_url = await nahrajFotku(zmena.image_url, nas.slug);
        const povodne = Object.fromEntries(Object.keys(zmena).map((k) => [k, nas[k] ?? null]));
        const { error } = await db.from("performers").update(zmena).eq("id", nas.id);
        if (error) throw error;
        dennik.doplnene.push({ id: nas.id, meno, povodne });
      }
    } else {
      let slug = slugify(meno) || `umelec-${p.id_performer}`;
      if (slugy.has(slug)) slug = `${slug}-${p.id_performer}`;
      slugy.add(slug);
      noveSpolu++;
      if (ZAPIS) {
        const image_url = fotkaZdroj ? await nahrajFotku(fotkaZdroj, slug) : null;
        const { data, error } = await db
          .from("performers")
          .insert({ name: meno, slug, genre: zaner, bio, website: web, image_url, active: true })
          .select("id")
          .single();
        if (error) throw error;
        dennik.zalozene.push({ id: data.id, meno, slug });
        podlaMena.set(kluc(meno), { ...data, name: meno, slug });
      }
    }
  } catch (e) {
    dennik.chyby.push({ meno, chyba: String(e?.message ?? e) });
  }
  if ((i + 1) % 50 === 0) console.log(`… ${i + 1}/${zoznam.length}`);
}

// Žáner po starom (anglický schema.org typ) aj u umelcov, ktorí v zozname neboli.
const stareZanre = nasi.filter((p) => p.genre && ZANRE[p.genre]);
if (ZAPIS) {
  for (const p of stareZanre) {
    const { error } = await db.from("performers").update({ genre: ZANRE[p.genre] }).eq("id", p.id);
    if (error) dennik.chyby.push({ meno: p.name, chyba: error.message });
    else dennik.doplnene.push({ id: p.id, meno: p.name, povodne: { genre: p.genre } });
  }
}
console.log(`Žáner preložený: ${stareZanre.length}`);
console.log(
  `${ZAPIS ? "Zapísané" : "Nanečisto"}: nových ${noveSpolu}, doplnených ${doplnSpolu}, chýb ${dennik.chyby.length}`,
);
if (dennik.chyby.length) console.log(dennik.chyby.slice(0, 10));
if (ZAPIS) {
  const f = `/opt/maxiticket/logs/import-umelcov-${dennik.cas.replace(/[:.]/g, "-")}.json`;
  fs.writeFileSync(f, JSON.stringify(dennik, null, 1));
  console.log("Denník:", f);
}

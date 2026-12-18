// Jeden sken: online sa pýta servera, bez internetu rozhodne z balíka.
//
// Do fronty na synchronizáciu idú len skeny, pri ktorých človek prešiel
// (dnu alebo von). Odmietnutý sken server nedostane — keby rozhodol inak
// (napr. zariadenie nemalo čerstvý zoznam), zapísal by „vnútri“ niekoho,
// koho pri dverách nepustili.
import * as Crypto from "expo-crypto";
import { ChybaApi, posliSken, posliSkeny } from "./api";
import {
  balik,
  najdiVstupenku,
  neodoslaneSkeny,
  nastavStav,
  oznacOdoslany,
  stavPodlaKluca,
  ulozSken,
} from "./db";
import { odtlacokKodu } from "./odtlacok";
import type { Smer, VysledokSkenu } from "./protokol";
import { presiel, rozhodniOffline, stavPoServeri } from "./rozhodnutie";

export type VysledokNaObrazovke = {
  vysledok: VysledokSkenu;
  sprava: string;
  miesto: string | null;
  offline: boolean;
};

async function prepisStav(eventDateId: string, k: string | null, vysledok: VysledokSkenu) {
  if (!k) return;
  const stary = await stavPodlaKluca(eventDateId, k);
  if (!stary) return;
  const novy = stavPoServeri(stary, vysledok);
  if (novy) await nastavStav(eventDateId, k, novy);
}

export async function skenuj(o: {
  eventDateId: string;
  kod: string;
  smer: Smer;
  zariadenie: string;
  lenOffline: boolean;
}): Promise<VysledokNaObrazovke> {
  const kod = o.kod.trim();
  const id = Crypto.randomUUID();
  const cas = new Date().toISOString();

  if (!o.lenOffline) {
    try {
      const r = await posliSken({
        id,
        event_date_id: o.eventDateId,
        kod,
        smer: o.smer,
        cas,
        zariadenie: o.zariadenie || null,
      });
      await ulozSken({
        id,
        event_date_id: o.eventDateId,
        kod,
        smer: o.smer,
        cas,
        vysledok: r.vysledok,
        sprava: r.sprava,
        miesto: r.miesto,
        k: r.k,
        offline: 0,
        odoslany: 1,
      });
      await prepisStav(o.eventDateId, r.k, r.vysledok);
      return { vysledok: r.vysledok, sprava: r.sprava, miesto: r.miesto, offline: false };
    } catch (e) {
      // Bez spojenia → rozhodne sa offline. Iná chyba (prihlásenie, prístup)
      // sa ukáže — tú offline režim nezakryje.
      if (!(e instanceof ChybaApi) || !e.siet) throw e;
    }
  }

  const b = await balik(o.eventDateId);
  if (!b) {
    return {
      vysledok: "invalid",
      sprava: "Bez internetu a bez stiahnutého zoznamu sa vstupenka nedá overiť.",
      miesto: null,
      offline: true,
    };
  }
  const v = await najdiVstupenku(o.eventDateId, await odtlacokKodu(kod));
  const r = rozhodniOffline(v, o.smer);
  if (v && r.novy) await nastavStav(o.eventDateId, v.k, r.novy);
  await ulozSken({
    id,
    event_date_id: o.eventDateId,
    kod,
    smer: o.smer,
    cas,
    vysledok: r.vysledok,
    sprava: r.sprava,
    miesto: v?.m ?? null,
    k: v?.k ?? null,
    offline: 1,
    // Odmietnuté skeny ostávajú len v zariadení (viď komentár hore).
    odoslany: presiel(r.vysledok) ? 0 : 1,
  });
  return { vysledok: r.vysledok, sprava: r.sprava, miesto: v?.m ?? null, offline: true };
}

let bezi = false;

/** Pošle offline skeny na server. Vracia počet odoslaných a rozporov. */
export async function synchronizuj(
  zariadenie: string,
): Promise<{ odoslane: number; rozpory: number }> {
  if (bezi) return { odoslane: 0, rozpory: 0 };
  bezi = true;
  let odoslane = 0;
  let rozpory = 0;
  try {
    for (;;) {
      const davka = await neodoslaneSkeny(200);
      if (!davka.length) break;
      const { vysledky } = await posliSkeny(
        davka.map((s) => ({
          id: s.id,
          event_date_id: s.event_date_id,
          kod: s.kod,
          smer: s.smer,
          cas: s.cas,
          offline_vysledok: s.vysledok,
          zariadenie: zariadenie || null,
        })),
      );
      const podlaId = new Map(vysledky.map((r) => [r.id, r]));
      let spracovane = 0;
      for (const s of davka) {
        const r = podlaId.get(s.id);
        if (!r) continue; // server ho nespracoval — skúsi sa nabudúce
        const rozpor = presiel(s.vysledok) !== presiel(r.vysledok);
        await oznacOdoslany(s.id, r.vysledok, rozpor);
        await prepisStav(s.event_date_id, r.k ?? s.k, r.vysledok);
        odoslane++;
        spracovane++;
        if (rozpor) rozpory++;
      }
      if (spracovane === 0) break;
    }
  } finally {
    bezi = false;
  }
  return { odoslane, rozpory };
}

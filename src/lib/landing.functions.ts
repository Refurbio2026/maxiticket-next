// Dáta vstupných stránok (mesto, mesto × kategória, kategória, miesto konania).
// Tenké: filtrovanie a texty sú v `landing.ts`, aby sa dali testovať.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { listEvents, type EventRecord } from "./events.functions";
import { dnesVBratislave } from "./podujatia-v-predaji.server";
import { kategoriaKluc, nazovKategorie } from "./kategorie";
import {
  klucMesta,
  nazovMiesta,
  prehlad,
  vyfiltruj,
  zakladMesta,
  zorad,
  type DruhLandingu,
} from "./landing";

const KLUC = z
  .string()
  .regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
  .max(120);

async function vsetkyVPredaji(): Promise<EventRecord[]> {
  return listEvents({ data: { limit: 500 } });
}

export type LandingData = {
  druh: DruhLandingu;
  dnes: string;
  popisky: { mesto?: string; kategoria?: string; miesto?: string };
  filter: { mesto?: string; kategoria?: string; miesto?: string };
  adresa: string | null;
  podujatia: EventRecord[];
  /** Súvisiace stránky na prelinkovanie (len tie s podujatiami). */
  suvisiace: { nazov: string; cesta: string; pocet: number }[];
};

export const landingData = createServerFn({ method: "GET" })
  .inputValidator((input) =>
    z
      .object({
        druh: z.enum(["mesto", "mesto-kategoria", "kategoria", "miesto"]),
        mesto: KLUC.optional(),
        kategoria: KLUC.optional(),
        miesto: KLUC.optional(),
      })
      .parse(input),
  )
  .handler(async ({ data }): Promise<LandingData | null> => {
    const dnes = dnesVBratislave();
    const vsetky = await vsetkyVPredaji();
    const filter = { mesto: data.mesto, kategoria: data.kategoria, miesto: data.miesto };
    const podujatia = zorad(vyfiltruj(vsetky, filter), dnes);
    if (podujatia.length === 0) return null;
    const prvy = podujatia[0];
    const popisky = {
      ...(data.mesto ? { mesto: zakladMesta(prvy.city) } : {}),
      ...(data.kategoria ? { kategoria: nazovKategorie(kategoriaKluc(prvy.category)) } : {}),
      ...(data.miesto ? { miesto: nazovMiesta(prvy.venue), mesto: zakladMesta(prvy.city) } : {}),
    };
    const adresa = data.miesto ? (podujatia.find((e) => e.address)?.address ?? null) : null;

    // Prelinkovanie: z mesta na jeho kategórie a miesta, z kategórie na mestá,
    // z miesta na mesto a kategórie v ňom.
    const celkovo = prehlad(vsetky);
    const suvisiace: LandingData["suvisiace"] = [];
    const mestoKluc = data.mesto ?? (data.miesto ? klucMesta(prvy.city) : undefined);
    if (data.druh !== "mesto" && mestoKluc) {
      const m = celkovo.mesta.find((x) => x.kluc === mestoKluc);
      if (m)
        suvisiace.push({
          nazov: `Všetko ${m.nazov}`,
          cesta: `/vstupenky/${m.kluc}`,
          pocet: m.pocet,
        });
    }
    if (mestoKluc) {
      for (const mk of celkovo.mestoKategoria.filter(
        (x) => x.mesto === mestoKluc && x.kategoria !== data.kategoria,
      ))
        suvisiace.push({
          nazov: mk.nazov,
          cesta: `/vstupenky/${mk.mesto}/${mk.kategoria}`,
          pocet: mk.pocet,
        });
      for (const mi of celkovo.miesta
        .filter((x) => x.mestoKluc === mestoKluc && x.kluc !== data.miesto)
        .slice(0, 8))
        suvisiace.push({ nazov: mi.nazov, cesta: `/miesto/${mi.kluc}`, pocet: mi.pocet });
    }
    if (data.kategoria) {
      if (data.druh !== "kategoria") {
        const k = celkovo.kategorie.find((x) => x.kluc === data.kategoria);
        if (k)
          suvisiace.push({
            nazov: `${k.nazov} na Slovensku`,
            cesta: `/kategoria/${k.kluc}`,
            pocet: k.pocet,
          });
      }
      for (const mk of celkovo.mestoKategoria
        .filter((x) => x.kategoria === data.kategoria && x.mesto !== mestoKluc)
        .slice(0, 10))
        suvisiace.push({
          nazov: mk.nazov,
          cesta: `/vstupenky/${mk.mesto}/${mk.kategoria}`,
          pocet: mk.pocet,
        });
    }
    return { druh: data.druh, dnes, popisky, filter, adresa, podujatia, suvisiace };
  });

/** Prehľad pre rozcestník /vstupenky a sitemapu. */
export const landingPrehlad = createServerFn({ method: "GET" }).handler(async () => {
  const vsetky = await vsetkyVPredaji();
  return { ...prehlad(vsetky), spolu: vsetky.length };
});

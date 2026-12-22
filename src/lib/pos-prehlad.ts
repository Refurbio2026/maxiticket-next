// Denný a mesačný prehľad predaja: pokladňa podľa spôsobu platby a online
// predaj vedľa seba. Čistý výpočet bez databázy — volá ho server
// (`pos-prehlad.server.ts`) aj testy.
//
// Objednávka patrí do obdobia podľa **času zaplatenia** (`paid_at`) v slovenskom
// čase. Brutto zahŕňa aj neskôr vrátené objednávky, vrátená suma sa ukazuje
// zvlášť a netto = brutto − vrátené — rovnako ako vo vyúčtovaní organizátorov.
// Storno z pokladne je refund celej objednávky, takže sa správa rovnako.

export type DruhPredaja = "cash" | "card" | "transfer" | "free" | "online";

export const DRUHY_PREDAJA: { id: DruhPredaja; nazov: string }[] = [
  { id: "cash", nazov: "Pokladňa – hotovosť" },
  { id: "card", nazov: "Pokladňa – platobný terminál" },
  { id: "transfer", nazov: "Pokladňa – prevod" },
  { id: "free", nazov: "Pokladňa – zdarma" },
  { id: "online", nazov: "Online predaj (web)" },
];

export type ObjednavkaPrehladu = {
  id: string;
  channel: string | null;
  payment_method: string | null;
  status: string;
  total_amount: number;
  refunded_amount: number | null;
  /** ISO čas zaplatenia. */
  paid_at: string;
};

export type RiadokPrehladu = {
  druh: DruhPredaja;
  nazov: string;
  objednavky: number;
  /** Vydané vstupenky (aj neskôr vrátené). */
  vstupenky: number;
  /** Vstupenky, ktoré platia (bez vrátených). */
  platne: number;
  brutto: number;
  vratene: number;
  netto: number;
};

export type DenPrehladu = {
  /** `YYYY-MM-DD` v slovenskom čase. */
  den: string;
  vstupenky: number;
  /** Netto podľa druhu predaja. */
  sumy: Record<DruhPredaja, number>;
  spolu: number;
};

export type Prehlad = {
  riadky: RiadokPrehladu[];
  spolu: Omit<RiadokPrehladu, "druh" | "nazov">;
  /** Len pre mesačný prehľad (pri dennom je prázdne). */
  dni: DenPrehladu[];
};

const r2 = (n: number) => Math.round(n * 100) / 100;

/** Pokladňa podľa spôsobu platby, všetko ostatné je online. */
export function druhObjednavky(
  o: Pick<ObjednavkaPrehladu, "channel" | "payment_method">,
): DruhPredaja {
  if (o.channel !== "pos") return "online";
  const m = o.payment_method;
  return m === "card" || m === "transfer" || m === "free" ? m : "cash";
}

/** Deň v slovenskom čase z ISO času. */
export function denVBratislave(iso: string): string {
  return new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" });
}

/** Všetky dni mesiaca `YYYY-MM`. */
export function dniMesiaca(mesiac: string): string[] {
  const [y, m] = mesiac.split("-").map(Number);
  const pocet = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: pocet }, (_, i) => `${mesiac}-${String(i + 1).padStart(2, "0")}`);
}

const prazdneSumy = (): Record<DruhPredaja, number> => ({
  cash: 0,
  card: 0,
  transfer: 0,
  free: 0,
  online: 0,
});

/**
 * Zostaví prehľad. `vstupenky` je počet vydaných a platných vstupeniek na
 * objednávku. Pri `mesiac` doplní rozpis po dňoch (aj dni bez predaja).
 */
export function zostavPrehlad(
  objednavky: ObjednavkaPrehladu[],
  vstupenky: Map<string, { vydane: number; platne: number }>,
  mesiac?: string,
): Prehlad {
  const riadky = new Map<DruhPredaja, RiadokPrehladu>(
    DRUHY_PREDAJA.map((d) => [
      d.id,
      {
        druh: d.id,
        nazov: d.nazov,
        objednavky: 0,
        vstupenky: 0,
        platne: 0,
        brutto: 0,
        vratene: 0,
        netto: 0,
      },
    ]),
  );
  const dni = new Map<string, DenPrehladu>(
    (mesiac ? dniMesiaca(mesiac) : []).map((den) => [
      den,
      { den, vstupenky: 0, sumy: prazdneSumy(), spolu: 0 },
    ]),
  );

  for (const o of objednavky) {
    const druh = druhObjednavky(o);
    const r = riadky.get(druh)!;
    const brutto = Number(o.total_amount || 0);
    // Stav `refunded` bez sumy (staršie storno z pokladne) = vrátené celé.
    const vratene = Math.min(
      brutto,
      o.refunded_amount != null && Number(o.refunded_amount) > 0
        ? Number(o.refunded_amount)
        : o.status === "refunded"
          ? brutto
          : 0,
    );
    const v = vstupenky.get(o.id) ?? { vydane: 0, platne: 0 };
    r.objednavky += 1;
    r.vstupenky += v.vydane;
    r.platne += v.platne;
    r.brutto += brutto;
    r.vratene += vratene;

    const d = dni.get(denVBratislave(o.paid_at));
    if (d) {
      d.vstupenky += v.platne;
      d.sumy[druh] += brutto - vratene;
    }
  }

  const zoznam = [...riadky.values()].map((r) => ({
    ...r,
    brutto: r2(r.brutto),
    vratene: r2(r.vratene),
    netto: r2(r.brutto - r.vratene),
  }));
  const spolu = zoznam.reduce(
    (s, r) => ({
      objednavky: s.objednavky + r.objednavky,
      vstupenky: s.vstupenky + r.vstupenky,
      platne: s.platne + r.platne,
      brutto: r2(s.brutto + r.brutto),
      vratene: r2(s.vratene + r.vratene),
      netto: r2(s.netto + r.netto),
    }),
    { objednavky: 0, vstupenky: 0, platne: 0, brutto: 0, vratene: 0, netto: 0 },
  );
  return {
    riadky: zoznam,
    spolu,
    dni: [...dni.values()].map((d) => {
      const sumy = Object.fromEntries(Object.entries(d.sumy).map(([k, v]) => [k, r2(v)])) as Record<
        DruhPredaja,
        number
      >;
      return { ...d, sumy, spolu: r2(Object.values(sumy).reduce((a, b) => a + b, 0)) };
    }),
  };
}

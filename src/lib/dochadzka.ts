// Dochádzka — čisté pomocníky (bez databázy), používa ich server aj prehliadač.
//
// Deň aj časy sú v Europe/Bratislava: zamestnanec príde o 8:00 slovenského
// času aj v lete, aj v zime, a tak to má byť aj v prehľade.

const ZONA = "Europe/Bratislava";

/** Dnešný (alebo daný) deň v Bratislave ako `YYYY-MM-DD`. */
export function denBa(kedy: Date = new Date()): string {
  return kedy.toLocaleDateString("sv-SE", { timeZone: ZONA });
}

/** Čas `HH:MM` v Bratislave pre ISO časovú značku; prázdne pre `null`. */
export function casBa(iso: string | null | undefined): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("sk-SK", {
    timeZone: ZONA,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/** Posun Bratislavy voči UTC v minútach v danom okamihu (60 alebo 120). */
function posunMinut(utcMs: number): number {
  const casti = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONA,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(new Date(utcMs));
  const h = (t: string) => Number(casti.find((p) => p.type === t)?.value);
  const ako = Date.UTC(h("year"), h("month") - 1, h("day"), h("hour"), h("minute"));
  return Math.round((ako - utcMs) / 60_000);
}

/**
 * `den` (`YYYY-MM-DD`) + `cas` (`HH:MM`) v Bratislave → ISO v UTC.
 * Vráti `null` pri nesprávnom tvare.
 */
export function bratislavaNaIso(den: string, cas: string): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(den);
  const c = /^(\d{1,2}):(\d{2})$/.exec(cas.trim());
  if (!d || !c) return null;
  const hod = Number(c[1]);
  const min = Number(c[2]);
  if (hod > 23 || min > 59) return null;
  const naivne = Date.UTC(Number(d[1]), Number(d[2]) - 1, Number(d[3]), hod, min);
  // Dvakrát: posun sa môže líšiť medzi naivným a skutočným okamihom (prechod času).
  let utc = naivne - posunMinut(naivne) * 60_000;
  utc = naivne - posunMinut(utc) * 60_000;
  return new Date(utc).toISOString();
}

/** Odpracované hodiny medzi príchodom a odchodom (na dve desatinné miesta). */
export function hodiny(prichod: string | null, odchod: string | null): number | null {
  if (!prichod || !odchod) return null;
  const ms = Date.parse(odchod) - Date.parse(prichod);
  if (!Number.isFinite(ms) || ms < 0) return null;
  return Math.round((ms / 3_600_000) * 100) / 100;
}

/** `7,5` → „7 h 30 min“. */
export function popisHodin(h: number | null): string {
  if (h === null) return "—";
  const celkom = Math.round(h * 60);
  const hod = Math.floor(celkom / 60);
  const min = celkom % 60;
  return min ? `${hod} h ${min} min` : `${hod} h`;
}

/** Hranice mesiaca `YYYY-MM` ako dni `[od, do]` vrátane. */
export function dniMesiaca(mesiac: string): { od: string; do: string } {
  const [y, m] = mesiac.split("-").map(Number);
  const posledny = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return { od: `${mesiac}-01`, do: `${mesiac}-${String(posledny).padStart(2, "0")}` };
}

/** Kľúč v localStorage: zamestnanec dnes okno príchodu odložil („Neskôr“). */
export function klucOdlozenia(userId: string): string {
  return `eticketo-dochadzka-odlozene:${userId}`;
}

export type ZaznamDochadzky = {
  id: string;
  user_id: string;
  den: string;
  prichod_at: string | null;
  odchod_at: string | null;
  suhrn: string | null;
  poznamka: string | null;
  upravil: string | null;
  /** Cesty fotiek v súkromnom buckete `dochadzka-fotky`. */
  fotky: string[];
  /** Podpísané odkazy na fotky (platia 15 min), len v odpovedi servera. */
  fotkyUrl?: string[];
};

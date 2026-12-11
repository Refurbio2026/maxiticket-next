// Log na stdout v štýle sync-om: čas, úroveň, provider. Cron ho presmeruje do súboru.

const uroven = { debug: 10, info: 20, warn: 30, error: 40 } as const;
type Uroven = keyof typeof uroven;
const prah = uroven[(process.env.EXTERNAL_SYNC_LOG_LEVEL as Uroven) ?? "info"] ?? uroven.info;

export type Log = Record<Uroven, (sprava: string, detail?: unknown) => void>;

export function logger(kanal: string): Log {
  const zapis = (u: Uroven) => (sprava: string, detail?: unknown) => {
    if (uroven[u] < prah) return;
    const d = detail === undefined ? "" : " " + JSON.stringify(detail);
    const riadok = `${new Date().toISOString()} [${u.toUpperCase()}] [${kanal}] ${sprava}${d}`;
    if (u === "error" || u === "warn") console.error(riadok);
    else console.log(riadok);
  };
  return { debug: zapis("debug"), info: zapis("info"), warn: zapis("warn"), error: zapis("error") };
}

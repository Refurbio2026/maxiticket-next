// Výber podujatia v pokladni. Organizátor s desiatkami podujatí ich mal
// v jednom chaotickom zozname; tu sú zoradené podľa najbližšieho termínu,
// ktorý sa dá predať, rozdelené na Dnes / Tento týždeň / Neskôr a dajú sa
// vyhľadať. Podujatia bez predajného termínu (odohrané, vypredané) sú skryté.
import { useMemo, useState } from "react";
import { Calendar, MapPin, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { predajNaPokladni } from "@/lib/stav-terminu";
import type { EventRecord } from "@/lib/events.functions";
import { cn } from "@/lib/utils";
import { useI18n } from "@/hooks/use-i18n";

type Skupina = "dnes" | "tyzden" | "neskor";

const NAZOV_SKUPINY: Record<Skupina, string> = {
  dnes: "Dnes",
  tyzden: "Najbližších 7 dní",
  neskor: "Neskôr",
};

const dnesBa = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" });

function plusDni(den: string, n: number): string {
  const d = new Date(`${den}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const skDatum = (d: string) => `${Number(d.slice(8))}. ${Number(d.slice(5, 7))}. ${d.slice(0, 4)}`;

export type PolozkaPodujatia = {
  event: EventRecord;
  /** Najbližší termín, ktorý sa dá predať v pokladni. */
  najblizsi: { event_date: string; event_time: string } | null;
  terminov: number;
};

/** Podujatia s predajným termínom, zoradené od najbližšieho. Exportované kvôli testu. */
export function zoradPreKasu(events: EventRecord[], dnes = dnesBa()): PolozkaPodujatia[] {
  return events
    .map((event) => {
      const terminy = (event.dates ?? [])
        .filter((d) => predajNaPokladni(d.status) && d.event_date >= dnes)
        .sort((a, b) =>
          `${a.event_date} ${a.event_time}`.localeCompare(`${b.event_date} ${b.event_time}`),
        );
      return { event, najblizsi: terminy[0] ?? null, terminov: terminy.length };
    })
    .filter((p) => p.najblizsi && p.event.status !== "cancelled")
    .sort((a, b) =>
      `${a.najblizsi!.event_date} ${a.najblizsi!.event_time}`.localeCompare(
        `${b.najblizsi!.event_date} ${b.najblizsi!.event_time}`,
      ),
    );
}

function skupina(den: string, dnes: string): Skupina {
  if (den === dnes) return "dnes";
  return den <= plusDni(dnes, 7) ? "tyzden" : "neskor";
}

export function VyberPodujatiaPokladne({
  events,
  vybrane,
  onVyber,
  kompaktne = false,
}: {
  events: EventRecord[];
  vybrane: string;
  onVyber: (id: string) => void;
  /** V otvorenej pokladni: nižšia výška, posúva sa. */
  kompaktne?: boolean;
}) {
  const { t } = useI18n();
  const [hladaj, setHladaj] = useState("");
  const dnes = dnesBa();
  const zoznam = useMemo(() => zoradPreKasu(events, dnes), [events, dnes]);
  const skryte = events.length - zoznam.length;

  const filtrovane = useMemo(() => {
    const q = hladaj
      .trim()
      .toLowerCase()
      .normalize("NFD")
      .replace(/\p{Diacritic}/gu, "");
    if (!q) return zoznam;
    return zoznam.filter((p) =>
      `${p.event.title} ${p.event.venue} ${p.event.city}`
        .toLowerCase()
        .normalize("NFD")
        .replace(/\p{Diacritic}/gu, "")
        .includes(q),
    );
  }, [zoznam, hladaj]);

  const poSkupinach = (["dnes", "tyzden", "neskor"] as Skupina[])
    .map((s) => ({
      s,
      polozky: filtrovane.filter((p) => skupina(p.najblizsi!.event_date, dnes) === s),
    }))
    .filter((g) => g.polozky.length > 0);

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="size-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={hladaj}
          onChange={(e) => setHladaj(e.target.value)}
          placeholder={t("ui.hladat_podujatie_miesto_mesto")}
          className="pl-9 h-10"
        />
      </div>

      <div className={cn("space-y-4", kompaktne && "max-h-[340px] overflow-y-auto pr-1")}>
        {poSkupinach.length === 0 && (
          <p className="text-sm text-muted-foreground py-4 text-center">
            {zoznam.length === 0
              ? t("ui.ziadne_podujatie_nema_termin_ktory_sa_da_pre")
              : t("ui.nic_sa_nenaslo")}
          </p>
        )}
        {poSkupinach.map(({ s, polozky }) => (
          <div key={s}>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground mb-1.5">
              {NAZOV_SKUPINY[s]} · {polozky.length}
            </div>
            <div className="divide-y divide-border/40 rounded-lg border border-border/50 overflow-hidden">
              {polozky.map(({ event: e, najblizsi, terminov }) => (
                <button
                  key={e.id}
                  type="button"
                  onClick={() => onVyber(e.id)}
                  className={cn(
                    "w-full flex items-center gap-3 px-3 py-2.5 text-left transition",
                    vybrane === e.id ? "bg-primary/15" : "bg-background hover:bg-muted/50",
                  )}
                >
                  <div className="w-16 shrink-0 text-center">
                    <div className="text-sm font-semibold tabular-nums">
                      {skDatum(najblizsi!.event_date).replace(/ \d{4}$/, "")}
                    </div>
                    <div className="text-[11px] text-muted-foreground tabular-nums">
                      {najblizsi!.event_time?.slice(0, 5)}
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-medium truncate flex items-center gap-2">
                      <span className="truncate">{e.title}</span>
                      {e.status === "draft" && (
                        <Badge variant="outline" className="text-[10px] shrink-0">
                          {t("ui.koncept_e18c")}
                        </Badge>
                      )}
                    </div>
                    <div className="text-[11px] text-muted-foreground flex items-center gap-1 truncate">
                      <MapPin className="size-3 shrink-0" />
                      <span className="truncate">
                        {[e.venue, e.city].filter(Boolean).join(", ")}
                      </span>
                      {terminov > 1 && (
                        <span className="shrink-0 flex items-center gap-1 ml-1">
                          <Calendar className="size-3" />{" "}
                          {t("ui.x_terminy", { terminov: terminov })}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      {skryte > 0 && (
        <p className="text-[11px] text-muted-foreground">
          {t("ui.skryte_x_podujati_bez_terminu_na_predaj_odoh", { skryte: skryte })}
        </p>
      )}
    </div>
  );
}

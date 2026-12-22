// Označovanie riadkov a hromadné akcie — spoločné pre všetky zoznamy.
//
// Hromadná akcia volá pre každú položku TÚ ISTÚ serverovú funkciu ako
// jednotlivé tlačidlo v riadku. Platia teda všetky doterajšie pravidlá —
// kategória, ktorú používa podujatie, sa nezmaže, len deaktivuje; miesto
// s podujatiami server odmietne a pod. Nič sa tu neobchádza, len opakuje.
//
// Položky sa spracúvajú po jednej (nie paralelne): zmazanie často kontroluje
// väzby a súbežné volania by si mohli navzájom zmeniť stav pod rukami.
// Na konci sa ukáže súhrn — čo prešlo, čo sa namiesto zmazania len
// deaktivovalo a čo zlyhalo aj s dôvodom od servera.
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Download, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useI18n } from "@/hooks/use-i18n";
import { stiahniCsv, zostavCsv, type StlpecExportu } from "@/lib/csv";
import { errorMessage } from "@/lib/error-message";

export type Vyber<T> = {
  oznacene: Set<string>;
  oznaceneRiadky: T[];
  jeOznaceny: (id: string) => boolean;
  prepni: (id: string) => void;
  prepniVsetky: () => void;
  vsetky: boolean;
  niektore: boolean;
  zrus: () => void;
};

/** Stav výberu nad zoznamom. Riadky, ktoré zo zoznamu zmizli, sa z výberu vyhodia. */
export function useVyber<T>(riadky: T[], idRiadku: (r: T) => string): Vyber<T> {
  const [oznacene, setOznacene] = useState<Set<string>>(new Set());
  const ids = useMemo(() => riadky.map(idRiadku), [riadky, idRiadku]);

  useEffect(() => {
    setOznacene((s) => {
      const platne = new Set(ids);
      const nove = new Set([...s].filter((id) => platne.has(id)));
      return nove.size === s.size ? s : nove;
    });
  }, [ids]);

  const vsetky = ids.length > 0 && ids.every((id) => oznacene.has(id));
  return {
    oznacene,
    oznaceneRiadky: riadky.filter((r) => oznacene.has(idRiadku(r))),
    jeOznaceny: (id) => oznacene.has(id),
    prepni: (id) =>
      setOznacene((s) => {
        const n = new Set(s);
        if (n.has(id)) n.delete(id);
        else n.add(id);
        return n;
      }),
    prepniVsetky: () => setOznacene(vsetky ? new Set() : new Set(ids)),
    vsetky,
    niektore: oznacene.size > 0 && !vsetky,
    zrus: () => setOznacene(new Set()),
  };
}

export function VyberVsetky<T>({ vyber }: { vyber: Vyber<T> }) {
  const { t } = useI18n();
  return (
    <Checkbox
      checked={vyber.vsetky ? true : vyber.niektore ? "indeterminate" : false}
      onCheckedChange={vyber.prepniVsetky}
      aria-label={t("hromadne.oznacitVsetko")}
    />
  );
}

export function VyberRiadok<T>({ vyber, id }: { vyber: Vyber<T>; id: string }) {
  const { t } = useI18n();
  return (
    <Checkbox
      checked={vyber.jeOznaceny(id)}
      onCheckedChange={() => vyber.prepni(id)}
      aria-label={t("hromadne.oznacit")}
      onClick={(e) => e.stopPropagation()}
    />
  );
}

export type { StlpecExportu };

export type HromadnaAkcia<T> = {
  id: string;
  nazov: string;
  ikona?: ReactNode;
  /** Červené tlačidlo a povinné potvrdenie. */
  nebezpecna?: boolean;
  /** Text potvrdenia; bez neho sa akcia spustí hneď. */
  potvrdenie?: (pocet: number) => string;
  /**
   * Akcia pre jednu položku. Môže vrátiť poznámku (napr. „deaktivovaná
   * namiesto zmazania") — v súhrne sa zoskupí. Chyba = neúspech s dôvodom.
   */
  spusti: (riadok: T) => Promise<string | void>;
  /**
   * Akcia nad celým výberom naraz (napr. jeden súbor za všetky riadky).
   * Keď je zadaná, `spusti` sa nevolá a výber ostáva — o ďalšom rozhoduje volajúci.
   */
  naCelyVyber?: (riadky: T[]) => void;
};

type Vysledok = {
  ok: number;
  poznamky: Map<string, number>;
  chyby: { nazov: string; dovod: string }[];
};

export function HromadnaLista<T>({
  vyber,
  akcie = [],
  nazovRiadku,
  export: exp,
  onHotovo,
}: {
  vyber: Vyber<T>;
  akcie?: HromadnaAkcia<T>[];
  /** Ako sa riadok volá v súhrne chýb. */
  nazovRiadku: (r: T) => string;
  export?: { subor: string; stlpce: StlpecExportu<T>[] };
  /** Po dokončení — typicky obnovenie zoznamu. */
  onHotovo?: () => void;
}) {
  const { t } = useI18n();
  const [potvrdzuje, setPotvrdzuje] = useState<HromadnaAkcia<T> | null>(null);
  const [bezi, setBezi] = useState<{ akcia: string; hotovo: number; spolu: number } | null>(null);
  const [vysledok, setVysledok] = useState<(Vysledok & { akcia: string }) | null>(null);
  const pocet = vyber.oznacene.size;

  const spusti = async (a: HromadnaAkcia<T>) => {
    const riadky = vyber.oznaceneRiadky;
    const v: Vysledok = { ok: 0, poznamky: new Map(), chyby: [] };
    setBezi({ akcia: a.nazov, hotovo: 0, spolu: riadky.length });
    for (const [i, r] of riadky.entries()) {
      try {
        const poznamka = await a.spusti(r);
        v.ok += 1;
        if (poznamka) v.poznamky.set(poznamka, (v.poznamky.get(poznamka) ?? 0) + 1);
      } catch (err) {
        v.chyby.push({ nazov: nazovRiadku(r), dovod: errorMessage(err) });
      }
      setBezi({ akcia: a.nazov, hotovo: i + 1, spolu: riadky.length });
    }
    setBezi(null);
    setVysledok({ ...v, akcia: a.nazov });
    vyber.zrus();
    onHotovo?.();
  };

  const exportuj = () => {
    if (!exp) return;
    stiahniCsv(`${exp.subor}.csv`, zostavCsv(vyber.oznaceneRiadky, exp.stlpce));
  };

  return (
    <>
      {(pocet > 0 || bezi) && (
        <div className="fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
          <div className="flex max-w-full flex-wrap items-center gap-2 rounded-xl border border-border bg-popover/95 p-2 pl-4 shadow-lg backdrop-blur">
            {bezi ? (
              <span className="flex items-center gap-2 text-sm">
                <Loader2 className="size-4 animate-spin" />
                {bezi.akcia}: {bezi.hotovo} / {bezi.spolu}
              </span>
            ) : (
              <>
                <span className="text-sm font-medium">{t("hromadne.oznacene", { n: pocet })}</span>
                {exp && (
                  <Button size="sm" variant="outline" className="gap-1.5" onClick={exportuj}>
                    <Download className="size-3.5" /> {t("hromadne.export")}
                  </Button>
                )}
                {akcie.map((a) => (
                  <Button
                    key={a.id}
                    size="sm"
                    variant={a.nebezpecna ? "destructive" : "outline"}
                    className="gap-1.5"
                    onClick={() =>
                      a.naCelyVyber
                        ? a.naCelyVyber(vyber.oznaceneRiadky)
                        : a.potvrdenie
                          ? setPotvrdzuje(a)
                          : void spusti(a)
                    }
                  >
                    {a.ikona}
                    {a.nazov}
                  </Button>
                ))}
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-8"
                  onClick={vyber.zrus}
                  title={t("hromadne.zrusitVyber")}
                >
                  <X className="size-4" />
                </Button>
              </>
            )}
          </div>
        </div>
      )}

      <AlertDialog open={!!potvrdzuje} onOpenChange={(o) => !o && setPotvrdzuje(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{potvrdzuje?.nazov}</AlertDialogTitle>
            <AlertDialogDescription>{potvrdzuje?.potvrdenie?.(pocet)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("hromadne.zrusit")}</AlertDialogCancel>
            <AlertDialogAction
              className={
                potvrdzuje?.nebezpecna
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : ""
              }
              onClick={() => {
                const a = potvrdzuje;
                setPotvrdzuje(null);
                if (a) void spusti(a);
              }}
            >
              {potvrdzuje?.nazov}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!vysledok} onOpenChange={(o) => !o && setVysledok(null)}>
        <AlertDialogContent className="max-h-[85vh] overflow-y-auto">
          <AlertDialogHeader>
            <AlertDialogTitle>{vysledok?.akcia}</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2 text-sm">
                <p>{t("hromadne.hotovo", { n: vysledok?.ok ?? 0 })}</p>
                {[...(vysledok?.poznamky ?? new Map()).entries()].map(([p, n]) => (
                  <p key={p}>
                    {p}: {n}
                  </p>
                ))}
                {(vysledok?.chyby.length ?? 0) > 0 && (
                  <div>
                    <p className="font-medium text-destructive">
                      {t("hromadne.nepodarilo", { n: vysledok!.chyby.length })}
                    </p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-5">
                      {vysledok!.chyby.map((c, i) => (
                        <li key={i}>
                          <span className="font-medium">{c.nazov}</span> — {c.dovod}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogAction onClick={() => setVysledok(null)}>{t("ui.ok")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

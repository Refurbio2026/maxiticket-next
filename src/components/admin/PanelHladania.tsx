// Spoločný panel nad zoznamami adminu: hľadanie, ľubovoľné filtre (Select),
// rozsah dátumov a počet nájdených. Stav drží stránka — panel je len vzhľad,
// aby sa dal dať aj nad zoznam, ktorý filtruje server.
import { Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useI18n } from "@/hooks/use-i18n";

export const VSETKO = "__vsetko__";

export type FilterPanela = {
  kluc: string;
  nazov: string;
  hodnota: string;
  zmen: (v: string) => void;
  moznosti: { value: string; label: string }[];
};

export function PanelHladania({
  hladaj,
  zmenHladaj,
  placeholder = "Hľadať…",
  filtre = [],
  datumy,
  pocet,
  spolu,
}: {
  hladaj: string;
  zmenHladaj: (v: string) => void;
  placeholder?: string;
  filtre?: FilterPanela[];
  datumy?: {
    od: string;
    po: string;
    zmenOd: (v: string) => void;
    zmenPo: (v: string) => void;
    nazov?: string;
  };
  /** Počet zobrazených / celkový — ukáže „12 z 340“. */
  pocet?: number;
  spolu?: number;
}) {
  const { t } = useI18n();
  const aktivne =
    !!hladaj || filtre.some((f) => f.hodnota !== VSETKO) || !!datumy?.od || !!datumy?.po;
  const zrus = () => {
    zmenHladaj("");
    filtre.forEach((f) => f.zmen(VSETKO));
    datumy?.zmenOd("");
    datumy?.zmenPo("");
  };
  return (
    <div className="flex flex-wrap items-end gap-2">
      <div className="relative min-w-[220px] flex-1 max-w-sm">
        <Search className="absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={hladaj}
          onChange={(e) => zmenHladaj(e.target.value)}
          placeholder={placeholder}
          className="pl-8"
          aria-label={t("ui.hladat")}
        />
      </div>
      {filtre.map((f) => (
        <Select key={f.kluc} value={f.hodnota} onValueChange={f.zmen}>
          <SelectTrigger className="w-auto min-w-[150px]" aria-label={f.nazov}>
            <SelectValue placeholder={f.nazov} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={VSETKO}>{t("ui.x_vsetko", { nazov: f.nazov })}</SelectItem>
            {f.moznosti.map((m) => (
              <SelectItem key={m.value} value={m.value}>
                {m.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ))}
      {datumy && (
        <div className="flex items-center gap-1 text-sm text-muted-foreground">
          <span>{datumy.nazov ?? t("ui.datum_1d71")}</span>
          <Input
            type="date"
            value={datumy.od}
            onChange={(e) => datumy.zmenOd(e.target.value)}
            className="w-[150px]"
            aria-label={t("ui.od")}
          />
          <span>–</span>
          <Input
            type="date"
            value={datumy.po}
            onChange={(e) => datumy.zmenPo(e.target.value)}
            className="w-[150px]"
            aria-label={t("ui.do")}
          />
        </div>
      )}
      {aktivne && (
        <Button variant="ghost" size="sm" onClick={zrus}>
          <X className="mr-1 size-4" /> {t("ui.zrusit_filtre")}
        </Button>
      )}
      {pocet !== undefined && (
        <span className="ml-auto text-sm text-muted-foreground">
          {spolu !== undefined && spolu !== pocet ? `${pocet} z ${spolu}` : `${pocet}`}
        </span>
      )}
    </div>
  );
}

/** Možnosti filtra z hodnôt v dátach (unikátne, zoradené). */
export function moznostiZ<T>(
  riadky: T[],
  hodnota: (r: T) => string | null | undefined,
  popis?: (v: string) => string,
) {
  const v = [...new Set(riadky.map(hodnota).filter((x): x is string => !!x))].sort((a, b) =>
    a.localeCompare(b, "sk"),
  );
  return v.map((x) => ({ value: x, label: popis ? popis(x) : x }));
}

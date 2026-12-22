// Cenové kategórie organizátora (ZŤP, dieťa, študent, senior…) — pokladník
// ich vyberá pri vstupenke na ktorékoľvek podujatie. Zľava je v % z ceny
// sedadla, resp. základnej ceny podujatia; cenu záväzne počíta server.
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  listPosKategorie,
  ulozPosKategoriu,
  zmazPosKategoriu,
  type PosKategoria,
} from "@/lib/pos.functions";
import { useI18n } from "@/hooks/use-i18n";

const NAVRHY = ["ZŤP", "ZŤP/S sprievod", "Dieťa", "Študent", "Senior", "Rodinné"];

export function CenoveKategorieCard() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const nacitaj = useServerFn(listPosKategorie);
  const uloz = useServerFn(ulozPosKategoriu);
  const zmaz = useServerFn(zmazPosKategoriu);
  const q = useQuery({ queryKey: ["pos-kategorie", "me"], queryFn: () => nacitaj({ data: {} }) });
  const [nazov, setNazov] = useState("");
  const [pct, setPct] = useState("");

  const obnov = () => qc.invalidateQueries({ queryKey: ["pos-kategorie"] });
  const pridat = useMutation({
    mutationFn: () => {
      const z = Number(pct.replace(",", "."));
      if (!nazov.trim()) throw new Error("Zadaj názov kategórie.");
      if (!Number.isFinite(z) || z < 0 || z > 100) throw new Error("Zľava musí byť 0 – 100 %.");
      return uloz({
        data: { nazov: nazov.trim(), zlava_pct: z, poradie: (q.data?.length ?? 0) * 10 },
      });
    },
    onSuccess: () => {
      setNazov("");
      setPct("");
      obnov();
      toast.success(t("ui.kategoria_pridana"));
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.ulozenie_zlyhalo")),
  });
  const prepni = useMutation({
    mutationFn: (k: PosKategoria) =>
      uloz({
        data: {
          id: k.id,
          nazov: k.nazov,
          zlava_pct: k.zlava_pct,
          poradie: k.poradie,
          aktivna: !k.aktivna,
        },
      }),
    onSuccess: obnov,
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.ulozenie_zlyhalo")),
  });
  const odstran = useMutation({
    mutationFn: (k: PosKategoria) => zmaz({ data: { id: k.id } }),
    onSuccess: (r) => {
      obnov();
      toast.success(
        r.vypnuta ? t("ui.kategoria_sa_uz_predavala_bola_vypnuta") : t("ui.kategoria_zmazana"),
      );
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.zmazanie_zlyhalo")),
  });

  const kategorie = q.data ?? [];
  return (
    <Card className="p-5 bg-card/60 border-border/50 space-y-4">
      <div>
        <h2 className="font-display text-xl font-semibold">{t("ui.cenove_kategorie")}</h2>
        <p className="text-xs text-muted-foreground mt-0.5">
          {t("ui.ztp_dieta_student_pokladnik_ich_vyberie_pri_")}
        </p>
      </div>

      {kategorie.length > 0 && (
        <div className="divide-y divide-border/40 rounded-lg border border-border/50">
          {kategorie.map((k) => (
            <div key={k.id} className="flex items-center gap-3 px-3 py-2">
              <div className={`flex-1 ${k.aktivna ? "" : "text-muted-foreground line-through"}`}>
                <span className="font-medium">{k.nazov}</span>
                <span className="text-sm text-muted-foreground ml-2">
                  −{k.zlava_pct.toLocaleString("sk-SK")} %
                </span>
              </div>
              <Button size="sm" variant="ghost" onClick={() => prepni.mutate(k)}>
                {k.aktivna ? t("ui.vypnut") : t("ui.zapnut")}
              </Button>
              <Button
                size="icon"
                variant="ghost"
                className="size-8 text-destructive"
                aria-label={t("ui.zmazat_x", { nazov: k.nazov })}
                onClick={() =>
                  confirm(t("ui.zmazat_kategoriu_x_f579", { nazov: k.nazov })) && odstran.mutate(k)
                }
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-end gap-2">
        <div className="flex-1 min-w-[160px]">
          <div className="text-xs text-muted-foreground mb-1">{t("ui.nazov")}</div>
          <Input
            value={nazov}
            maxLength={60}
            list="navrhy-kategorii"
            placeholder={t("ui.napr_ztp")}
            onChange={(e) => setNazov(e.target.value)}
          />
          <datalist id="navrhy-kategorii">
            {NAVRHY.map((n) => (
              <option key={n} value={n} />
            ))}
          </datalist>
        </div>
        <div className="w-28">
          <div className="text-xs text-muted-foreground mb-1">{t("ui.zlava_ef10")}</div>
          <Input
            inputMode="decimal"
            value={pct}
            placeholder="50"
            onChange={(e) => setPct(e.target.value)}
          />
        </div>
        <Button onClick={() => pridat.mutate()} disabled={pridat.isPending}>
          {pridat.isPending ? (
            <Loader2 className="size-4 mr-1.5 animate-spin" />
          ) : (
            <Plus className="size-4 mr-1.5" />
          )}
          {t("ui.pridat")}
        </Button>
      </div>
      <p className="text-[11px] text-muted-foreground">
        {t("ui.zlava_100_vstupenka_zadarmo_napr_sprievod_zt")}
      </p>
    </Card>
  );
}

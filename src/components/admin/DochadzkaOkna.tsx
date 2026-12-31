// Okná dochádzky pre zamestnancov (admin so značkou v `zamestnanci`).
//
// - Príchod: pri vstupe do adminu, kým nie je dnes zapísaný. Preskočiť ani
//   zavrieť sa nedá — zamestnanec si príchod musí zapísať.
// - Odchod: pri odhlásení okno so súhrnom práce (a voliteľne fotkami). Bez
//   súhrnu sa odhlásiť nedá; zatvorenie okna odhlásenie len zruší.
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Clock, ImagePlus, Loader2, LogOut, X } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/hooks/use-auth";
import { supabase } from "@/integrations/supabase/client";
import { casBa } from "@/lib/dochadzka";
import {
  mojaDochadzka,
  pripravFotkuDochadzky,
  zaznamenajOdchod,
  zaznamenajPrichod,
} from "@/lib/dochadzka.functions";
import { useI18n } from "@/hooks/use-i18n";

export const KLUC_DOCHADZKY = ["moja-dochadzka"] as const;

export function useMojaDochadzka() {
  const nacitaj = useServerFn(mojaDochadzka);
  const { user } = useAuth();
  return useQuery({
    queryKey: KLUC_DOCHADZKY,
    queryFn: () => nacitaj({ data: {} }),
    enabled: user?.role === "admin",
    staleTime: 60_000,
  });
}

/** Okno príchodu — vložené raz v rozložení adminu. */
export function OknoPrichodu() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data } = useMojaDochadzka();
  const qc = useQueryClient();
  const prichod = useServerFn(zaznamenajPrichod);
  const [otvorene, setOtvorene] = useState(false);

  useEffect(() => {
    if (!data?.zamestnanec || !user?.id) return;
    setOtvorene(!data.dnes?.prichod_at);
  }, [data, user?.id]);

  const zapis = useMutation({
    mutationFn: () => prichod(),
    onSuccess: (z) => {
      toast.success(t("ui.prichod_zaznamenany_o_x", { prichod_at: casBa(z.prichod_at) }));
      setOtvorene(false);
      qc.invalidateQueries({ queryKey: KLUC_DOCHADZKY });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.nepodarilo_sa_zapisat")),
  });

  if (!data?.zamestnanec) return null;
  // Okno sa nedá zavrieť klikom vedľa, klávesom Esc ani krížikom.
  return (
    <Dialog open={otvorene} onOpenChange={() => undefined}>
      <DialogContent
        className="max-w-sm [&>button:last-child]:hidden"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="size-5" /> {t("ui.zaznamenaj_si_prichod")}
          </DialogTitle>
          <DialogDescription>
            {t("ui.dnes_este_nemas_zapisanu_dochadzku_prichod_s")}
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button onClick={() => zapis.mutate()} disabled={zapis.isPending} className="w-full">
            {zapis.isPending && <Loader2 className="mr-1 size-4 animate-spin" />}
            {t("ui.zaznamenat_prichod")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Okno odchodu so súhrnom práce a fotkami. `poUlozeni` sa zavolá po zápise
 * (pri odhlásení = samotné odhlásenie).
 */
export function OknoOdchodu({
  otvorene,
  onOpenChange,
  poUlozeni,
  tlacidlo = "Uložiť a odhlásiť",
}: {
  otvorene: boolean;
  onOpenChange: (o: boolean) => void;
  poUlozeni: () => void;
  tlacidlo?: string;
}) {
  const { t } = useI18n();
  const { data } = useMojaDochadzka();
  const qc = useQueryClient();
  const odchod = useServerFn(zaznamenajOdchod);
  const priprav = useServerFn(pripravFotkuDochadzky);
  const [suhrn, setSuhrn] = useState("");
  const [fotky, setFotky] = useState<{ path: string; nahlad: string }[]>([]);
  const [nahravam, setNahravam] = useState(false);

  useEffect(() => {
    if (otvorene) {
      setSuhrn(data?.dnes?.suhrn ?? "");
      setFotky([]);
    }
  }, [otvorene, data?.dnes?.suhrn]);

  const pridajFotky = async (subory: FileList | null) => {
    if (!subory?.length) return;
    setNahravam(true);
    try {
      for (const f of Array.from(subory).slice(0, 10)) {
        const { path, token } = await priprav({ data: { content_type: f.type, velkost: f.size } });
        const { error } = await supabase.storage
          .from("dochadzka-fotky")
          .uploadToSignedUrl(path, token, f, { contentType: f.type });
        if (error) throw new Error(error.message);
        setFotky((p) => [...p, { path, nahlad: URL.createObjectURL(f) }]);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : t("ui.nepodarilo_sa_zapisat"));
    } finally {
      setNahravam(false);
    }
  };

  const uloz = useMutation({
    mutationFn: () => odchod({ data: { suhrn, fotky: fotky.map((f) => f.path) } }),
    onSuccess: (z) => {
      toast.success(t("ui.odchod_zaznamenany_o_x", { odchod_at: casBa(z.odchod_at) }));
      qc.invalidateQueries({ queryKey: KLUC_DOCHADZKY });
      onOpenChange(false);
      poUlozeni();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : t("ui.nepodarilo_sa_zapisat")),
  });

  return (
    <Dialog open={otvorene} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <LogOut className="size-5" /> {t("ui.denny_suhrn_prace")}
          </DialogTitle>
          <DialogDescription>
            {data?.dnes?.prichod_at
              ? t("ui.prichod_o_x", { prichod_at: casBa(data.dnes.prichod_at) })
              : t("ui.dnes_nemas_zapisany_prichod_doplni_ho_admin")}
            {t("ui.napis_strucne_na_com_si_dnes_pracoval_ulozi_")}
          </DialogDescription>
        </DialogHeader>
        <Textarea
          autoFocus
          rows={6}
          maxLength={4000}
          placeholder={t("ui.napr_vybavene_objednavky_z_vikendu_nastavena")}
          value={suhrn}
          onChange={(e) => setSuhrn(e.target.value)}
        />
        <div className="flex flex-wrap items-center gap-2">
          {(data?.dnes?.fotkyUrl ?? []).map((u) => (
            <img key={u} src={u} alt="" className="size-16 rounded-md object-cover" />
          ))}
          {fotky.map((f) => (
            <div key={f.path} className="relative">
              <img src={f.nahlad} alt="" className="size-16 rounded-md object-cover" />
              <button
                type="button"
                aria-label={t("ui.odstranit")}
                onClick={() => setFotky((p) => p.filter((x) => x.path !== f.path))}
                className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-black/80 text-white"
              >
                <X className="size-3" />
              </button>
            </div>
          ))}
          <label className="inline-flex h-16 cursor-pointer items-center gap-2 rounded-md border border-dashed border-border px-3 text-sm text-muted-foreground hover:bg-muted/40">
            {nahravam ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              <ImagePlus className="size-4" />
            )}
            {t("ui.pridat_fotky")}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
              multiple
              className="hidden"
              disabled={nahravam}
              onChange={(e) => {
                void pridajFotky(e.target.files);
                e.target.value = "";
              }}
            />
          </label>
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            onClick={() => uloz.mutate()}
            disabled={uloz.isPending || nahravam || !suhrn.trim()}
          >
            {uloz.isPending && <Loader2 className="mr-1 size-4 animate-spin" />}
            {tlacidlo}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

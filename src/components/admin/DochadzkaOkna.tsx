// Okná dochádzky pre zamestnancov (admin so značkou v `zamestnanci`).
//
// - Príchod: ponúkne sa raz za deň pri vstupe do adminu. Keď je zapísaný,
//   už sa neukáže; „Neskôr“ ho odloží do konca dňa (pamätá si prehliadač).
// - Odchod: pri odhlásení okno so súhrnom práce. Bez súhrnu sa dá odhlásiť
//   aj tak („Odhlásiť bez záznamu“) — dochádzka nesmie nikoho zamknúť v adminu.
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Clock, Loader2, LogOut } from "lucide-react";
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
import { casBa, klucOdlozenia } from "@/lib/dochadzka";
import { mojaDochadzka, zaznamenajOdchod, zaznamenajPrichod } from "@/lib/dochadzka.functions";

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
  const { user } = useAuth();
  const { data } = useMojaDochadzka();
  const qc = useQueryClient();
  const prichod = useServerFn(zaznamenajPrichod);
  const [otvorene, setOtvorene] = useState(false);

  useEffect(() => {
    if (!data?.zamestnanec || !user?.id || data.dnes?.prichod_at) return;
    let odlozene: string | null = null;
    try {
      odlozene = localStorage.getItem(klucOdlozenia(user.id));
    } catch {
      /* súkromný režim */
    }
    if (odlozene !== data.den) setOtvorene(true);
  }, [data, user?.id]);

  const zapis = useMutation({
    mutationFn: () => prichod(),
    onSuccess: (z) => {
      toast.success(`Príchod zaznamenaný o ${casBa(z.prichod_at)}`);
      setOtvorene(false);
      qc.invalidateQueries({ queryKey: KLUC_DOCHADZKY });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Nepodarilo sa zapísať"),
  });

  const neskor = () => {
    try {
      if (user?.id && data?.den) localStorage.setItem(klucOdlozenia(user.id), data.den);
    } catch {
      /* súkromný režim */
    }
    setOtvorene(false);
  };

  if (!data?.zamestnanec) return null;
  return (
    <Dialog open={otvorene} onOpenChange={(o) => (o ? setOtvorene(true) : neskor())}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Clock className="size-5" /> Zaznamenaj si príchod
          </DialogTitle>
          <DialogDescription>
            Dnes ešte nemáš zapísanú dochádzku. Príchod sa uloží s aktuálnym časom.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="ghost" onClick={neskor}>
            Neskôr
          </Button>
          <Button onClick={() => zapis.mutate()} disabled={zapis.isPending}>
            {zapis.isPending && <Loader2 className="mr-1 size-4 animate-spin" />}
            Zaznamenať príchod
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * Okno odchodu so súhrnom práce. `poUlozeni` sa zavolá po zápise
 * (pri odhlásení = samotné odhlásenie); `bezZaznamu` dovolí pokračovať bez neho.
 */
export function OknoOdchodu({
  otvorene,
  onOpenChange,
  poUlozeni,
  bezZaznamu,
  tlacidlo = "Uložiť a odhlásiť",
}: {
  otvorene: boolean;
  onOpenChange: (o: boolean) => void;
  poUlozeni: () => void;
  bezZaznamu?: () => void;
  tlacidlo?: string;
}) {
  const { data } = useMojaDochadzka();
  const qc = useQueryClient();
  const odchod = useServerFn(zaznamenajOdchod);
  const [suhrn, setSuhrn] = useState("");

  useEffect(() => {
    if (otvorene) setSuhrn(data?.dnes?.suhrn ?? "");
  }, [otvorene, data?.dnes?.suhrn]);

  const uloz = useMutation({
    mutationFn: () => odchod({ data: { suhrn } }),
    onSuccess: (z) => {
      toast.success(`Odchod zaznamenaný o ${casBa(z.odchod_at)}`);
      qc.invalidateQueries({ queryKey: KLUC_DOCHADZKY });
      onOpenChange(false);
      poUlozeni();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Nepodarilo sa zapísať"),
  });

  return (
    <Dialog open={otvorene} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <LogOut className="size-5" /> Denný súhrn práce
          </DialogTitle>
          <DialogDescription>
            {data?.dnes?.prichod_at
              ? `Príchod o ${casBa(data.dnes.prichod_at)}. `
              : "Dnes nemáš zapísaný príchod — doplní ho admin. "}
            Napíš stručne, na čom si dnes pracoval. Uloží sa aj čas odchodu.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          autoFocus
          rows={6}
          maxLength={4000}
          placeholder={
            "napr.\n- vybavené objednávky z víkendu\n- nastavená sála pre Divadlo X\n- telefonát s organizátorom Y"
          }
          value={suhrn}
          onChange={(e) => setSuhrn(e.target.value)}
        />
        <DialogFooter className="gap-2 sm:gap-0">
          {bezZaznamu && (
            <Button variant="ghost" onClick={bezZaznamu} disabled={uloz.isPending}>
              Odhlásiť bez záznamu
            </Button>
          )}
          <Button onClick={() => uloz.mutate()} disabled={uloz.isPending || !suhrn.trim()}>
            {uloz.isPending && <Loader2 className="mr-1 size-4 animate-spin" />}
            {tlacidlo}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

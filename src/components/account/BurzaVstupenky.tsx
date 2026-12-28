// Burza v účte zákazníka: ponúknuť vstupenku za nominálnu cenu, stiahnuť ponuku
// a vidieť, či sa predala. Cenu určuje server (cena z pôvodnej objednávky).
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Repeat } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { mojePonukyNaBurze, ponukniNaBurzu, stiahniZBurzy } from "@/lib/burza.functions";
import { formatCena } from "@/lib/meny";

export function BurzaVstupenky({
  ticketId,
  pouzita,
  vratena,
}: {
  ticketId: string;
  pouzita: boolean;
  vratena: boolean;
}) {
  const qc = useQueryClient();
  const fetch = useServerFn(mojePonukyNaBurze);
  const q = useQuery({ queryKey: ["moje-ponuky"], queryFn: () => fetch() });
  const ponukni = useServerFn(ponukniNaBurzu);
  const stiahni = useServerFn(stiahniZBurzy);
  const obnov = () => qc.invalidateQueries({ queryKey: ["moje-ponuky"] });
  const chyba = (e: unknown) => toast.error(e instanceof Error ? e.message : "Nepodarilo sa.");
  const mPonukni = useMutation({
    // Najprv náhľad zo servera (cena, poplatok, výplata), až po súhlase ponuka.
    mutationFn: async () => {
      const n = await ponukni({ data: { ticket_id: ticketId, nahlad: true } });
      const text =
        `Ponúknuť vstupenku na burze za ${formatCena(n.cena, n.mena)}?\n\n` +
        (n.poplatok > 0
          ? `Po predaji vám vrátime ${formatCena(n.vyplata, n.mena)} ` +
            `(${formatCena(n.suma, n.mena)} mínus poplatok burzy ${formatCena(n.poplatok, n.mena)}).\n\n`
          : `Po predaji vám vrátime ${formatCena(n.vyplata, n.mena)}.\n\n`) +
        "Kým ju niekto nekúpi, vstupenka platí ďalej. Po predaji ju zneplatníme.";
      if (!confirm(text)) return null;
      return ponukni({ data: { ticket_id: ticketId } });
    },
    onSuccess: (p) => {
      if (!p) return;
      toast.success(`Vstupenka je na burze za ${formatCena(p.cena, p.mena)}.`);
      obnov();
    },
    onError: chyba,
  });
  const p = q.data?.find((x) => x.ticket_id === ticketId);
  const mStiahni = useMutation({
    mutationFn: () => stiahni({ data: { ponuka_id: p!.id } }),
    onSuccess: () => {
      toast.success("Ponuka je stiahnutá, vstupenka platí ďalej.");
      obnov();
    },
    onError: chyba,
  });

  if (p?.stav === "sold")
    return (
      <span className="text-xs text-muted-foreground">
        {p.refund_chyba
          ? "Predaná cez burzu — vrátenie peňazí rieši podpora, ozveme sa vám."
          : p.vyplata != null
            ? `Predaná cez burzu — vraciame vám ${formatCena(p.vyplata, p.mena)}.`
            : "Predaná cez burzu — peniaze vraciame na váš účet."}
      </span>
    );
  if (vratena || pouzita) return null;
  if (p?.stav === "reserved")
    return <span className="text-xs text-muted-foreground">Na burze · niekto ju práve kupuje</span>;
  if (p?.stav === "offered")
    return (
      <span className="inline-flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        Na burze za {formatCena(p.cena, p.mena)}
        {p.vyplata != null && p.poplatok
          ? ` · po predaji dostanete ${formatCena(p.vyplata, p.mena)}`
          : ""}
        <Button
          size="sm"
          variant="ghost"
          onClick={() => mStiahni.mutate()}
          disabled={mStiahni.isPending}
        >
          Stiahnuť
        </Button>
      </span>
    );
  return (
    <Button
      size="sm"
      variant="ghost"
      className="gap-1.5"
      disabled={mPonukni.isPending || q.isLoading}
      onClick={() => mPonukni.mutate()}
    >
      <Repeat className="size-3.5" /> Ponúknuť na burze
    </Button>
  );
}

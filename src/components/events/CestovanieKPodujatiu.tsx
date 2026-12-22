// „Cestuješ na podujatie?“ — ubytovanie a výlety v meste podujatia cez
// Travelpayouts. Ukáže sa len vtedy, keď sú v admine vyplnené prístupy
// a šablóna adresy; inak nevykreslí nič.
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { BedDouble, Compass } from "lucide-react";
import { cestovanieKPodujatiu } from "@/lib/travelpayouts/travelpayouts.functions";
import { mestoNaHladanie, POPIS_TYPU, type TypCestovania } from "@/lib/travelpayouts/odkazy";
import { useI18n } from "@/hooks/use-i18n";

const IKONA: Record<TypCestovania, typeof BedDouble> = { ubytovanie: BedDouble, vylety: Compass };

export function CestovanieKPodujatiu({
  eventId,
  mesto,
}: {
  eventId: string;
  mesto: string | null;
}) {
  const { t: tr } = useI18n();
  const nacitaj = useServerFn(cestovanieKPodujatiu);
  const { data } = useQuery({
    queryKey: ["cestovanie-k-podujatiu"],
    queryFn: () => nacitaj(),
    staleTime: 10 * 60_000,
  });
  const typy = data?.typy ?? [];
  if (!mesto || typy.length === 0) return null;
  const m = mestoNaHladanie(mesto);
  return (
    <div>
      <h2 className="font-display font-semibold text-lg mb-1">{tr("ui.cestujes_na_podujatie")}</h2>
      <p className="text-sm text-muted-foreground mb-3">
        {tr("ui.najdi_ubytovanie_a_program_v_okoli")}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {typy.map((t) => {
          const Ikona = IKONA[t];
          return (
            <a
              key={t}
              href={`/cestovanie/${t}/${eventId}`}
              target="_blank"
              rel="sponsored nofollow noopener"
              className="flex items-center gap-3 rounded-xl border border-border/50 bg-card/40 p-4 transition-colors hover:border-primary/60 hover:bg-card/70"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary">
                <Ikona className="size-5" />
              </span>
              <span>
                <span className="block font-semibold">
                  {POPIS_TYPU[t]} — {m}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {tr("ui.partnerska_ponuka")}
                </span>
              </span>
            </a>
          );
        })}
      </div>
    </div>
  );
}

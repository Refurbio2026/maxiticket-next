import { useMemo } from "react";
import { useEvents, type EventRecord } from "@/hooks/use-events";
import { isoDen, kartyDoHero, type HeroKarta } from "@/lib/hero-podujatia";

/** Dve karty „Najbližšie podujatia“ z hero; sekcia „V predaji“ ich vynechá. */
export function useHeroKarty(pociatocne?: EventRecord[]): HeroKarta[] {
  const { data: podujatia = [] } = useEvents({ pociatocne });
  return useMemo(() => kartyDoHero(podujatia, isoDen(new Date())), [podujatia]);
}

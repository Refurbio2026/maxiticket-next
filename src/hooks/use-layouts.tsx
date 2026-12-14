// Rozloženia sál z databázy. Nahrádza synchronné `listLayouts()` z layouts-db,
// ktoré čítalo localStorage — sála vytvorená na jednom počítači tak neexistovala
// nikde inde a server o nej nevedel vôbec.
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  listLayouts,
  listLayoutsSprava,
  kopirujSalu,
  odosliSaluNaSchvalenie,
  posudSalu,
  getLayoutById,
  upsertLayout,
  deleteLayout,
  type LayoutInputData,
  type LayoutSummary,
  type LayoutSpravaSummary,
} from "@/lib/layouts.functions";
import type { HallLayout } from "@/lib/layout-types";

const KEY = ["venue-layouts"] as const;

/**
 * Zoznam sál BEZ plánu (bez `shapes`). Na výber v číselníku to stačí a plán
 * jednej sály má aj megabajty — kto ho potrebuje, načíta si ju `useLayout`.
 */
export function useLayouts(opts?: { enabled?: boolean }) {
  const fn = useServerFn(listLayouts);
  return useQuery({
    queryKey: KEY,
    enabled: opts?.enabled ?? true,
    queryFn: async (): Promise<LayoutSummary[]> => fn({ data: undefined }),
  });
}

/** Sály so stavom schválenia: admin všetky, organizátor svoje. */
export function useLayoutsSprava(opts?: { enabled?: boolean }) {
  const fn = useServerFn(listLayoutsSprava);
  return useQuery({
    queryKey: [...KEY, "sprava"],
    enabled: opts?.enabled ?? true,
    queryFn: async (): Promise<LayoutSpravaSummary[]> => fn({ data: undefined }),
  });
}

export function useKopirujSalu() {
  const fn = useServerFn(kopirujSalu);
  const invalidate = useInvalidateLayouts();
  return useMutation({
    mutationFn: (data: { id: string; name?: string }) => fn({ data }),
    onSuccess: invalidate,
  });
}

export function useOdosliSalu() {
  const fn = useServerFn(odosliSaluNaSchvalenie);
  const invalidate = useInvalidateLayouts();
  return useMutation({
    mutationFn: (data: { id: string; spat?: boolean }) => fn({ data }),
    onSuccess: invalidate,
  });
}

export function usePosudSalu() {
  const fn = useServerFn(posudSalu);
  const invalidate = useInvalidateLayouts();
  return useMutation({
    mutationFn: (data: { id: string; schvalit: boolean; poznamka?: string | null }) => fn({ data }),
    onSuccess: invalidate,
  });
}

export function useLayout(id: string | undefined) {
  const fn = useServerFn(getLayoutById);
  return useQuery({
    queryKey: [...KEY, "detail", id ?? null],
    enabled: !!id,
    queryFn: async (): Promise<HallLayout | null> => fn({ data: { id: id! } }),
  });
}

export function useInvalidateLayouts() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: KEY });
}

/** Prevedie záznam na vstup pre uloženie (pri čiastočnej úprave). */
export function toLayoutInput(l: HallLayout, patch?: Partial<LayoutInputData>): LayoutInputData {
  return {
    id: l.id,
    name: l.name,
    type: l.type,
    city: l.city ?? null,
    address: l.address ?? null,
    note: l.note ?? null,
    capacity: l.capacity ?? null,
    shapes: l.shapes as LayoutInputData["shapes"],
    curveGroups: (l.curveGroups ?? []) as LayoutInputData["curveGroups"],
    ...patch,
  };
}

export function useUpsertLayout() {
  const fn = useServerFn(upsertLayout);
  const invalidate = useInvalidateLayouts();
  return useMutation({
    mutationFn: (data: LayoutInputData) => fn({ data }),
    onSuccess: invalidate,
  });
}

export function useDeleteLayout() {
  const fn = useServerFn(deleteLayout);
  const invalidate = useInvalidateLayouts();
  return useMutation({
    mutationFn: (id: string) => fn({ data: { id } }),
    onSuccess: invalidate,
  });
}

// Vzhľad podľa domény (whitelabel) pre komponenty: logo, názov.
import { createContext, useContext } from "react";
import type { Znacka } from "@/lib/znacka/znacka";

export const ZnackaKontext = createContext<Znacka | null>(null);

export function useZnacka(): Znacka | null {
  return useContext(ZnackaKontext);
}

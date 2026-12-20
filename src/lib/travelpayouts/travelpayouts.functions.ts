// Verejné: ktoré tlačidlá „Cestuješ na podujatie?“ sa majú ukázať.
// Nevracia žiadne prístupy ani šablóny — len zoznam typov.
import { createServerFn } from "@tanstack/react-start";
import { pripravPristupy } from "../pristupy.server";
import { dostupneTypy } from "./nastavenia.server";

export const cestovanieKPodujatiu = createServerFn({ method: "GET" }).handler(async () => {
  try {
    await pripravPristupy();
    return { typy: dostupneTypy() };
  } catch {
    return { typy: [] };
  }
});

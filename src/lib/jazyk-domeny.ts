// Predvolený jazyk podľa domény (ET-159): na eticketo.com angličtina, inde
// slovenčina. Jazyk zvolený návštevníkom (localStorage) má vždy prednosť.
import type { Lang } from "./i18n";

export function jazykDomeny(host: string | null | undefined): Lang {
  const h = (host ?? "").trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  return h === "eticketo.com" || h.endsWith(".eticketo.com") ? "en" : "sk";
}

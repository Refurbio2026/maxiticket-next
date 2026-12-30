// Predvolený jazyk podľa domény (ET-159): na eticketo.com angličtina, inde
// slovenčina. Jazyk zvolený návštevníkom (localStorage) má vždy prednosť.
import type { Lang } from "./i18n";

/** eticketo.com (aj subdomény) — anglická verzia s letenkami na úvode. */
export function jeEticketoCom(host: string | null | undefined): boolean {
  const h = (host ?? "").trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
  return h === "eticketo.com" || h.endsWith(".eticketo.com");
}

export function jazykDomeny(host: string | null | undefined): Lang {
  return jeEticketoCom(host) ? "en" : "sk";
}

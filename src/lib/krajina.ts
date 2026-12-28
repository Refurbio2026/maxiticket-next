// Krajina podujatia a to, na ktorej doméne sa zobrazuje (ET-160).
//
// eticketo.eu = katalóg podujatí zo Slovenska a Česka, eticketo.com = všetky
// podujatia (aj zahraničné). Kanonická adresa podujatia je na jeho „domovskej“
// doméne: SK/CZ na .eu, ostatné na .com — Google tak nevidí dve kópie.

/** Krajiny, ktoré zobrazuje eticketo.eu. */
export const KRAJINY_EU = ["SK", "CZ"] as const;

/** Ponuka krajín vo formulároch (ISO 3166-1 alpha-2). */
export const KRAJINY: { kod: string; nazov: string }[] = [
  { kod: "SK", nazov: "Slovensko" },
  { kod: "CZ", nazov: "Česko" },
  { kod: "AT", nazov: "Rakúsko" },
  { kod: "HU", nazov: "Maďarsko" },
  { kod: "PL", nazov: "Poľsko" },
  { kod: "DE", nazov: "Nemecko" },
  { kod: "HR", nazov: "Chorvátsko" },
  { kod: "SI", nazov: "Slovinsko" },
  { kod: "IT", nazov: "Taliansko" },
  { kod: "GB", nazov: "Spojené kráľovstvo" },
  { kod: "IE", nazov: "Írsko" },
  { kod: "US", nazov: "USA" },
  { kod: "AU", nazov: "Austrália" },
  { kod: "NZ", nazov: "Nový Zéland" },
];

export const COM_ORIGIN = "https://eticketo.com";
export const EU_ORIGIN = "https://eticketo.eu";

function cistyHost(host: string | null | undefined): string {
  return (host ?? "").trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "");
}

/** Beží požiadavka na eticketo.com (alebo jej subdoméne)? */
export function jeComHost(host: string | null | undefined): boolean {
  const h = cistyHost(host);
  return h === "eticketo.com" || h.endsWith(".eticketo.com");
}

/**
 * Krajiny, ktoré sa na danej doméne zobrazia v katalógu.
 * `null` = bez obmedzenia (eticketo.com). Všetko ostatné (eticketo.eu,
 * subdomény organizátorov, localhost) sa správa ako .eu.
 */
export function krajinyPreHost(host: string | null | undefined): readonly string[] | null {
  return jeComHost(host) ? null : KRAJINY_EU;
}

/** Patrí podujatie s touto krajinou na eticketo.eu? */
export function jeKrajinaEu(country: string | null | undefined): boolean {
  return (KRAJINY_EU as readonly string[]).includes((country || "SK").toUpperCase());
}

/** Domovská doména podujatia — pre kanonickú adresu. */
export function originPodujatia(country: string | null | undefined, euOrigin = EU_ORIGIN): string {
  return jeKrajinaEu(country) ? euOrigin : COM_ORIGIN;
}

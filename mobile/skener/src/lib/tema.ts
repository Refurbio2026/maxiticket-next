import type { VysledokSkenu } from "./protokol";

export const FARBY = {
  pozadie: "#0b0b10",
  karta: "#16161f",
  okraj: "#262633",
  text: "#f4f4f7",
  tlmeny: "#9a9aad",
  oranzova: "#ff7a1a",
  zelena: "#16a34a",
  modra: "#0284c7",
  jantar: "#d97706",
  cervena: "#dc2626",
  fialova: "#7c3aed",
  siva: "#475569",
};

export const FARBA_VYSLEDKU: Record<VysledokSkenu, string> = {
  valid: FARBY.zelena,
  reentry: FARBY.modra,
  exit: FARBY.siva,
  duplicate: FARBY.jantar,
  not_inside: FARBY.jantar,
  refunded: FARBY.fialova,
  invalid: FARBY.cervena,
};

export const NADPIS_VYSLEDKU: Record<VysledokSkenu, string> = {
  valid: "VSTUP OK",
  reentry: "OPAKOVANÝ VSTUP",
  exit: "ODCHOD",
  duplicate: "UŽ JE VNÚTRI",
  not_inside: "NIE JE VNÚTRI",
  refunded: "VRÁTENÁ",
  invalid: "NEPLATNÁ",
};

export function datumTerminu(datum: string, cas: string): string {
  const [r, m, d] = datum.split("-");
  return `${Number(d)}. ${Number(m)}. ${r} · ${cas.slice(0, 5)}`;
}

export function casKratko(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
}

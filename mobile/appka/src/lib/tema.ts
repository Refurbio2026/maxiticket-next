export const FARBY = {
  pozadie: "#0b0b10",
  karta: "#16161f",
  okraj: "#262633",
  text: "#f4f4f7",
  tlmeny: "#9a9aad",
  oranzova: "#ff7a1a",
  oranzovaSvetla: "#ffb300",
  zelena: "#16a34a",
  cervena: "#dc2626",
};

const DNI = ["ne", "po", "ut", "st", "št", "pi", "so"];

/** „pi 23. 1. 2027 · 18:00“ */
export function datumTerminu(datum: string, cas?: string): string {
  const [r, m, d] = datum.split("-").map(Number);
  const den = DNI[new Date(r, m - 1, d).getDay()];
  return `${den} ${d}. ${m}. ${r}${cas ? ` · ${cas}` : ""}`;
}

export function cena(c: number | null): string {
  if (c === null) return "";
  return `od ${c.toLocaleString("sk-SK", { minimumFractionDigits: c % 1 ? 2 : 0, maximumFractionDigits: 2 })} €`;
}

export function vzdialenostText(km: number | null): string {
  if (km === null) return "";
  if (km < 1) return `${Math.round(km * 1000)} m`;
  return km < 10 ? `${km.toFixed(1).replace(".", ",")} km` : `${Math.round(km)} km`;
}

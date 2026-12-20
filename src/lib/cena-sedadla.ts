// Cena a popis sedadla na zákazníckej mape — spoločné pre 2D mapu aj 3D
// pohľad. Poradie rozhodovania je rovnaké ako na serveri
// (`seat-pricing.server.ts`): zóna → VIP → základná cena. Zobrazená cena
// musí sedieť s účtovanou.
import type { Shape } from "./layout-types";

export function seatPrice(
  zone: string | undefined,
  isVip: boolean,
  basePrice: number,
  vipPrice: number,
  zonePrices?: Record<string, number>,
): number {
  if (zone) {
    const zonal = zonePrices?.[zone.toLowerCase()];
    if (zonal !== undefined) return zonal;
  }
  return isVip ? vipPrice : basePrice;
}

/** Popis samostatného sedadla (importované sály). */
export function seatLabel(s: Shape): string {
  if (s.row && s.seatNumber != null)
    return `${s.label || "Sektor"} · Rad ${s.row} · ${s.seatNumber}`;
  if (s.label) return s.label;
  return "Sedadlo";
}

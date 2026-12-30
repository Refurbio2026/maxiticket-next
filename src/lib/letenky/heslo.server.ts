// Porovnanie hesla na ručnú obnovu leteniek v konštantnom čase.
import { createHash, timingSafeEqual } from "node:crypto";

export function heslaSedia(zadane: string | null, spravne: string | undefined): boolean {
  if (!zadane || !spravne) return false;
  const a = createHash("sha256").update(zadane).digest();
  const b = createHash("sha256").update(spravne).digest();
  return timingSafeEqual(a, b);
}

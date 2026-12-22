// Spoločné pre PDF vstupenku (server) aj tlač z pokladne (prehliadač).
//
// `tickets.seat_label` sa skladá ako „Sektor · Rad 2 · 11" (sedadlo v sále),
// pri sále bez pomenovaného sektora „Rad 2 · 11" a pri státí či type vstupenky
// je to voľný text. Rozdelenie nič nehádá: čo nesedí na tvar s „Rad", ostane
// ako typ vstupenky.

export type MiestoVstupenky = { sektor: string | null; rad: string; miesto: string };

export function rozdelMiesto(label: string | null | undefined): MiestoVstupenky | null {
  const casti = (label ?? "")
    .split(" · ")
    .map((c) => c.trim())
    .filter(Boolean);
  const jeRad = (c: string) => /^Rad\s+\S/.test(c);
  if (casti.length === 3 && jeRad(casti[1])) {
    return { sektor: casti[0], rad: casti[1].replace(/^Rad\s+/, ""), miesto: casti[2] };
  }
  if (casti.length === 2 && jeRad(casti[0])) {
    return { sektor: null, rad: casti[0].replace(/^Rad\s+/, ""), miesto: casti[1] };
  }
  return null;
}

/**
 * Krátky kód na papier: prvých 8 znakov id vstupenky z `MT2.<id>.<podpis>`.
 * Slúži na identifikáciu (podpora, kontrola zoznamu) — skener prijme len celý
 * podpísaný kód z QR.
 */
export function kratkyKod(qr: string | null | undefined): string {
  const id = (qr ?? "").split(".")[1] ?? "";
  return /^[0-9a-f]{8}/i.test(id) ? id.slice(0, 8).toUpperCase() : "";
}

/** Číslo objednávky na papier — rovnaké ako v e-maile a na doklade. */
export function cisloObjednavky(orderId: string): string {
  return orderId.slice(0, 8).toUpperCase();
}

// CSV pre slovenský Excel — bodkočiarka ako oddeľovač, BOM, aby Excel
// spoznal UTF-8 (inak „Štúdio" otvorí ako „Å tÃºdio").

export type StlpecExportu<T> = {
  nazov: string;
  hodnota: (r: T) => string | number | null | undefined;
};

export function zostavCsv<T>(riadky: T[], stlpce: StlpecExportu<T>[]): string {
  const bunka = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    // Bunku začínajúcu = + - @ by Excel vyhodnotil ako vzorec (CSV injection
    // — napr. meno zákazníka „=HYPERLINK(...)"). Apostrof to vypne.
    // Obyčajné číslo („-12.50") sa nechá tak, inak by Excel zápornú sumu
    // nebral ako číslo.
    const bezpecne = /^[=+\-@\t\r]/.test(s) && !/^-?\d+([.,]\d+)?$/.test(s) ? `'${s}` : s;
    return `"${bezpecne.replace(/"/g, '""')}"`;
  };
  const hlavicka = stlpce.map((s) => bunka(s.nazov)).join(";");
  const telo = riadky.map((r) => stlpce.map((s) => bunka(s.hodnota(r))).join(";"));
  return "\ufeff" + [hlavicka, ...telo].join("\r\n");
}

/** To isté pre export poskladaný ako hlavička + riadky polí. */
export function zostavCsvZRiadkov(hlavicka: string[], riadky: unknown[][]): string {
  return zostavCsv(
    riadky,
    hlavicka.map((nazov, i) => ({
      nazov,
      hodnota: (r: unknown[]) => r[i] as string | number | null | undefined,
    })),
  );
}

export function stiahniCsv(subor: string, obsah: string) {
  const url = URL.createObjectURL(new Blob([obsah], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = subor;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5_000);
}

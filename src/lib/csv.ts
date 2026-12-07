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
    const bezpecne = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return `"${bezpecne.replace(/"/g, '""')}"`;
  };
  const hlavicka = stlpce.map((s) => bunka(s.nazov)).join(";");
  const telo = riadky.map((r) => stlpce.map((s) => bunka(s.hodnota(r))).join(";"));
  return "\ufeff" + [hlavicka, ...telo].join("\r\n");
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

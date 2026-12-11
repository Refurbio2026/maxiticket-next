// Streamovaný CSV parser (RFC 4180: úvodzovky, zdvojené úvodzovky, nové riadky
// v poli). Spracúva kúsky textu, ako prichádzajú — feed AWIN má stovky MB
// a do pamäte sa nikdy nenačíta celý.

/** Z prúdu textových kúskov robí riadky ako pole hodnôt. */
export async function* csvRiadky(
  kusy: AsyncIterable<string>,
  oddelovac = ",",
): AsyncGenerator<string[]> {
  let pole = "";
  let riadok: string[] = [];
  let vUvodzovkach = false;
  /** Posledný znak predošlého kúsku bola úvodzovka v poli v úvodzovkách. */
  let cakaUvodzovka = false;

  for await (const kus of kusy) {
    for (let i = 0; i < kus.length; i++) {
      const z = kus[i];
      if (cakaUvodzovka) {
        cakaUvodzovka = false;
        if (z === '"') {
          pole += '"';
          continue;
        }
        vUvodzovkach = false; // úvodzovka uzavrela pole, znak spracuj normálne
      }
      if (vUvodzovkach) {
        if (z === '"') cakaUvodzovka = true;
        else pole += z;
        continue;
      }
      if (z === '"' && pole === "") vUvodzovkach = true;
      else if (z === oddelovac) {
        riadok.push(pole);
        pole = "";
      } else if (z === "\n") {
        riadok.push(pole.endsWith("\r") ? pole.slice(0, -1) : pole);
        if (riadok.length > 1 || riadok[0] !== "") yield riadok;
        riadok = [];
        pole = "";
      } else pole += z;
    }
  }
  if (cakaUvodzovka) vUvodzovkach = false;
  if (pole !== "" || riadok.length) {
    riadok.push(pole.endsWith("\r") ? pole.slice(0, -1) : pole);
    if (riadok.length > 1 || riadok[0] !== "") yield riadok;
  }
}

/** Riadky ako objekty podľa hlavičky (prvého riadku). */
export async function* csvZaznamy(
  kusy: AsyncIterable<string>,
  oddelovac = ",",
): AsyncGenerator<Record<string, string>> {
  let hlavicka: string[] | null = null;
  for await (const r of csvRiadky(kusy, oddelovac)) {
    if (!hlavicka) {
      hlavicka = r.map((h) =>
        h
          .replace(/^\uFEFF/, "")
          .trim()
          .toLowerCase(),
      );
      continue;
    }
    const o: Record<string, string> = {};
    for (let i = 0; i < hlavicka.length; i++) o[hlavicka[i]] = r[i] ?? "";
    yield o;
  }
}

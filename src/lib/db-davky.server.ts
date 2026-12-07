// Hromadné čítanie z PostgREST bez tichých strát.
//
// Dve pasce, na ktoré projekt opakovane narazil:
//  • PostgREST vracia najviac 1000 riadkov. Väčší `.limit()` ani žiadny limit
//    nepomôže — zvyšok sa ticho zahodí a súčty vyjdú menšie.
//  • `.in()` sa prenáša v URL. Stovky UUID ju predĺžia nad limit servera
//    a dotaz zlyhá.
// Preto: stránkovať cez `.range()` a `in()` posielať po dávkach.

export const STRANA = 1000;
export const DAVKA = 100;

export function poDavkach<T>(xs: T[], velkost = DAVKA): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += velkost) out.push(xs.slice(i, i + velkost));
  return out;
}

type Odpoved<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

/**
 * Všetky riadky dotazu, stranu po strane. `dotaz(od, do)` musí vrátiť dotaz
 * so stabilným zoradením (napr. `.order("id")`) a `.range(od, do)`, inak sa
 * riadky medzi stranami môžu zdvojiť alebo vypadnúť. Chyba sa nikdy
 * nezamlčí — vyhodí výnimku.
 */
export async function vsetkyStrany<T>(
  dotaz: (od: number, doRiadku: number) => Odpoved<T>,
): Promise<T[]> {
  const out: T[] = [];
  for (let od = 0; ; od += STRANA) {
    const { data, error } = await dotaz(od, od + STRANA - 1);
    if (error) throw new Error(error.message);
    out.push(...(data || []));
    if (!data || data.length < STRANA) break;
  }
  return out;
}

/** `vsetkyStrany` pre každú dávku hodnôt do `in()`. */
export async function vsetkyPreHodnoty<T, H>(
  hodnoty: H[],
  dotaz: (davka: H[], od: number, doRiadku: number) => Odpoved<T>,
): Promise<T[]> {
  const out: T[] = [];
  for (const davka of poDavkach(hodnoty)) {
    out.push(...(await vsetkyStrany<T>((od, d) => dotaz(davka, od, d))));
  }
  return out;
}

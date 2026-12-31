// Obrázky podujatí a umelcov sú v Supabase Storage v pôvodnej veľkosti
// (aj 1,5 MB). Do dlaždíc a kariet stačí zmenšená verzia — Supabase ju
// vyrobí sám cez /render/image (844 kB → ~90 kB). Iné adresy sa nemenia.
const VEREJNY = "/storage/v1/object/public/";
const ZMENSENY = "/storage/v1/render/image/public/";

export function zmensenyObrazok(
  url: string | null | undefined,
  sirka: number,
  kvalita = 72,
): string | undefined {
  if (!url) return undefined;
  if (!url.includes(VEREJNY) || !/\.supabase\.co\//.test(url)) return url;
  const u = url.replace(VEREJNY, ZMENSENY);
  return `${u}${u.includes("?") ? "&" : "?"}width=${Math.round(sirka)}&quality=${kvalita}`;
}

// Spracovanie hlásení o porušení CSP (report-uri aj Reporting API).
// Do logu ide len smernica, doména blokovaného zdroja a cesta stránky —
// celá adresa môže niesť id objednávky alebo token, preto sa oreže.

export type HlasenieCsp = { smernica: string; zdroj: string; stranka: string };

function host(u: unknown): string {
  if (typeof u !== "string" || !u) return "?";
  if (!/^[a-z][a-z0-9+.-]*:/i.test(u)) return u.slice(0, 40); // 'inline', 'eval', 'data'
  try {
    const x = new URL(u);
    return x.protocol === "data:" || x.protocol === "blob:" ? x.protocol.slice(0, -1) : x.host;
  } catch {
    return u.slice(0, 40);
  }
}

function cesta(u: unknown): string {
  if (typeof u !== "string") return "?";
  try {
    return new URL(u).pathname.slice(0, 80);
  } catch {
    return "?";
  }
}

/** Z tela požiadavky vytiahne hlásenia (najviac 20). */
export function citajHlasenia(telo: string): HlasenieCsp[] {
  let j: unknown;
  try {
    j = JSON.parse(telo);
  } catch {
    return [];
  }
  const polozky: Record<string, unknown>[] = [];
  if (Array.isArray(j)) {
    for (const r of j) {
      const b = (r as { body?: Record<string, unknown> })?.body;
      if (b && typeof b === "object") polozky.push(b);
    }
  } else if (j && typeof j === "object" && "csp-report" in j) {
    const b = (j as Record<string, unknown>)["csp-report"];
    if (b && typeof b === "object") polozky.push(b as Record<string, unknown>);
  }
  return polozky.slice(0, 20).map((b) => ({
    smernica: String(
      b["effective-directive"] ?? b.effectiveDirective ?? b["violated-directive"] ?? "?",
    ).slice(0, 40),
    zdroj: host(b["blocked-uri"] ?? b.blockedURL),
    stranka: cesta(b["document-uri"] ?? b.documentURL),
  }));
}

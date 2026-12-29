// Profily eticketo.eu na sociálnych sieťach — čisté overenie a zoznam sietí.
//
// Odkaz sa vykreslí v pätke každej stránky, takže sa berie len https adresa
// na doménu danej siete. Čokoľvek iné (javascript:, cudzia doména, preklep)
// sa zahodí — inak by ktokoľvek s prístupom do admina vedel podstrčiť odkaz
// na podvodnú stránku do pätky celého webu.

export const SIETE = {
  facebook: { nazov: "Facebook", domeny: ["facebook.com", "fb.com"] },
  instagram: { nazov: "Instagram", domeny: ["instagram.com"] },
  tiktok: { nazov: "TikTok", domeny: ["tiktok.com"] },
  linkedin: { nazov: "LinkedIn", domeny: ["linkedin.com"] },
  telegram: { nazov: "Telegram", domeny: ["t.me", "telegram.me"] },
  youtube: { nazov: "YouTube", domeny: ["youtube.com", "youtu.be"] },
  x: { nazov: "X (Twitter)", domeny: ["x.com", "twitter.com"] },
} as const;
export type Siet = keyof typeof SIETE;

export function overProfil(siet: Siet, url: unknown): string | null {
  if (typeof url !== "string") return null;
  const s = url.trim();
  if (!s) return null;
  let u: URL;
  try {
    u = new URL(s);
  } catch {
    return null;
  }
  if (u.protocol !== "https:") return null;
  const h = u.hostname.toLowerCase();
  const ok = SIETE[siet].domeny.some((d) => h === d || h.endsWith(`.${d}`));
  return ok && s.length <= 300 ? u.toString() : null;
}

/** Len platné profily, v poradí `SIETE`. */
export function overProfily(vstup: unknown): Partial<Record<Siet, string>> {
  const v = (vstup && typeof vstup === "object" ? vstup : {}) as Record<string, unknown>;
  const out: Partial<Record<Siet, string>> = {};
  for (const k of Object.keys(SIETE) as Siet[]) {
    const ok = overProfil(k, v[k]);
    if (ok) out[k] = ok;
  }
  return out;
}

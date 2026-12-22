// Parser kontaktov na import (CSV z Breva, Mailchimpu alebo holý zoznam).
// Čistá funkcia — beží v prehliadači pri vkladaní, server e-maily overí znova.

export type KontaktImportu = { email: string; meno: string | null; priezvisko: string | null };

const EMAIL = /^[^\s@"'<>]+@[^\s@"'<>]+\.[^\s@"'<>]{2,}$/;
const ST_EMAIL = ["email", "e-mail", "mail", "emailova adresa", "email address"];
const ST_MENO = ["firstname", "first_name", "first name", "meno", "krstne meno", "jmeno", "name"];
const ST_PRIEZVISKO = ["lastname", "last_name", "last name", "priezvisko", "prijmeni", "surname"];

function bezDiakritiky(t: string) {
  return t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

/** Rozdelí riadok CSV podľa oddeľovača, rešpektuje úvodzovky. */
function bunky(riadok: string, odd: string): string[] {
  const out: string[] = [];
  let cur = "";
  let vUvodzovkach = false;
  for (let i = 0; i < riadok.length; i++) {
    const c = riadok[i];
    if (c === '"') {
      if (vUvodzovkach && riadok[i + 1] === '"') {
        cur += '"';
        i++;
      } else vUvodzovkach = !vUvodzovkach;
    } else if (c === odd && !vUvodzovkach) {
      out.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

export function parsujKontakty(text: string): {
  riadky: KontaktImportu[];
  preskocenych: number;
} {
  const riadky = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((r) => r.trim());
  if (!riadky.length) return { riadky: [], preskocenych: 0 };
  const prvy = riadky[0];
  const odd = [";", ",", "\t"].sort((a, b) => prvy.split(b).length - prvy.split(a).length)[0];
  const hlavicka = bunky(prvy, odd).map(bezDiakritiky);
  const iEmail = hlavicka.findIndex((h) => ST_EMAIL.includes(h));
  const maHlavicku = iEmail >= 0;
  const iMeno = maHlavicku ? hlavicka.findIndex((h) => ST_MENO.includes(h)) : 1;
  const iPriezvisko = maHlavicku ? hlavicka.findIndex((h) => ST_PRIEZVISKO.includes(h)) : 2;

  const videne = new Set<string>();
  const out: KontaktImportu[] = [];
  let preskocenych = 0;
  for (const r of maHlavicku ? riadky.slice(1) : riadky) {
    const b = bunky(r, odd);
    // Bez hlavičky: e-mail je prvá bunka, ktorá vyzerá ako e-mail.
    const email = (maHlavicku ? b[iEmail] : b.find((x) => EMAIL.test(x)))?.toLowerCase().trim();
    if (!email || !EMAIL.test(email)) {
      preskocenych++;
      continue;
    }
    if (videne.has(email)) continue;
    videne.add(email);
    const meno = iMeno >= 0 && b[iMeno] && !EMAIL.test(b[iMeno]) ? b[iMeno].slice(0, 100) : null;
    const priezvisko =
      iPriezvisko >= 0 && b[iPriezvisko] && !EMAIL.test(b[iPriezvisko])
        ? b[iPriezvisko].slice(0, 100)
        : null;
    out.push({ email, meno: meno || null, priezvisko: priezvisko || null });
  }
  return { riadky: out, preskocenych };
}

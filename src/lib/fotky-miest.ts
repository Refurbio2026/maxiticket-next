// Fotka k mestu pre dlaždice na webe.
//
// Veľké mestá majú vlastnú fotku v src/assets/city-*.jpg, ostatné sú
// z Wikimedia Commons (src/assets/mesta, zdroje vo fotky-miest.data.ts) —
// tie sa musia zobraziť s autorom a licenciou. Mestská časť („Bratislava -
// Rača“, „Bratislava-Petržalka“, „Staré Mesto“) dostane fotku svojho mesta.
import bratislavaImg from "@/assets/city-bratislava.jpg";
import kosiceImg from "@/assets/city-kosice.jpg";
import zilinaImg from "@/assets/city-zilina.jpg";
import bbImg from "@/assets/city-banska-bystrica.jpg";
import nitraImg from "@/assets/city-nitra.jpg";
import trnavaImg from "@/assets/city-trnava.jpg";
import trencinImg from "@/assets/city-trencin.jpg";
import presovImg from "@/assets/city-presov.jpg";
import { ZDROJE_FOTIEK_MIEST } from "./fotky-miest.data";

export type FotkaMesta = { src: string; kredit: string | null };

const VLASTNE: Record<string, string> = {
  Bratislava: bratislavaImg,
  Košice: kosiceImg,
  Žilina: zilinaImg,
  "Banská Bystrica": bbImg,
  Nitra: nitraImg,
  Trnava: trnavaImg,
  Trenčín: trencinImg,
  Prešov: presovImg,
};

/** Časti Bratislavy, ktoré sa v podujatiach píšu bez „Bratislava“. */
const CASTI_BRATISLAVY = [
  "Staré Mesto",
  "Petržalka",
  "Ružinov",
  "Rača",
  "Nové Mesto",
  "Karlova Ves",
];

const subory = import.meta.glob("@/assets/mesta/*.jpg", {
  eager: true,
  import: "default",
}) as Record<string, string>;
const podlaSuboru = new Map(
  Object.entries(subory).map(([cesta, src]) => [cesta.split("/").pop() as string, src]),
);

function kluc(s: string): string {
  return s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
}

const COMMONS = new Map(
  ZDROJE_FOTIEK_MIEST.flatMap((z) => {
    const src = podlaSuboru.get(z.subor);
    return src
      ? [[kluc(z.mesto), { src, kredit: `Foto: ${z.autor}, ${z.licencia}, Wikimedia Commons` }]]
      : [];
  }),
);

/** Základné mesto z názvu v podujatí („Bratislava - Rača“ → „Bratislava“). */
export function zakladneMesto(nazov: string): string {
  const n = nazov.trim();
  if (/^bratislava\b/i.test(n)) return "Bratislava";
  if (CASTI_BRATISLAVY.some((c) => kluc(c) === kluc(n))) return "Bratislava";
  return n;
}

export function fotkaMesta(nazov: string): FotkaMesta | null {
  const m = zakladneMesto(nazov);
  if (VLASTNE[m]) return { src: VLASTNE[m], kredit: null };
  const f = COMMONS.get(kluc(m));
  if (f) return f;
  // Časť obce („Žilina-Bytčica“, „Častá-Červený Kameň“) dostane fotku obce.
  const zaklad = m.split(/\s*-\s*/)[0];
  if (zaklad && zaklad !== m) {
    if (VLASTNE[zaklad]) return { src: VLASTNE[zaklad], kredit: null };
    return COMMONS.get(kluc(zaklad)) ?? null;
  }
  return null;
}

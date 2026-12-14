// Rozbor manuálov (src/content/manualy/*.md) na kapitoly a sekcie.
//
// Podporujeme len to, čo manuály používajú: `## ` kapitola, `### ` sekcia,
// odsek, `1.` číslovaný a `- ` odrážkový zoznam, pipe tabuľka a blok kódu.
// V riadku **tučné** a `kód`. Text píšeme my, nie používateľ — HTML sa však
// aj tak nikde nevkladá, renderer skladá React prvky.

export type ManualBlock =
  | { t: "p"; text: string }
  | { t: "ol"; items: string[] }
  | { t: "ul"; items: string[] }
  | { t: "table"; head: string[]; rows: string[][] }
  | { t: "code"; text: string };

export type ManualSection = { id: string; title: string; blocks: ManualBlock[] };
export type ManualChapter = {
  id: string;
  title: string;
  lead: ManualBlock[];
  sections: ManualSection[];
};

export function slugify(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const bunky = (riadok: string) =>
  riadok
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim());

export function parseManual(md: string): ManualChapter[] {
  const lines = md.replace(/\r\n/g, "\n").split("\n");
  const chapters: ManualChapter[] = [];
  const pouzite = new Set<string>();
  const unikatne = (base: string) => {
    let id = base || "sekcia";
    for (let n = 2; pouzite.has(id); n++) id = `${base}-${n}`;
    pouzite.add(id);
    return id;
  };

  let chapter: ManualChapter | null = null;
  let section: ManualSection | null = null;
  const ciel = () => (section ? section.blocks : chapter ? chapter.lead : null);

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith("## ")) {
      const title = line.slice(3).trim();
      chapter = { id: unikatne(slugify(title)), title, lead: [], sections: [] };
      chapters.push(chapter);
      section = null;
      i++;
      continue;
    }
    if (line.startsWith("### ")) {
      if (!chapter) throw new Error(`Sekcia mimo kapitoly: ${line}`);
      const title = line.slice(4).trim();
      section = { id: unikatne(`${chapter.id}--${slugify(title)}`), title, blocks: [] };
      chapter.sections.push(section);
      i++;
      continue;
    }
    if (!line.trim()) {
      i++;
      continue;
    }

    const blocks = ciel();
    if (!blocks) {
      i++; // text pred prvou kapitolou (napr. titulok) sa vynecháva
      continue;
    }

    if (line.startsWith("```")) {
      const body: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith("```")) body.push(lines[i++]);
      i++;
      blocks.push({ t: "code", text: body.join("\n") });
      continue;
    }
    if (line.trimStart().startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trimStart().startsWith("|")) rows.push(bunky(lines[i++]));
      const [head, sep, ...rest] = rows;
      const maOddelovac = sep && sep.every((c) => /^:?-{3,}:?$/.test(c));
      blocks.push({ t: "table", head, rows: maOddelovac ? rest : rows.slice(1) });
      continue;
    }
    if (/^\d+\.\s/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i]))
        items.push(lines[i++].replace(/^\d+\.\s+/, ""));
      blocks.push({ t: "ol", items });
      continue;
    }
    if (line.startsWith("- ")) {
      const items: string[] = [];
      while (i < lines.length && lines[i].startsWith("- ")) items.push(lines[i++].slice(2));
      blocks.push({ t: "ul", items });
      continue;
    }

    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{2,3} |```|\s*\||\d+\.\s|- )/.test(lines[i]))
      para.push(lines[i++].trim());
    blocks.push({ t: "p", text: para.join(" ") });
  }
  return chapters;
}

/** Čistý text bloku — na vyhľadávanie a odhad času čítania. */
export function blockText(b: ManualBlock): string {
  switch (b.t) {
    case "p":
    case "code":
      return b.text;
    case "ol":
    case "ul":
      return b.items.join(" ");
    case "table":
      return [...b.head, ...b.rows.flat()].join(" ");
  }
}

/** Porovnávanie bez diakritiky a veľkosti písmen („storno“ nájde „Štorno“). */
export const normalize = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

export type InlinePart = { t: "text" | "bold" | "code"; text: string };

export function parseInline(text: string): InlinePart[] {
  const parts: InlinePart[] = [];
  const re = /\*\*(.+?)\*\*|`([^`]+)`/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) parts.push({ t: "text", text: text.slice(last, m.index) });
    parts.push(m[1] !== undefined ? { t: "bold", text: m[1] } : { t: "code", text: m[2] });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ t: "text", text: text.slice(last) });
  return parts;
}

/**
 * Odsek, ktorý začína tučnou vetou, je upozornenie; „Pozor“ je výstraha.
 * Spoločné pre web (ManualView) aj PDF, aby zvýrazňovali to isté.
 */
export function calloutKind(text: string): "pozor" | "info" | null {
  const m = /^\*\*(.+?)\*\*/.exec(text);
  if (!m) return null;
  if (/^Pozor|nikomu/.test(m[1])) return "pozor";
  if (/[.!]$/.test(m[1])) return "info";
  return null;
}

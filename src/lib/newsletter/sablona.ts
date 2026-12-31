// Šablóna newslettera — čistá funkcia, používa ju server (odoslanie)
// aj admin (náhľad).
//
// Obsah píše človek ako obyčajný text, nie HTML (rovnako ako obsahové
// stránky webu): prázdny riadok = odsek, `## ` = nadpis, `- ` = odrážka,
// `**tučné**`, odkaz `[text](https://…)` alebo holá adresa. Na samostatnom
// riadku: obrázok `![popis](https://…)`, odkaz na GIF z GIPHY alebo video
// z YouTube (e-mail video neprehrá — ukáže náhľad s odkazom). Všetko sa
// escapuje — vložené HTML sa v e-maile zobrazí ako text, nespustí sa.
// `{{meno}}` sa nahradí krstným menom odberateľa (alebo zmizne).

export type PodujatieNewslettera = {
  nazov: string;
  kedy: string;
  kde: string;
  url: string;
  obrazok: string | null;
};

export type KampanNewslettera = {
  predmet: string;
  nahlad?: string | null;
  obsah: string;
  podujatia?: PodujatieNewslettera[];
  tlacidlo_text?: string | null;
  tlacidlo_url?: string | null;
};

export type AdresatNewslettera = {
  meno?: string | null;
  odhlasitUrl: string;
};

const FARBA = "#f97316";

export function esc(t: string): string {
  return t
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Len http(s) adresy — `javascript:` ani iné schémy do e-mailu nepustíme. */
export function bezpecnaUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  try {
    const url = new URL(u.trim());
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Odkazy na náš web dostanú UTM značky, aby sa nákupy z newslettera dali
 * spočítať v `orders.utm_campaign`. Cudzie adresy sa nemenia.
 */
export function sUtm(u: string, domena: string, kampan: string): string {
  try {
    const url = new URL(u);
    const host = url.hostname.toLowerCase();
    if (host !== domena && !host.endsWith(`.${domena}`)) return u;
    if (!url.searchParams.has("utm_source")) url.searchParams.set("utm_source", "newsletter");
    if (!url.searchParams.has("utm_medium")) url.searchParams.set("utm_medium", "email");
    if (!url.searchParams.has("utm_campaign")) url.searchParams.set("utm_campaign", kampan);
    return url.toString();
  } catch {
    return u;
  }
}

type Odkazy = (u: string) => string;

/** Id videa z odkazu na YouTube (watch, youtu.be, shorts, embed, live), inak null. */
export function youtubeId(u: string): string | null {
  const url = bezpecnaUrl(u);
  if (!url) return null;
  const x = new URL(url);
  const host = x.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null = null;
  if (host === "youtu.be") id = x.pathname.slice(1).split("/")[0];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    id =
      x.searchParams.get("v") ??
      x.pathname.match(/^\/(?:shorts|embed|live|v)\/([^/?#]+)/)?.[1] ??
      null;
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}

/** Odkaz na GIF z GIPHY (stránka aj priamy súbor) → adresa obrázka GIF, inak null. */
export function giphyGif(u: string): string | null {
  const url = bezpecnaUrl(u);
  if (!url) return null;
  const x = new URL(url);
  const host = x.hostname.replace(/^www\./, "");
  let id: string | undefined;
  if (host === "giphy.com")
    id = x.pathname.match(/^\/(?:gifs|stickers|embed)\/(?:[^/]*-)?([A-Za-z0-9]+)\/?$/)?.[1];
  else if (/^(media\d*|i)\.giphy\.com$/.test(host))
    id = x.pathname.match(/^\/(?:media\/(?:v1\.[^/]+\/)?)?([A-Za-z0-9]+)(?:\/|\.gif$)/)?.[1];
  return id ? `https://media.giphy.com/media/${id}/giphy.gif` : null;
}

const STYL_OBRAZKA =
  "display:block;width:100%;max-width:512px;height:auto;border:0;border-radius:8px;";

/** Samostatný riadok s obrázkom, GIFom alebo videom → HTML, inak null. */
function mediaRiadok(r: string, odkaz: Odkazy): string | null {
  const t = r.trim();
  const obr = t.match(/^!\[([^\]]{0,200})\]\((https?:\/\/[^\s)]+)\)$/);
  if (obr) {
    const yt = youtubeId(obr[2]);
    if (yt) return video(yt, obr[1], odkaz);
    const src = giphyGif(obr[2]) ?? bezpecnaUrl(obr[2]);
    return src
      ? `<p style="margin:0 0 14px;"><img src="${esc(src)}" alt="${esc(obr[1])}" width="512" style="${STYL_OBRAZKA}"></p>`
      : null;
  }
  if (!/^https?:\/\/\S+$/.test(t)) return null;
  const yt = youtubeId(t);
  if (yt) return video(yt, "", odkaz);
  const gif = giphyGif(t);
  if (gif)
    return `<p style="margin:0 0 14px;"><img src="${esc(gif)}" alt="GIF" width="512" style="${STYL_OBRAZKA}"></p>`;
  return null;
}

function video(id: string, popis: string, odkaz: Odkazy): string {
  const url = esc(odkaz(`https://www.youtube.com/watch?v=${id}`));
  return `<p style="margin:0 0 14px;"><a href="${url}" style="display:block;text-decoration:none;"><img src="https://img.youtube.com/vi/${id}/hqdefault.jpg" alt="${esc(popis || "Video na YouTube")}" width="512" style="${STYL_OBRAZKA}"></a><a href="${url}" style="display:inline-block;margin-top:8px;color:${FARBA};font-weight:600;text-decoration:none;">▶ ${esc(popis || "Pozrieť video na YouTube")}</a></p>`;
}

/** Riadok textu → HTML s tučným písmom a odkazmi (vstup už nie je escapovaný). */
function riadok(t: string, odkaz: Odkazy): string {
  const casti: string[] = [];
  // [text](url) alebo holá https adresa
  const re = /\[([^\]]{1,200})\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g;
  let posledny = 0;
  for (let m = re.exec(t); m; m = re.exec(t)) {
    casti.push(tucne(esc(t.slice(posledny, m.index))));
    const url = bezpecnaUrl(m[2] ?? m[3]);
    const text = m[1] ?? m[3];
    casti.push(
      url ? `<a href="${esc(odkaz(url))}" style="color:${FARBA};">${esc(text)}</a>` : esc(m[0]),
    );
    posledny = m.index + m[0].length;
  }
  casti.push(tucne(esc(t.slice(posledny))));
  return casti.join("");
}

function tucne(html: string): string {
  return html.replace(/\*\*([^*]{1,300})\*\*/g, "<strong>$1</strong>");
}

/** Riadky jedného bloku bez obrázkov → nadpis, odrážky alebo odsek. */
function textNaHtml(riadky: string[], odkaz: Odkazy): string {
  if (riadky.length === 1 && riadky[0].startsWith("## "))
    return `<h2 style="margin:20px 0 8px;font-size:18px;line-height:1.3;">${riadok(riadky[0].slice(3).trim(), odkaz)}</h2>`;
  if (riadky.every((r) => /^\s*-\s+/.test(r)))
    return `<ul style="margin:0 0 14px;padding-left:20px;color:#334155;line-height:1.6;">${riadky
      .map((r) => `<li>${riadok(r.replace(/^\s*-\s+/, ""), odkaz)}</li>`)
      .join("")}</ul>`;
  return `<p style="margin:0 0 14px;color:#334155;line-height:1.6;">${riadky.map((r) => riadok(r, odkaz)).join("<br>")}</p>`;
}

/** Obsah (text) → HTML bloky. */
export function obsahNaHtml(obsah: string, odkaz: Odkazy = (u) => u): string {
  const bloky = obsah.replace(/\r\n/g, "\n").split(/\n\s*\n/);
  const html: string[] = [];
  for (const b of bloky) {
    const riadky = b.split("\n").filter((r) => r.trim());
    if (!riadky.length) continue;
    // Obrázky, GIFy a videá na vlastných riadkoch; text medzi nimi sa vykreslí
    // rovnako ako samostatný blok (nadpis, odrážky, odsek).
    let text: string[] = [];
    const vypis = () => {
      if (!text.length) return;
      // Nadpis na začiatku skupiny ostane nadpisom aj s textom pod ním.
      if (text.length > 1 && text[0].startsWith("## ")) {
        html.push(textNaHtml([text[0]], odkaz));
        text = text.slice(1);
      }
      html.push(textNaHtml(text, odkaz));
      text = [];
    };
    for (const r of riadky) {
      const m = mediaRiadok(r, odkaz);
      if (m) {
        vypis();
        html.push(m);
      } else text.push(r);
    }
    vypis();
  }
  return html.join("\n");
}

/** Obsah → čistý text (pre klientov bez HTML). */
export function obsahNaText(obsah: string): string {
  return obsah
    .replace(/\r\n/g, "\n")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/^!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)$/gm, (_, popis: string, u: string) =>
      popis ? `${popis}: ${u}` : u,
    )
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1 ($2)")
    .replace(/^## /gm, "")
    .trim();
}

function krstne(meno: string | null | undefined): string {
  return (meno ?? "").trim().split(/\s+/)[0] ?? "";
}

function dosadMeno(t: string, meno: string | null | undefined): string {
  const k = krstne(meno);
  // „Ahoj {{meno}},“ bez mena → „Ahoj,“ (bez medzery navyše).
  return k ? t.replace(/\{\{\s*meno\s*\}\}/g, k) : t.replace(/\s?\{\{\s*meno\s*\}\}/g, "");
}

export function vykresliNewsletter(
  k: KampanNewslettera,
  komu: AdresatNewslettera,
  o: { domena: string; kampan: string; webUrl: string },
): { predmet: string; html: string; text: string } {
  const odkaz: Odkazy = (u) => sUtm(u, o.domena, o.kampan);
  const obsah = dosadMeno(k.obsah, komu.meno);
  const predmet = dosadMeno(k.predmet, komu.meno);
  const tlacidloUrl = bezpecnaUrl(k.tlacidlo_url);
  const podujatia = (k.podujatia ?? [])
    .map((p) => {
      const url = bezpecnaUrl(p.url);
      if (!url) return "";
      const obr = bezpecnaUrl(p.obrazok);
      return `<tr><td style="padding:0 0 16px;">
  <a href="${esc(odkaz(url))}" style="text-decoration:none;color:#0f172a;display:block;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
    ${obr ? `<img src="${esc(obr)}" alt="" width="512" style="display:block;width:100%;max-width:512px;height:auto;border:0;">` : ""}
    <div style="padding:12px 14px;">
      <div style="font-weight:700;font-size:16px;line-height:1.3;">${esc(p.nazov)}</div>
      <div style="color:#64748b;font-size:13px;margin-top:4px;">${esc(p.kedy)}${p.kde ? ` · ${esc(p.kde)}` : ""}</div>
      <div style="margin-top:10px;color:${FARBA};font-weight:600;font-size:14px;">Vstupenky →</div>
    </div>
  </a>
</td></tr>`;
    })
    .join("");

  const html = `<!doctype html>
<html lang="sk"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(predmet)}</title></head>
<body style="margin:0;background:#f1f5f9;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  ${k.nahlad ? `<div style="display:none;max-height:0;overflow:hidden;opacity:0;">${esc(dosadMeno(k.nahlad, komu.meno))}</div>` : ""}
  <div style="max-width:560px;margin:0 auto;padding:24px 16px;">
    <div style="background:#0f172a;color:#fff;padding:18px 24px;border-radius:8px 8px 0 0;font-size:20px;font-weight:700;">
      <a href="${esc(odkaz(o.webUrl))}" style="color:#fff;text-decoration:none;">eticketo.eu</a>
    </div>
    <div style="background:#fff;padding:24px;border-radius:0 0 8px 8px;">
${obsahNaHtml(obsah, odkaz)}
${podujatia ? `<table role="presentation" style="width:100%;border-collapse:collapse;margin-top:8px;">${podujatia}</table>` : ""}
${
  tlacidloUrl && k.tlacidlo_text
    ? `<p style="margin:16px 0 0;"><a href="${esc(odkaz(tlacidloUrl))}" style="display:inline-block;background:${FARBA};color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600;">${esc(k.tlacidlo_text)}</a></p>`
    : ""
}
    </div>
    <p style="margin:16px 8px 0;font-size:12px;color:#64748b;line-height:1.5;text-align:center;">
      Tento e-mail ti prišiel, lebo odoberáš novinky eticketo.eu.
      <a href="${esc(komu.odhlasitUrl)}" style="color:#64748b;">Odhlásiť sa</a>
    </p>
  </div>
</body></html>`;

  const textPodujatia = (k.podujatia ?? [])
    .map((p) => `- ${p.nazov} — ${p.kedy}${p.kde ? `, ${p.kde}` : ""}\n  ${odkaz(p.url)}`)
    .join("\n");
  const text = [
    obsahNaText(obsah),
    textPodujatia,
    tlacidloUrl && k.tlacidlo_text ? `${k.tlacidlo_text}: ${odkaz(tlacidloUrl)}` : "",
    `—\nOdhlásiť sa z noviniek: ${komu.odhlasitUrl}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  return { predmet, html, text };
}

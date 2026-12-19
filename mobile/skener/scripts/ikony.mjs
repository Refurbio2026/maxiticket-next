// Ikony appky eTicketo Skener: oranžový prechod ako ikona webu eticketo.eu,
// biely lístok, rohy skenovacieho rámika a skenovacia čiara.
// Renderuje sa cez Chromium zo servera (/opt/maxiticket/prehliadac).
// Vyrenderuje ikony appky eTicketo Skener zo SVG cez Chromium (playwright-core).
import { createRequire } from "node:module";
import fs from "node:fs";
const DIR = "/opt/maxiticket/prehliadac";
process.env.PLAYWRIGHT_BROWSERS_PATH = `${DIR}/browsers`;
const { chromium } = createRequire(`${DIR}/package.json`)("playwright-core");
// Použitie: node scripts/ikony.mjs [cieľový priečinok] (predvolene assets/)
const OUT = process.argv[2] || new URL("../assets", import.meta.url).pathname;

const GRAD = `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
  <stop offset="0" stop-color="#ff6a00"/><stop offset="1" stop-color="#ffb300"/></linearGradient>`;

// Obsah ikony v súradniciach 1024×1024, stred 512,512.
// mono = true → všetko biele, skenovacia čiara je výrez (pre monochromatickú ikonu Androidu).
function obsah(mono = false) {
  const tw = 470, th = 300, r = 44;           // lístok a polomer zárezov
  const x0 = 512 - tw / 2, y0 = 512 - th / 2;
  const listok = `M${x0} ${y0} H${x0 + tw} V${512 - r} A${r} ${r} 0 0 0 ${x0 + tw} ${512 + r} V${y0 + th} H${x0} V${512 + r} A${r} ${r} 0 0 0 ${x0} ${512 - r} Z`;
  const bw = 330, bh = 255, a = 105, s = 40;  // polovica rámika, dĺžka ramena, hrúbka
  const rohy = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([sx, sy]) => {
    const x = 512 + sx * bw, y = 512 + sy * bh;
    return `M${x - sx * a} ${y} H${x} V${y - sy * a}`;
  }).join(" ");
  const ciara = `<rect x="${x0 + 50}" y="${512 - 11}" width="${tw - 100}" height="22" rx="11" fill="${mono ? "#000" : "#f05a00"}"/>`;
  return `
  <defs><mask id="m"><rect width="1024" height="1024" fill="#fff"/>${mono ? ciara : ""}</mask></defs>
  <g mask="url(#m)">
    <path d="${listok}" fill="#fff"/>
    <path d="${rohy}" fill="none" stroke="#fff" stroke-width="${s}" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
  ${mono ? "" : ciara}`;
}

const svg = (vnutro, size = 1024) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024"><defs>${GRAD}</defs>${vnutro}</svg>`;
const skala = (k, vnutro) => `<g transform="translate(512 512) scale(${k}) translate(-512 -512)">${vnutro}</g>`;

const subory = {
  // iOS: plný štvorec bez priehľadnosti, zaoblenie robí systém.
  "icon.png": svg(`<rect width="1024" height="1024" fill="url(#g)"/>${skala(1.0, obsah())}`),
  // Android adaptívna: pozadie + popredie v bezpečnej zóne (~61 % stredu).
  "android-icon-background.png": svg(`<rect width="1024" height="1024" fill="url(#g)"/>`),
  "android-icon-foreground.png": svg(skala(0.66, obsah())),
  "android-icon-monochrome.png": svg(skala(0.66, obsah(true))),
  // Úvodná obrazovka na tmavom pozadí: zaoblený štvorec s logom.
  "splash-icon.png": svg(`<rect x="112" y="112" width="800" height="800" rx="180" fill="url(#g)"/>${skala(0.75, obsah())}`),
  "favicon.png": svg(`<rect width="1024" height="1024" rx="200" fill="url(#g)"/>${skala(0.95, obsah())}`, 48),
  "_nahlad.png": null,
};

const b = await chromium.launch({ env: { ...process.env, LD_LIBRARY_PATH: `${DIR}/root/usr/lib/x86_64-linux-gnu` } });
const p = await b.newPage();
for (const [nazov, s] of Object.entries(subory)) {
  if (!s) continue;
  const size = nazov === "favicon.png" ? 48 : 1024;
  await p.setViewportSize({ width: size, height: size });
  await p.setContent(`<html><body style="margin:0;background:transparent">${s}</body></html>`);
  await p.screenshot({ path: `${OUT}/${nazov}`, omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
}
// Náhľad: iOS, Android (kruhová maska), monochróm, splash na tmavom pozadí.
const img = (n) => `data:image/png;base64,${fs.readFileSync(`${OUT}/${n}`).toString("base64")}`;
await p.setViewportSize({ width: 1240, height: 330 });
await p.setContent(`<html><body style="margin:0;background:#e5e7eb;display:flex;gap:30px;padding:25px;align-items:center">
 <img src="${img("icon.png")}" style="width:240px;border-radius:54px">
 <div style="width:240px;height:240px;border-radius:50%;overflow:hidden;position:relative">
   <img src="${img("android-icon-background.png")}" style="position:absolute;width:150%;left:-25%;top:-25%">
   <img src="${img("android-icon-foreground.png")}" style="position:absolute;width:150%;left:-25%;top:-25%"></div>
 <div style="width:240px;height:240px;border-radius:50%;overflow:hidden;position:relative;background:#334155">
   <img src="${img("android-icon-monochrome.png")}" style="position:absolute;width:150%;left:-25%;top:-25%"></div>
 <div style="width:240px;height:280px;background:#0b0b10;display:flex;align-items:center;justify-content:center;border-radius:20px">
   <img src="${img("splash-icon.png")}" style="width:110px"></div>
 <img src="${img("favicon.png")}" style="width:48px">
</body></html>`);
await p.screenshot({ path: `${OUT}/../ikona-nahlad.png` });
await b.close();
console.log("hotovo");

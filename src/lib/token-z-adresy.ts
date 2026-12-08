// Prístupový token objednávky (`?t=…`) nesmie zostať v adrese stránky.
//
// GA4, Meta a TikTok si pri zobrazení berú celú adresu stránky — token by
// tak odišiel tretím stranám a kto ho má, vidí meno, e-mail a QR vstupenky.
// Skript v <head> ho preto odstráni ešte pred hydratáciou a pred načítaním
// akéhokoľvek merača a odloží ho do pamäte stránky (a sessionStorage, aby
// prežil obnovenie). Stránka po zaplatení si ho vezme cez `tokenObjednavky`.

const KLUC = "mt_tok:";

/** Inline skript do <head>. Musí bežať pred meračmi. */
export const odstranTokenSkript = `(function(){try{var u=new URL(location.href);var m=u.pathname.match(/^\\/checkout\\/success\\/([^/]+)/);var t=u.searchParams.get('t');if(!m||!t)return;window.__mtTok=window.__mtTok||{};window.__mtTok[m[1]]=t;try{sessionStorage.setItem('${KLUC}'+m[1],t)}catch(e){}u.searchParams.delete('t');history.replaceState(history.state,'',u.pathname+u.search+u.hash)}catch(e){}})();`;

/** Token pre objednávku: z adresy, inak z toho, čo odložil skript v hlavičke. */
export function tokenObjednavky(orderId: string, zAdresy: string): string {
  if (zAdresy) return zAdresy;
  if (typeof window === "undefined") return "";
  const w = window as unknown as { __mtTok?: Record<string, string> };
  const zPamate = w.__mtTok?.[orderId];
  if (zPamate) return zPamate;
  try {
    return sessionStorage.getItem(KLUC + orderId) ?? "";
  } catch {
    return "";
  }
}

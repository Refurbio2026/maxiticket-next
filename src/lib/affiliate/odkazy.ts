// Provideri len s odkazom (bez importu): Classictic (klasická hudba)
// a tickadoo (divadlá, zážitky).
//
// Formát ich affiliate odkazov nepoznáme, preto je v konfigurácii ako šablóna:
//   CLASSICTIC_AFFILIATE_ID=…
//   CLASSICTIC_LINK_TEMPLATE=https://…{url}…{id}…{clickid}
// {url} = cieľ (zakódovaný), {id} = affiliate id, {clickid} = naše id kliku.
// Bez šablóny je provider vypnutý — radšej žiadny odkaz než odkaz, ktorý
// províziu nezapočíta. Vyhľadávanie: <P>_SEARCH_URL s {q}.
//
// Rozhranie je to isté ExternalProvider, takže import sa dá neskôr doplniť
// (kind → "events"/"experiences" a fetchEvents/fetchExperiences).
// TODO po schválení programov: šablóny odkazov a vyhľadávania z partnerského portálu.

import type { Env, ExternalProvider, NormalizedEvent } from "./types.ts";
import { envStr, httpUrl } from "./util.ts";

type Konfig = {
  id: "classictic" | "tickadoo";
  label: string;
  prefix: "CLASSICTIC" | "TICKADOO";
  /** Predvolené vyhľadávanie, kým nie je <P>_SEARCH_URL. */
  hladanie: string;
};

export class SablonovyOdkazProvider implements ExternalProvider {
  readonly id: "classictic" | "tickadoo";
  readonly label: string;
  readonly kind = "links" as const;
  private env: Env;
  private k: Konfig;

  constructor(env: Env, k: Konfig) {
    this.env = env;
    this.k = k;
    this.id = k.id;
    this.label = k.label;
  }

  private affId() {
    return envStr(this.env, `${this.k.prefix}_AFFILIATE_ID`);
  }
  private sablona() {
    return envStr(this.env, `${this.k.prefix}_LINK_TEMPLATE`);
  }

  isEnabled() {
    return !!(this.affId() && this.sablona());
  }

  canImport() {
    return false;
  }

  async fetchEvents(): Promise<NormalizedEvent[]> {
    return [];
  }

  buildAffiliateUrl(rawUrl: string, clickId?: string): string {
    const s = this.sablona();
    const id = this.affId();
    const ciel = httpUrl(rawUrl);
    if (!s || !id || !ciel) return rawUrl;
    const vysledok = s
      .replaceAll("{url}", encodeURIComponent(ciel))
      .replaceAll("{id}", encodeURIComponent(id))
      .replaceAll("{clickid}", encodeURIComponent(clickId ?? ""));
    return httpUrl(vysledok) ?? rawUrl;
  }

  /** Click id sa dá vložiť len pri skladaní odkazu (šablóna) — uložený odkaz nemeníme. */
  withClickId(trackedUrl: string): string {
    return trackedUrl;
  }

  searchUrl(query: string, clickId?: string): string | null {
    if (!this.isEnabled() || !query.trim()) return null;
    const vzor = envStr(this.env, `${this.k.prefix}_SEARCH_URL`) ?? this.k.hladanie;
    return this.buildAffiliateUrl(
      vzor.replaceAll("{q}", encodeURIComponent(query.trim())),
      clickId,
    );
  }
}

export const classicticProvider = (env: Env) =>
  new SablonovyOdkazProvider(env, {
    id: "classictic",
    label: "Classictic",
    prefix: "CLASSICTIC",
    hladanie: "https://www.classictic.com/en/search/?q={q}",
  });

export const tickadooProvider = (env: Env) =>
  new SablonovyOdkazProvider(env, {
    id: "tickadoo",
    label: "tickadoo",
    prefix: "TICKADOO",
    hladanie: "https://www.tickadoo.com/search?q={q}",
  });

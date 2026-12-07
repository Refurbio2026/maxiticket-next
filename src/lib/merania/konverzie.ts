// Nákup hlásený zo servera — Meta Conversions API a TikTok Events API.
// Čisté skladanie tela požiadavky, bez siete a bez databázy.
//
// Osobné údaje (e-mail, telefón, meno) odchádzajú VÝHRADNE ako SHA-256 haš
// normalizovanej hodnoty — tak to obe platformy vyžadujú a v čitateľnej
// podobe ich nikdy neposielame. Hašuje volajúci (`hash`), aby tento súbor
// nezávisel od Node.

export type KontextKonverzie = {
  /** Cookie `_fbp` z prehliadača (Meta). */
  fbp?: string | null;
  /** Cookie `_ttp` z prehliadača (TikTok). */
  ttp?: string | null;
  user_agent?: string | null;
};

export type NakupPreKonverziu = {
  orderId: string;
  /** Unix sekundy — kedy sa nákup zaplatil. */
  cas: number;
  suma: number;
  mena: string;
  email: string | null;
  telefon: string | null;
  meno: string | null;
  url: string;
  clickIdType: string | null;
  clickId: string | null;
  kontext: KontextKonverzie;
};

export function normalizujEmail(e: string | null | undefined): string | null {
  const s = (e || "").trim().toLowerCase();
  return s.includes("@") ? s : null;
}

/**
 * Telefón v tvare, ktorý čakajú Meta aj TikTok: len číslice s predvoľbou
 * krajiny. Slovenské „0905 123 456" → „421905123456". Číslo, ktoré nevieme
 * spoľahlivo doplniť, radšej neposielame — zlé číslo je horšie ako žiadne.
 */
export function normalizujTelefon(t: string | null | undefined): string | null {
  const raw = (t || "").trim();
  if (!raw) return null;
  let d = raw.replace(/[^\d+]/g, "");
  if (d.startsWith("+")) d = d.slice(1);
  else if (d.startsWith("00")) d = d.slice(2);
  else if (/^0\d{9}$/.test(d)) d = `421${d.slice(1)}`;
  else return null;
  d = d.replace(/\D/g, "");
  return d.length >= 10 && d.length <= 15 ? d : null;
}

/** Krstné meno a priezvisko na hašovanie: malé písmená, bez diakritiky. */
export function normalizujMeno(m: string | null | undefined): {
  fn: string | null;
  ln: string | null;
} {
  const casti = (m || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z\s-]/g, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (casti.length === 0) return { fn: null, ln: null };
  return { fn: casti[0], ln: casti.length > 1 ? casti[casti.length - 1] : null };
}

/** `fbc` z fbclid podľa predpisu Meta: fb.1.<čas v ms>.<fbclid>. */
export function fbcZKliku(clickIdType: string | null, clickId: string | null, casMs: number) {
  return clickIdType === "fbclid" && clickId ? `fb.1.${casMs}.${clickId}` : null;
}

type Hash = (s: string) => string;

export function metaTelo(n: NakupPreKonverziu, hash: Hash, testKod?: string | null) {
  const email = normalizujEmail(n.email);
  const tel = normalizujTelefon(n.telefon);
  const { fn, ln } = normalizujMeno(n.meno);
  const userData: Record<string, unknown> = {};
  if (email) userData.em = [hash(email)];
  if (tel) userData.ph = [hash(tel)];
  if (fn) userData.fn = [hash(fn)];
  if (ln) userData.ln = [hash(ln)];
  userData.country = [hash("sk")];
  if (n.kontext.user_agent) userData.client_user_agent = n.kontext.user_agent;
  if (n.kontext.fbp) userData.fbp = n.kontext.fbp;
  const fbc = fbcZKliku(n.clickIdType, n.clickId, n.cas * 1000);
  if (fbc) userData.fbc = fbc;

  return {
    data: [
      {
        event_name: "Purchase",
        event_time: n.cas,
        // Ten istý identifikátor posiela pixel v prehliadači (eventID) —
        // podľa neho Meta spojí oba záznamy do jedného nákupu.
        event_id: n.orderId,
        action_source: "website",
        event_source_url: n.url,
        user_data: userData,
        custom_data: {
          currency: n.mena,
          value: Math.round(n.suma * 100) / 100,
          order_id: n.orderId,
        },
      },
    ],
    ...(testKod ? { test_event_code: testKod } : {}),
  };
}

export function tiktokTelo(n: NakupPreKonverziu, pixel: string, hash: Hash) {
  const email = normalizujEmail(n.email);
  const tel = normalizujTelefon(n.telefon);
  const user: Record<string, unknown> = {};
  if (email) user.email = hash(email);
  // TikTok chce E.164 s „+" pred hašovaním.
  if (tel) user.phone = hash(`+${tel}`);
  if (n.clickIdType === "ttclid" && n.clickId) user.ttclid = n.clickId;
  if (n.kontext.ttp) user.ttp = n.kontext.ttp;
  if (n.kontext.user_agent) user.user_agent = n.kontext.user_agent;

  return {
    event_source: "web",
    event_source_id: pixel,
    data: [
      {
        event: "CompletePayment",
        event_time: n.cas,
        event_id: n.orderId,
        user,
        page: { url: n.url },
        properties: {
          currency: n.mena,
          value: Math.round(n.suma * 100) / 100,
          content_type: "product",
          order_id: n.orderId,
        },
      },
    ],
  };
}

/** Hodnota cookie z hlavičky `document.cookie`, s overením tvaru. */
export function cookie(retazec: string, meno: string): string | null {
  for (const cast of retazec.split(";")) {
    const [k, ...v] = cast.trim().split("=");
    if (k === meno) {
      const hodnota = decodeURIComponent(v.join("="));
      // _fbp: fb.1.1700000000000.123456789; _ttp: náhodný reťazec
      return /^[A-Za-z0-9._-]{6,200}$/.test(hodnota) ? hodnota : null;
    }
  }
  return null;
}

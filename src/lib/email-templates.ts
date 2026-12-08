// Emailové šablóny — vstavané znenie a jednoduchý renderer.
//
// Tento súbor je izomorfný (žiadny server-only import), aby si admin stránka
// vedela ukázať náhľad tým istým kódom, ktorý e-mail naozaj odošle. Čítanie
// šablóny z databázy je v `email-templates.server.ts`.
//
// Zámerne to nie je šablónovací jazyk: podporujeme `{{kľúč}}` a `{{#if kľúč}}
// … {{/if}}`. Viac na e-mail netreba a menej sa toho pokazí.
// Výnimka: `{{{kľúč_html}}}` vloží hotové HTML bez escapovania — LEN pre
// premenné s príponou `_html`, ktoré skladá server (zoznam podujatí v
// marketingových e-mailoch) a ktoré si hodnoty escapuje sám.

import { PREVADZKOVATEL } from "@/lib/kontakt";

export type TemplateVars = Record<string, string | number | null | undefined>;

export type TemplateKey =
  | "tickets"
  | "refund"
  | "reminder"
  | "waitlist"
  | "cancel"
  // Platba prevodom na účet: údaje, pripomienka a oznam o vypršaní lehoty.
  | "transfer_instructions"
  | "transfer_reminder"
  | "transfer_cancel"
  // Automatizovaný marketing (len odberatelia newslettera).
  | "auto_nedokonceny_nakup"
  | "auto_po_podujati"
  | "auto_nove_podujatia"
  | "auto_slaby_predaj"
  // Pozvánka organizátorovi: odkaz, na ktorom si nastaví vlastné heslo.
  | "organizer_invite";

export type TemplateDefinition = {
  key: TemplateKey;
  name: string;
  description: string;
  subject: string;
  html: string;
  text: string;
  /** Zoznam pre nápovedu v admine: kľúč → čo znamená. */
  variables: { key: string; label: string; example: string }[];
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || String(value).trim() === "";
}

/**
 * Dosadí premenné do šablóny.
 *
 * `escape = true` (HTML telo) hodnoty escapuje — meno zákazníka ani názov
 * podujatia nesmú rozbiť značky. Pri predmete e-mailu escapovať netreba.
 */
export function renderTemplate(
  source: string,
  vars: TemplateVars,
  opts?: { escape?: boolean },
): string {
  const escape = opts?.escape !== false;

  // Najprv podmienené bloky, nech sa nedosadí nič do vyhodenej časti.
  const withBlocks = source.replace(
    /\{\{#if\s+([a-z0-9_]+)\s*\}\}([\s\S]*?)\{\{\/if\}\}/gi,
    (_m, key: string, body: string) => (isEmpty(vars[key]) ? "" : body),
  );

  // Hotové HTML (`{{{zoznam_html}}}`) — len premenné s príponou `_html`.
  const withRaw = withBlocks.replace(/\{\{\{\s*([a-z0-9_]+_html)\s*\}\}\}/gi, (_m, key: string) => {
    const value = vars[key];
    if (isEmpty(value)) return "";
    // V čistom texte (escape: false) by HTML nemalo čo robiť — zhodí sa na text.
    return escape
      ? String(value)
      : String(value)
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim();
  });

  return withRaw.replace(/\{\{\s*([a-z0-9_]+)\s*\}\}/gi, (_m, key: string) => {
    const value = vars[key];
    if (isEmpty(value)) return "";
    const str = String(value);
    return escape ? escapeHtml(str) : str;
  });
}

const TICKETS_HTML = `<!doctype html>
<html lang="sk"><body style="margin:0;background:#f1f5f9;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <div style="max-width:560px;margin:0 auto;padding:24px 16px;">
    <div style="background:#0f172a;color:#fff;padding:20px 24px;border-radius:8px 8px 0 0;">
      <div style="font-size:22px;font-weight:700;">eticketo.eu</div>
    </div>
    <div style="background:#fff;padding:24px;border-radius:0 0 8px 8px;">
      <h1 style="margin:0 0 8px;font-size:20px;">Vstupenky sú tvoje 🎟️</h1>
      <p style="margin:0 0 16px;color:#475569;line-height:1.5;">
        Ahoj {{customer_name}}, platba prebehla v poriadku.
        {{ticket_sentence}} v prílohe tohto e-mailu ako PDF.
      </p>
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:20px;">
        {{#if event_title}}
        <tr><td style="padding:4px 0;color:#64748b;">Podujatie</td><td style="padding:4px 0;font-weight:600;">{{event_title}}</td></tr>
        <tr><td style="padding:4px 0;color:#64748b;">Kedy</td><td style="padding:4px 0;">{{event_date}} · {{event_time}}</td></tr>
        <tr><td style="padding:4px 0;color:#64748b;">Kde</td><td style="padding:4px 0;">{{venue}}, {{city}}</td></tr>
        {{/if}}
        <tr><td style="padding:4px 0;color:#64748b;">Objednávka</td><td style="padding:4px 0;font-family:monospace;">{{order_short}}</td></tr>
        <tr><td style="padding:4px 0;color:#64748b;">Zaplatené</td><td style="padding:4px 0;font-weight:600;">{{total}} {{currency}}</td></tr>
      </table>
      <a href="{{tickets_url}}" style="display:inline-block;background:#0f172a;color:#fff;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:600;">
        Zobraziť vstupenky online
      </a>
      {{#if invoice_url}}
      <p style="margin:16px 0 0;font-size:13px;"><a href="{{invoice_url}}" style="color:#2563eb;">Stiahnuť faktúru (PDF)</a></p>
      {{/if}}
      <p style="margin:20px 0 0;font-size:13px;color:#64748b;line-height:1.5;">
        Pri vstupe stačí ukázať QR kód z mobilu alebo vytlačenú vstupenku.
        Otázky? Napíš na <a href="mailto:${PREVADZKOVATEL.email}" style="color:#2563eb;">${PREVADZKOVATEL.email}</a>.
      </p>
    </div>
  </div>
</body></html>`;

const REFUND_HTML = `<!doctype html>
<html lang="sk"><body style="font-family:Arial,sans-serif;background:#fff;padding:24px;color:#111">
<h2 style="margin:0 0 12px">Refund spracovaný</h2>
<p>Dobrý deň {{customer_name}},</p>
<p>refund za vašu objednávku <strong>#{{order_short}}</strong> bol úspešne spracovaný.</p>
<table style="border-collapse:collapse;margin:16px 0">
  <tr><td style="padding:4px 12px 4px 0;color:#666">Suma:</td><td><strong>{{amount}} {{currency}}</strong></td></tr>
  <tr><td style="padding:4px 12px 4px 0;color:#666">Typ:</td><td>{{refund_type}}</td></tr>
  {{#if reason}}
  <tr><td style="padding:4px 12px 4px 0;color:#666;vertical-align:top">Dôvod:</td><td>{{reason}}</td></tr>
  {{/if}}
</table>
<p>Suma sa vráti na pôvodný spôsob platby (zvyčajne do 5 pracovných dní).</p>
<p style="color:#888;font-size:12px;margin-top:24px">eticketo.eu</p>
</body></html>`;

// --- Automatizovaný marketing ------------------------------------------------
// Spoločný obal: logo, obsah, pätička s dôvodom („odoberáš newsletter") a
// odhlásením jedným klikom. Odhlásenie je povinné v každom marketingovom e-maile.
const autoObal = (obsah: string) => `<!doctype html>
<html lang="sk"><body style="margin:0;background:#f1f5f9;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <div style="max-width:560px;margin:0 auto;padding:24px 16px;">
    <div style="background:#0f172a;color:#fff;padding:18px 24px;border-radius:8px 8px 0 0;font-size:20px;font-weight:700;">eticketo.eu</div>
    <div style="background:#fff;padding:24px;border-radius:0 0 8px 8px;">
${obsah}
    </div>
    <p style="margin:16px 8px 0;font-size:12px;color:#64748b;line-height:1.5;text-align:center;">
      Tento e-mail ti prišiel, lebo odoberáš novinky eticketo.eu.
      <a href="{{odhlasit_url}}" style="color:#64748b;">Odhlásiť sa</a>
    </p>
  </div>
</body></html>`;

const AUTO_TLACIDLO = (url: string, text: string) =>
  `<a href="${url}" style="display:inline-block;background:#f97316;color:#fff;text-decoration:none;padding:12px 22px;border-radius:999px;font-weight:600;">${text}</a>`;

const AUTO_NEDOKONCENY_HTML = autoObal(`
      <h1 style="margin:0 0 8px;font-size:20px;">Vstupenky na teba ešte čakajú</h1>
      <p style="margin:0 0 16px;color:#475569;line-height:1.5;">
        Ahoj{{#if meno}} {{meno}}{{/if}}, nákup na <strong>{{event_title}}</strong> sa nedokončil.
        Ak ťa podujatie stále láka, vstupenky sú v predaji.
      </p>
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:20px;">
        <tr><td style="padding:4px 0;color:#64748b;">Kedy</td><td style="padding:4px 0;">{{event_date}}{{#if event_time}} · {{event_time}}{{/if}}</td></tr>
        <tr><td style="padding:4px 0;color:#64748b;">Kde</td><td style="padding:4px 0;">{{venue}}, {{city}}</td></tr>
      </table>
      ${AUTO_TLACIDLO("{{event_url}}", "Dokončiť nákup")}`);

const AUTO_PO_PODUJATI_HTML = autoObal(`
      <h1 style="margin:0 0 8px;font-size:20px;">Ďakujeme za návštevu{{#if meno}}, {{meno}}{{/if}}</h1>
      <p style="margin:0 0 16px;color:#475569;line-height:1.5;">
        Dúfame, že sa ti <strong>{{event_title}}</strong> páčilo. Toto by ťa mohlo baviť ďalej:
      </p>
      {{{podujatia_html}}}
      <p style="margin:20px 0 0;">${AUTO_TLACIDLO("{{katalog_url}}", "Všetky podujatia")}</p>`);

const AUTO_NOVE_HTML = autoObal(`
      <h1 style="margin:0 0 8px;font-size:20px;">Nové v predaji</h1>
      <p style="margin:0 0 16px;color:#475569;line-height:1.5;">
        Ahoj{{#if meno}} {{meno}}{{/if}}, za posledný týždeň pribudlo {{pocet}} nových podujatí:
      </p>
      {{{podujatia_html}}}
      <p style="margin:20px 0 0;">${AUTO_TLACIDLO("{{katalog_url}}", "Pozrieť všetko")}</p>`);

const AUTO_SLABY_HTML = autoObal(`
      <h1 style="margin:0 0 8px;font-size:20px;">{{event_title}}</h1>
      <p style="margin:0 0 16px;color:#475569;line-height:1.5;">
        Ahoj{{#if meno}} {{meno}}{{/if}}, o pár dní je tu podujatie, ktoré by ťa mohlo zaujímať.
      </p>
      <table style="width:100%;border-collapse:collapse;font-size:14px;margin-bottom:20px;">
        <tr><td style="padding:4px 0;color:#64748b;">Kedy</td><td style="padding:4px 0;font-weight:600;">{{event_date}}{{#if event_time}} · {{event_time}}{{/if}}</td></tr>
        <tr><td style="padding:4px 0;color:#64748b;">Kde</td><td style="padding:4px 0;">{{venue}}, {{city}}</td></tr>
        {{#if cena_od}}<tr><td style="padding:4px 0;color:#64748b;">Vstupenky</td><td style="padding:4px 0;">od {{cena_od}}</td></tr>{{/if}}
      </table>
      ${AUTO_TLACIDLO("{{event_url}}", "Kúpiť vstupenky")}`);

const AUTO_ODHLASENIE_VAR = {
  key: "odhlasit_url",
  label: "Odhlásenie z noviniek jedným klikom (povinné)",
  example: "https://eticketo.eu/newsletter/odhlasit?…",
};
const AUTO_MENO_VAR = { key: "meno", label: "Krstné meno (môže chýbať)", example: "Jana" };
const AUTO_ZOZNAM_VAR = {
  key: "podujatia_html",
  label: "Zoznam podujatí (hotové HTML, vkladá sa ako {{{podujatia_html}}})",
  example: "…",
};

/**
 * Vstavané znenie. Používa sa, kým šablóna v databáze nie je (alebo je vypnutá),
 * a admin sa naň vie kedykoľvek vrátiť tlačidlom „Obnoviť pôvodné".
 */

const REMINDER_HTML = `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:560px;margin:0 auto;color:#111">
<h2 style="margin:0 0 4px">Zajtra sa vidíme</h2>
<p style="margin:0 0 16px;color:#555">{{event_title}}</p>
<table style="border-collapse:collapse;margin:0 0 20px">
  <tr><td style="padding:4px 12px 4px 0;color:#666">Kedy:</td><td><strong>{{event_date}} o {{event_time}}</strong></td></tr>
  <tr><td style="padding:4px 12px 4px 0;color:#666">Kde:</td><td>{{venue}}, {{city}}</td></tr>
  <tr><td style="padding:4px 12px 4px 0;color:#666">Vstupenky:</td><td>{{ticket_count}}</td></tr>
</table>
<p style="margin:0 0 20px">
  <a href="{{tickets_url}}" style="display:inline-block;background:#0f172a;color:#fff;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:600;">
    Otvoriť vstupenky
  </a>
</p>
<p style="margin:0;color:#666;font-size:13px">
  Pri vstupe stačí ukázať QR kód z telefónu. Nemusíš nič tlačiť.
</p>
</div>`;

const WAITLIST_HTML = `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:560px;margin:0 auto;color:#111">
<h2 style="margin:0 0 4px">Uvoľnili sa vstupenky</h2>
<p style="margin:0 0 16px;color:#555">{{event_title}}</p>
<table style="border-collapse:collapse;margin:0 0 20px">
  <tr><td style="padding:4px 12px 4px 0;color:#666">Kedy:</td><td><strong>{{event_date}} o {{event_time}}</strong></td></tr>
  <tr><td style="padding:4px 12px 4px 0;color:#666">Kde:</td><td>{{venue}}, {{city}}</td></tr>
  <tr><td style="padding:4px 12px 4px 0;color:#666">Voľných:</td><td>{{available}}</td></tr>
</table>
<p style="margin:0 0 20px">
  <a href="{{event_url}}" style="display:inline-block;background:#0f172a;color:#fff;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:600;">
    Kúpiť vstupenky
  </a>
</p>
<p style="margin:0;color:#666;font-size:13px">
  Píšeme všetkým, ktorí čakali, takže sa ponáhľaj — kto príde prvý, ten kúpi.
</p>
</div>`;

const CANCEL_HTML = `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:560px;margin:0 auto;color:#111">
<h2 style="margin:0 0 4px">Podujatie sa ruší</h2>
<p style="margin:0 0 16px;color:#555">{{event_title}}</p>
<p>Dobrý deň {{customer_name}},</p>
<p>mrzí nás to, ale podujatie <strong>{{event_title}}</strong> ({{event_date}}) sa ruší.</p>
<table style="border-collapse:collapse;margin:16px 0">
  <tr><td style="padding:4px 12px 4px 0;color:#666;vertical-align:top">Dôvod:</td><td>{{reason}}</td></tr>
  <tr><td style="padding:4px 12px 4px 0;color:#666">Objednávka:</td><td>#{{order_short}}</td></tr>
</table>
<p>{{refund_note}}</p>
<p style="margin:0;color:#666;font-size:13px">
  Vaše vstupenky na toto podujatie už neplatia. Ak by čokoľvek nesedelo, odpíšte na tento e-mail.
</p>
<p style="color:#888;font-size:12px;margin-top:24px">eticketo.eu</p>
</div>`;

// --- Platba prevodom ---------------------------------------------------
// Variabilný symbol je tu to najdôležitejšie: bez neho sa platba nespáruje
// a zákazník skončí medzi nespárovanými platbami u supportu. Preto je v tele
// zvýraznený a je aj v predmete, nech sa dá nájsť vyhľadaním v pošte.

const TRANSFER_BOX = `<table style="border-collapse:collapse;margin:16px 0;width:100%;background:#f8fafc;border-radius:8px">
  <tr><td style="padding:10px 12px;color:#666">IBAN</td><td style="padding:10px 12px;font-weight:700;font-family:ui-monospace,monospace">{{iban}}</td></tr>
  {{#if holder}}<tr><td style="padding:10px 12px;color:#666">Príjemca</td><td style="padding:10px 12px">{{holder}}</td></tr>{{/if}}
  {{#if bank_name}}<tr><td style="padding:10px 12px;color:#666">Banka</td><td style="padding:10px 12px">{{bank_name}}</td></tr>{{/if}}
  <tr><td style="padding:10px 12px;color:#666">Variabilný symbol</td><td style="padding:10px 12px;font-weight:700;font-family:ui-monospace,monospace">{{variable_symbol}}</td></tr>
  <tr><td style="padding:10px 12px;color:#666">Suma</td><td style="padding:10px 12px;font-weight:700">{{total}} {{currency}}</td></tr>
</table>`;

const TRANSFER_INSTRUCTIONS_HTML = `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:560px;margin:0 auto;color:#111">
<h2 style="margin:0 0 4px">Zaplaťte prevodom</h2>
<p style="margin:0 0 16px;color:#555">{{event_title}}</p>
<p>Dobrý deň {{customer_name}},</p>
<p>vstupenky sme pre vás odložili. Pošlite prosím platbu na tento účet:</p>
${TRANSFER_BOX}
<p><strong>Variabilný symbol nevynechajte</strong> — podľa neho platbu priradíme k vašej objednávke.</p>
{{#if due_date}}<p>Platba musí doraziť do <strong>{{due_date}}</strong>. Po tomto termíne miesta uvoľníme ďalším záujemcom.</p>{{/if}}
<p style="margin:0;color:#666;font-size:13px">
  Vstupenky vám pošleme hneď, ako peniaze prídu na účet — býva to jeden až dva pracovné dni.
  Objednávka #{{order_short}}{{#if event_date}}, {{event_date}} {{event_time}}, {{venue}}, {{city}}{{/if}}.
</p>
<p style="color:#888;font-size:12px;margin-top:24px">eticketo.eu</p>
</div>`;

const TRANSFER_REMINDER_HTML = `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:560px;margin:0 auto;color:#111">
<h2 style="margin:0 0 4px">Platba zatiaľ nedorazila</h2>
<p style="margin:0 0 16px;color:#555">{{event_title}}</p>
<p>Dobrý deň {{customer_name}},</p>
<p>vaše vstupenky stále držíme, ale platbu sme zatiaľ nedostali.</p>
${TRANSFER_BOX}
{{#if due_date}}<p>Ak platba nedorazí do <strong>{{due_date}}</strong>, objednávku zrušíme a miesta uvoľníme.</p>{{/if}}
<p style="margin:0;color:#666;font-size:13px">
  Ak ste už zaplatili, tento e-mail pokojne ignorujte — platby z banky k nám chodia s malým oneskorením.
  Objednávka #{{order_short}}.
</p>
<p style="color:#888;font-size:12px;margin-top:24px">eticketo.eu</p>
</div>`;

const TRANSFER_CANCEL_HTML = `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:560px;margin:0 auto;color:#111">
<h2 style="margin:0 0 4px">Objednávku sme zrušili</h2>
<p style="margin:0 0 16px;color:#555">{{event_title}}</p>
<p>Dobrý deň {{customer_name}},</p>
<p>platba za objednávku <strong>#{{order_short}}</strong> nedorazila v termíne, takže sme miesta uvoľnili ďalším záujemcom.</p>
<p>Ak máte o vstupenky stále záujem, objednajte si ich prosím znova: <a href="{{order_url}}">{{order_url}}</a></p>
<p style="margin:0;color:#666;font-size:13px">
  Ak ste platbu odoslali a napriek tomu vám prišiel tento e-mail, odpíšte nám — peniaze dohľadáme a buď
  objednávku obnovíme, alebo platbu vrátime.
</p>
<p style="color:#888;font-size:12px;margin-top:24px">eticketo.eu</p>
</div>`;

const ORGANIZER_INVITE_HTML = `<div style="font-family:system-ui,-apple-system,'Segoe UI',sans-serif;max-width:560px;margin:0 auto;color:#111">
<h2 style="margin:0 0 4px">Vitajte v eticketo.eu</h2>
<p style="margin:0 0 16px;color:#555">Konto organizátora je pripravené</p>
<p>Dobrý deň {{organizer_name}},</p>
<p>založili sme vám konto organizátora. Heslo si nastavíte sami — my ho nevidíme a nikde ho neposielame:</p>
<p style="margin:0 0 20px">
  <a href="{{set_password_url}}" style="display:inline-block;background:#0f172a;color:#fff;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:600;">
    Nastaviť heslo
  </a>
</p>
<p style="margin:0 0 16px;color:#666;font-size:13px">
  Odkaz je jednorazový a po nastavení hesla sa prihlásite na <a href="{{login_url}}">{{login_url}}</a>.
</p>
<table style="border-collapse:collapse;margin:0 0 20px">
  <tr><td style="padding:4px 12px 4px 0;color:#666">Vaša správa podujatí:</td><td><a href="{{organizer_url}}">{{organizer_url}}</a></td></tr>
  {{#if subdomain_url}}<tr><td style="padding:4px 12px 4px 0;color:#666">Vaša adresa predaja:</td><td><a href="{{subdomain_url}}">{{subdomain_url}}</a></td></tr>{{/if}}
</table>
<p style="margin:0;color:#666;font-size:13px">
  Ak ste o konto nežiadali, tento e-mail ignorujte — bez nastavenia hesla sa doň nikto nedostane.
</p>
<p style="color:#888;font-size:12px;margin-top:24px">eticketo.eu</p>
</div>`;

export const DEFAULT_TEMPLATES: Record<TemplateKey, TemplateDefinition> = {
  tickets: {
    key: "tickets",
    name: "Vstupenky po zaplatení",
    description: "Odchádza zákazníkovi hneď po pripísaní platby. V prílohe je PDF so vstupenkami.",
    subject: "Vstupenky: {{event_title}}",
    html: TICKETS_HTML,
    text: "Platba prebehla v poriadku. Vstupenky nájdeš v prílohe alebo online: {{tickets_url}}",
    variables: [
      { key: "customer_name", label: "Krstné meno zákazníka", example: "Peter" },
      { key: "order_short", label: "Skrátené číslo objednávky", example: "A1B2C3D4" },
      { key: "event_title", label: "Názov podujatia", example: "Symfonický koncert" },
      { key: "event_date", label: "Dátum konania", example: "2026-09-16" },
      { key: "event_time", label: "Čas začiatku", example: "19:00" },
      { key: "venue", label: "Miesto konania", example: "Historická budova SND" },
      { key: "city", label: "Mesto", example: "Bratislava" },
      { key: "ticket_count", label: "Počet vstupeniek", example: "2" },
      { key: "ticket_sentence", label: "Veta o počte vstupeniek", example: "2 vstupenky nájdeš" },
      { key: "total", label: "Zaplatená suma", example: "58.00" },
      { key: "currency", label: "Mena", example: "EUR" },
      { key: "tickets_url", label: "Odkaz na vstupenky online", example: "https://eticketo.eu/…" },
      {
        key: "invoice_url",
        label: "Odkaz na faktúru (môže chýbať)",
        example: "https://…/faktura.pdf",
      },
    ],
  },
  reminder: {
    key: "reminder",
    name: "Pripomienka pred podujatím",
    description: 'Odchádza deň pred termínom. Znižuje neúčasť aj otázky typu „kde mám vstupenku".',
    subject: "Zajtra: {{event_title}}",
    html: REMINDER_HTML,
    text: "Zajtra {{event_date}} o {{event_time}} — {{event_title}}, {{venue}}, {{city}}. Vstupenky: {{tickets_url}}",
    variables: [
      { key: "customer_name", label: "Krstné meno zákazníka", example: "Peter" },
      { key: "event_title", label: "Názov podujatia", example: "Symfonický koncert" },
      { key: "event_date", label: "Dátum konania", example: "16. 9. 2026" },
      { key: "event_time", label: "Čas začiatku", example: "19:00" },
      { key: "venue", label: "Miesto konania", example: "Historická budova SND" },
      { key: "city", label: "Mesto", example: "Bratislava" },
      { key: "ticket_count", label: "Počet vstupeniek", example: "2" },
      { key: "tickets_url", label: "Odkaz na vstupenky online", example: "https://eticketo.eu/…" },
    ],
  },
  waitlist: {
    key: "waitlist",
    name: "Uvoľnené vstupenky",
    description: "Odchádza tým, ktorí sa zapísali na čakačku, keď sa miesta uvoľnia.",
    subject: "Uvoľnili sa vstupenky: {{event_title}}",
    html: WAITLIST_HTML,
    text: "Uvoľnili sa vstupenky na {{event_title}} ({{event_date}} o {{event_time}}). Kúpiť: {{event_url}}",
    variables: [
      { key: "event_title", label: "Názov podujatia", example: "Symfonický koncert" },
      { key: "event_date", label: "Dátum konania", example: "16. 9. 2026" },
      { key: "event_time", label: "Čas začiatku", example: "19:00" },
      { key: "venue", label: "Miesto konania", example: "Historická budova SND" },
      { key: "city", label: "Mesto", example: "Bratislava" },
      { key: "available", label: "Koľko sa uvoľnilo", example: "4" },
      { key: "event_url", label: "Odkaz na podujatie", example: "https://eticketo.eu/events/…" },
    ],
  },
  refund: {
    key: "refund",
    name: "Potvrdenie refundácie",
    description: "Odchádza zákazníkovi, keď admin alebo organizátor vráti peniaze.",
    subject: "eticketo.eu — refund objednávky #{{order_short}}",
    html: REFUND_HTML,
    text: "Refund za objednávku #{{order_short}} vo výške {{amount}} {{currency}} bol spracovaný.",
    variables: [
      { key: "customer_name", label: "Meno zákazníka", example: "Peter Novák" },
      { key: "order_short", label: "Skrátené číslo objednávky", example: "A1B2C3D4" },
      { key: "amount", label: "Vrátená suma", example: "29.00" },
      { key: "currency", label: "Mena", example: "EUR" },
      { key: "refund_type", label: "Plný alebo čiastočný refund", example: "Plný refund" },
      { key: "reason", label: "Dôvod (môže chýbať)", example: "Zrušené podujatie" },
    ],
  },
  cancel: {
    key: "cancel",
    name: "Zrušenie podujatia",
    description:
      "Odchádza všetkým, ktorí majú zaplatenú vstupenku, keď sa podujatie alebo termín ruší. " +
      "Posiela sa aj vtedy, keď sa peniaze nevracajú automaticky.",
    subject: "eticketo.eu — zrušené: {{event_title}}",
    html: CANCEL_HTML,
    text:
      "Podujatie {{event_title}} ({{event_date}}) sa ruší. Dôvod: {{reason}}. " +
      "Objednávka #{{order_short}}. {{refund_note}}",
    variables: [
      { key: "customer_name", label: "Meno zákazníka", example: "Peter Novák" },
      { key: "event_title", label: "Názov podujatia", example: "Symfonický koncert" },
      { key: "event_date", label: "Dátum podujatia", example: "14. 9. 2026" },
      { key: "reason", label: "Dôvod zrušenia", example: "Choroba účinkujúceho" },
      { key: "order_short", label: "Skrátené číslo objednávky", example: "A1B2C3D4" },
      {
        key: "refund_note",
        label: "Veta o peniazoch podľa toho, ako refund dopadol",
        example: "Sumu 29.00 EUR posielame späť na účet, z ktorého ste platili.",
      },
    ],
  },
  transfer_instructions: {
    key: "transfer_instructions",
    name: "Platba prevodom — údaje",
    description:
      "Odchádza hneď po objednaní, keď si zákazník zvolí platbu prevodom. Obsahuje IBAN, " +
      "variabilný symbol a lehotu.",
    subject: "Platobné údaje — {{event_title}} (VS {{variable_symbol}})",
    html: TRANSFER_INSTRUCTIONS_HTML,
    text:
      "Zaplaťte prosím {{total}} {{currency}} na účet {{iban}}, variabilný symbol " +
      "{{variable_symbol}}. Objednávka #{{order_short}}.",
    variables: [
      { key: "customer_name", label: "Krstné meno zákazníka", example: "Peter" },
      { key: "order_short", label: "Skrátené číslo objednávky", example: "A1B2C3D4" },
      { key: "event_title", label: "Názov podujatia", example: "Symfonický koncert" },
      { key: "event_date", label: "Dátum konania", example: "16. 9. 2026" },
      { key: "event_time", label: "Čas začiatku", example: "19:00" },
      { key: "venue", label: "Miesto konania", example: "Historická budova SND" },
      { key: "city", label: "Mesto", example: "Bratislava" },
      { key: "total", label: "Suma na úhradu", example: "25.00" },
      { key: "currency", label: "Mena", example: "EUR" },
      { key: "iban", label: "Účet, na ktorý sa platí", example: "SK00 0900 0000 0000 1111 2222" },
      { key: "holder", label: "Majiteľ účtu (môže chýbať)", example: "eticketo s.r.o." },
      { key: "bank_name", label: "Názov banky (môže chýbať)", example: "Slovenská sporiteľňa" },
      { key: "variable_symbol", label: "Variabilný symbol", example: "0015501234" },
      { key: "due_date", label: "Dokedy má platba doraziť", example: "18. 9. 2026" },
      {
        key: "order_url",
        label: "Odkaz na moje objednávky",
        example: "https://eticketo.eu/account",
      },
    ],
  },
  transfer_reminder: {
    key: "transfer_reminder",
    name: "Platba prevodom — pripomienka",
    description: "Odchádza, keď platba nedorazila a do konca lehoty zostáva posledný kus času.",
    subject: "Pripomienka platby — {{event_title}} (VS {{variable_symbol}})",
    html: TRANSFER_REMINDER_HTML,
    text:
      "Platbu {{total}} {{currency}} sme zatiaľ nedostali. Účet {{iban}}, variabilný symbol " +
      "{{variable_symbol}}, termín {{due_date}}.",
    variables: [
      { key: "customer_name", label: "Krstné meno zákazníka", example: "Peter" },
      { key: "order_short", label: "Skrátené číslo objednávky", example: "A1B2C3D4" },
      { key: "event_title", label: "Názov podujatia", example: "Symfonický koncert" },
      { key: "event_date", label: "Dátum konania", example: "16. 9. 2026" },
      { key: "event_time", label: "Čas začiatku", example: "19:00" },
      { key: "venue", label: "Miesto konania", example: "Historická budova SND" },
      { key: "city", label: "Mesto", example: "Bratislava" },
      { key: "total", label: "Suma na úhradu", example: "25.00" },
      { key: "currency", label: "Mena", example: "EUR" },
      { key: "iban", label: "Účet, na ktorý sa platí", example: "SK00 0900 0000 0000 1111 2222" },
      { key: "holder", label: "Majiteľ účtu (môže chýbať)", example: "eticketo s.r.o." },
      { key: "bank_name", label: "Názov banky (môže chýbať)", example: "Slovenská sporiteľňa" },
      { key: "variable_symbol", label: "Variabilný symbol", example: "0015501234" },
      { key: "due_date", label: "Dokedy má platba doraziť", example: "18. 9. 2026" },
      {
        key: "order_url",
        label: "Odkaz na moje objednávky",
        example: "https://eticketo.eu/account",
      },
    ],
  },
  transfer_cancel: {
    key: "transfer_cancel",
    name: "Platba prevodom — zrušenie",
    description:
      "Odchádza, keď lehota uplynula a miesta sa uvoľnili. Posiela sa vždy — zákazník sa to " +
      "nesmie dozvedieť až pri dverách.",
    subject: "Zrušená objednávka #{{order_short}} — {{event_title}}",
    html: TRANSFER_CANCEL_HTML,
    text:
      "Platba za objednávku #{{order_short}} nedorazila v termíne, objednávku sme zrušili. " +
      "Objednať znova: {{order_url}}",
    variables: [
      { key: "customer_name", label: "Krstné meno zákazníka", example: "Peter" },
      { key: "order_short", label: "Skrátené číslo objednávky", example: "A1B2C3D4" },
      { key: "event_title", label: "Názov podujatia", example: "Symfonický koncert" },
      { key: "event_date", label: "Dátum konania", example: "16. 9. 2026" },
      { key: "event_time", label: "Čas začiatku", example: "19:00" },
      { key: "venue", label: "Miesto konania", example: "Historická budova SND" },
      { key: "city", label: "Mesto", example: "Bratislava" },
      { key: "total", label: "Suma na úhradu", example: "25.00" },
      { key: "currency", label: "Mena", example: "EUR" },
      { key: "iban", label: "Účet, na ktorý sa platí", example: "SK00 0900 0000 0000 1111 2222" },
      { key: "holder", label: "Majiteľ účtu (môže chýbať)", example: "eticketo s.r.o." },
      { key: "bank_name", label: "Názov banky (môže chýbať)", example: "Slovenská sporiteľňa" },
      { key: "variable_symbol", label: "Variabilný symbol", example: "0015501234" },
      { key: "due_date", label: "Dokedy má platba doraziť", example: "18. 9. 2026" },
      {
        key: "order_url",
        label: "Odkaz na moje objednávky",
        example: "https://eticketo.eu/account",
      },
    ],
  },
  auto_nedokonceny_nakup: {
    key: "auto_nedokonceny_nakup",
    name: "Marketing: nedokončený nákup",
    description:
      "Automatizácia: hodinu po vypršaní nezaplatenej objednávky, len odberateľom newslettera.",
    subject: "{{event_title}} — vstupenky sú stále v predaji",
    html: AUTO_NEDOKONCENY_HTML,
    text:
      "Ahoj {{meno}}, nákup na {{event_title}} ({{event_date}} {{event_time}}, {{venue}}, {{city}}) sa nedokončil. " +
      "Vstupenky sú v predaji: {{event_url}}\n\nOdhlásiť sa z noviniek: {{odhlasit_url}}",
    variables: [
      AUTO_MENO_VAR,
      { key: "event_title", label: "Názov podujatia", example: "Štefanská zábava" },
      { key: "event_date", label: "Dátum", example: "26. 12. 2026" },
      { key: "event_time", label: "Čas", example: "20:30" },
      { key: "venue", label: "Miesto", example: "Bar Ihrisko" },
      { key: "city", label: "Mesto", example: "Vechec" },
      { key: "event_url", label: "Odkaz na podujatie", example: "https://eticketo.eu/events/…" },
      AUTO_ODHLASENIE_VAR,
    ],
  },
  auto_po_podujati: {
    key: "auto_po_podujati",
    name: "Marketing: po podujatí",
    description:
      "Automatizácia: deň po termíne poďakovanie a tri nadchádzajúce podujatia, len odberateľom newslettera.",
    subject: "Ďakujeme za {{event_title}} — čo ďalej?",
    html: AUTO_PO_PODUJATI_HTML,
    text:
      "Ďakujeme za návštevu podujatia {{event_title}}. Ďalšie podujatia: {{{podujatia_html}}}\n{{katalog_url}}\n\n" +
      "Odhlásiť sa z noviniek: {{odhlasit_url}}",
    variables: [
      AUTO_MENO_VAR,
      { key: "event_title", label: "Navštívené podujatie", example: "Štefanská zábava" },
      AUTO_ZOZNAM_VAR,
      { key: "katalog_url", label: "Odkaz na katalóg", example: "https://eticketo.eu/events" },
      AUTO_ODHLASENIE_VAR,
    ],
  },
  auto_nove_podujatia: {
    key: "auto_nove_podujatia",
    name: "Marketing: týždenný súhrn nových podujatí",
    description:
      "Automatizácia: v pondelok ráno nové podujatia za posledný týždeň, len odberateľom newslettera.",
    subject: "Nové na eticketo.eu: {{pocet}} podujatí",
    html: AUTO_NOVE_HTML,
    text:
      "Za posledný týždeň pribudlo {{pocet}} podujatí: {{{podujatia_html}}}\n{{katalog_url}}\n\n" +
      "Odhlásiť sa z noviniek: {{odhlasit_url}}",
    variables: [
      AUTO_MENO_VAR,
      { key: "pocet", label: "Počet nových podujatí", example: "4" },
      AUTO_ZOZNAM_VAR,
      { key: "katalog_url", label: "Odkaz na katalóg", example: "https://eticketo.eu/events" },
      AUTO_ODHLASENIE_VAR,
    ],
  },
  auto_slaby_predaj: {
    key: "auto_slaby_predaj",
    name: "Marketing: propagácia podujatia",
    description:
      "Automatizácia: podujatie so slabým predajom, ktorého organizátor zapol propagáciu — odberateľom z rovnakého mesta alebo žánru.",
    subject: "{{event_title}} — {{event_date}}, {{city}}",
    html: AUTO_SLABY_HTML,
    text:
      "{{event_title}} — {{event_date}} {{event_time}}, {{venue}}, {{city}}. Vstupenky: {{event_url}}\n\n" +
      "Odhlásiť sa z noviniek: {{odhlasit_url}}",
    variables: [
      AUTO_MENO_VAR,
      { key: "event_title", label: "Názov podujatia", example: "Koncert" },
      { key: "event_date", label: "Dátum", example: "20. 12. 2026" },
      { key: "event_time", label: "Čas", example: "19:00" },
      { key: "venue", label: "Miesto", example: "Dom kultúry" },
      { key: "city", label: "Mesto", example: "Trnava" },
      { key: "cena_od", label: "Cena od (môže chýbať)", example: "12,00 €" },
      { key: "event_url", label: "Odkaz na podujatie", example: "https://eticketo.eu/events/…" },
      AUTO_ODHLASENIE_VAR,
    ],
  },
  organizer_invite: {
    key: "organizer_invite",
    name: "Pozvánka organizátorovi",
    description:
      "Odchádza po založení konta organizátora. Obsahuje jednorazový odkaz, na ktorom si nastaví vlastné heslo — admin heslo nevidí.",
    subject: "Konto organizátora na eticketo.eu je pripravené",
    html: ORGANIZER_INVITE_HTML,
    text:
      "Dobrý deň {{organizer_name}}, založili sme vám konto organizátora. Heslo si nastavte tu: " +
      "{{set_password_url}} — potom sa prihlásite na {{login_url}}. Správa podujatí: {{organizer_url}}",
    variables: [
      { key: "organizer_name", label: "Oslovenie organizátora", example: "Peter" },
      {
        key: "set_password_url",
        label: "Jednorazový odkaz na nastavenie hesla",
        example: "https://eticketo.eu/…",
      },
      { key: "login_url", label: "Odkaz na prihlásenie", example: "https://eticketo.eu/login" },
      {
        key: "organizer_url",
        label: "Správa podujatí organizátora",
        example: "https://eticketo.eu/organizer",
      },
      {
        key: "subdomain_url",
        label: "Vlastná adresa predaja (môže chýbať)",
        example: "https://bbd.eticketo.eu",
      },
    ],
  },
};

export const TEMPLATE_KEYS = Object.keys(DEFAULT_TEMPLATES) as TemplateKey[];

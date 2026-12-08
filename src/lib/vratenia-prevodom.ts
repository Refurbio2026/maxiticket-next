// Vrátenia peňazí bankovým prevodom (`refund_tasks`) — čistá logika.
//
// Úlohu zakladá systém tam, kde brána peniaze vrátiť nevie: refund objednávky
// zaplatenej prevodom, preplatok alebo platba, ktorá prišla po lehote
// (párovanie výpisov). Peniaze posiela človek z účtu platformy; táto stránka
// mu na to dá hromadný príkaz SEPA a odchádzajúcu platbu z výpisu potom
// párovanie samo spáruje s úlohou a uzavrie ju (`potvrd_vratenie`).
//
// Životný cyklus:
//   requested → approved → exported → sent → confirmed
//   requested / approved / exported → rejected   (s dôvodom)
//   rejected  → requested                         (znovu otvoriť)
//   approved / exported → requested               (späť na úpravu)
// `sent → confirmed` robí spravidla párovanie výpisu, ručne len výnimočne.

import { formatujIban, platnyIban } from "./organizer-profile";

export type StavVratenia =
  "requested" | "approved" | "exported" | "sent" | "confirmed" | "rejected";

export const STAVY_VRATENIA: Record<StavVratenia, string> = {
  requested: "Na schválenie",
  approved: "Schválené",
  exported: "V príkaze",
  sent: "Odoslané",
  confirmed: "Potvrdené výpisom",
  rejected: "Zamietnuté",
};

export const DOVODY_VRATENIA: Record<string, string> = {
  overpaid: "Preplatok",
  already_paid: "Zaplatené dvakrát",
  seats_unavailable: "Platba po lehote / sedadlá predané",
  reservation_cancelled: "Rezervácia zrušená",
  chargeback: "Chargeback",
  customer_request: "Refund na žiadosť",
  event_cancelled: "Zrušené podujatie",
};

/** Otvorené = zákazník ešte peniaze nemá potvrdené. */
export const OTVORENE: StavVratenia[] = ["requested", "approved", "exported", "sent"];

const PRECHODY: Record<StavVratenia, StavVratenia[]> = {
  requested: ["approved", "rejected"],
  approved: ["exported", "sent", "requested", "rejected"],
  exported: ["sent", "requested", "rejected"],
  sent: ["confirmed"],
  confirmed: [],
  rejected: ["requested"],
};

export function mozePrejst(z: StavVratenia, na: StavVratenia): boolean {
  return PRECHODY[z]?.includes(na) ?? false;
}

/** Údaje príjemcu sa smú meniť len pred odoslaním peňazí. */
export function daSaUpravit(stav: StavVratenia): boolean {
  return stav === "requested" || stav === "rejected";
}

export function cistyIban(iban: string | null | undefined): string {
  return (iban ?? "").replace(/[\s-]/g, "").toUpperCase();
}

/** Čo bráni schváleniu — prázdne pole = dá sa schváliť. */
export function chybaPredSchvalenim(u: {
  iban: string | null;
  holder_name: string | null;
  amount: number;
}): string[] {
  const chyby: string[] = [];
  if (!u.iban) chyby.push("chýba IBAN zákazníka");
  else if (!platnyIban(u.iban)) chyby.push("IBAN nie je platný");
  if (!u.holder_name?.trim()) chyby.push("chýba meno majiteľa účtu");
  if (!(u.amount > 0)) chyby.push("suma musí byť kladná");
  return chyby;
}

export { formatujIban, platnyIban };

// ---------------------------------------------------------------------------
// Hromadný príkaz SEPA (pain.001.001.03)
//
// Formát, ktorý vedia importovať internet bankingy slovenských bánk (Tatra
// banka, SLSP, VÚB, ČSOB…). Banka príkaz nepošle sama — človek ho v bankingu
// nahrá a autorizuje. BIC sa od 2016 v SEPA nevyžaduje, preto NOTPROVIDED.
// ---------------------------------------------------------------------------

export type PolozkaPrikazu = {
  id: string;
  amount: number;
  iban: string;
  holder_name: string;
  /** Text pre príjemcu, napr. „Vratenie objednavky 1a2b3c4d". */
  sprava: string;
  /** Variabilný symbol (len číslice), ak ho máme. */
  vs?: string | null;
};

export type Platitel = { iban: string; nazov: string };

/** XML escape + odstránenie znakov mimo SEPA znakovej sady (banky ich odmietajú). */
export function sepaText(s: string, max: number): string {
  const bezDiakritiky = s.normalize("NFD").replace(/[̀-ͯ]/g, "");
  const povolene = bezDiakritiky.replace(/[^A-Za-z0-9/\-?:().,'+ ]/g, " ").replace(/\s+/g, " ");
  return povolene
    .trim()
    .slice(0, max)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

const suma = (n: number) => (Math.round(n * 100) / 100).toFixed(2);

export function sepaPrikaz(opts: {
  platitel: Platitel;
  polozky: PolozkaPrikazu[];
  /** Jedinečné id dávky (max 35 znakov). */
  idDavky: string;
  /** ISO čas vytvorenia. */
  vytvorene: string;
  /** Dátum splatnosti YYYY-MM-DD. */
  splatnost: string;
}): string {
  const { platitel, polozky, idDavky, vytvorene, splatnost } = opts;
  if (polozky.length === 0) throw new Error("Príkaz je prázdny.");
  if (!platnyIban(platitel.iban)) throw new Error("IBAN účtu platformy nie je platný.");
  for (const p of polozky) {
    if (!platnyIban(p.iban)) throw new Error(`Neplatný IBAN pri vrátení ${p.id.slice(0, 8)}.`);
    if (!(p.amount > 0)) throw new Error(`Nekladná suma pri vrátení ${p.id.slice(0, 8)}.`);
  }
  const spolu = suma(polozky.reduce((a, p) => a + Math.round(p.amount * 100), 0) / 100);
  const id = sepaText(idDavky, 35);
  const nazov = sepaText(platitel.nazov, 70);

  const transakcie = polozky
    .map((p) => {
      const e2e = sepaText(p.vs ? `/VS${p.vs}/SS/KS` : p.id.replace(/-/g, "").slice(0, 35), 35);
      return `      <CdtTrfTxInf>
        <PmtId><EndToEndId>${e2e}</EndToEndId></PmtId>
        <Amt><InstdAmt Ccy="EUR">${suma(p.amount)}</InstdAmt></Amt>
        <Cdtr><Nm>${sepaText(p.holder_name, 70)}</Nm></Cdtr>
        <CdtrAcct><Id><IBAN>${cistyIban(p.iban)}</IBAN></Id></CdtrAcct>
        <RmtInf><Ustrd>${sepaText(p.sprava, 140)}</Ustrd></RmtInf>
      </CdtTrfTxInf>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<Document xmlns="urn:iso:std:iso:20022:tech:xsd:pain.001.001.03" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <CstmrCdtTrfInitn>
    <GrpHdr>
      <MsgId>${id}</MsgId>
      <CreDtTm>${vytvorene.slice(0, 19)}</CreDtTm>
      <NbOfTxs>${polozky.length}</NbOfTxs>
      <CtrlSum>${spolu}</CtrlSum>
      <InitgPty><Nm>${nazov}</Nm></InitgPty>
    </GrpHdr>
    <PmtInf>
      <PmtInfId>${id}</PmtInfId>
      <PmtMtd>TRF</PmtMtd>
      <NbOfTxs>${polozky.length}</NbOfTxs>
      <CtrlSum>${spolu}</CtrlSum>
      <PmtTpInf><SvcLvl><Cd>SEPA</Cd></SvcLvl></PmtTpInf>
      <ReqdExctnDt>${splatnost}</ReqdExctnDt>
      <Dbtr><Nm>${nazov}</Nm></Dbtr>
      <DbtrAcct><Id><IBAN>${cistyIban(platitel.iban)}</IBAN></Id></DbtrAcct>
      <DbtrAgt><FinInstnId><Othr><Id>NOTPROVIDED</Id></Othr></FinInstnId></DbtrAgt>
      <ChrgBr>SLEV</ChrgBr>
${transakcie}
    </PmtInf>
  </CstmrCdtTrfInitn>
</Document>
`;
}

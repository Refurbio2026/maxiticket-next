// Telegram skupina — čistá logika bez siete a databázy (kvôli testom).
//
// Z aktualizácie Bot API vyberieme len to, čo ukladáme: text, autora, čas,
// úpravu, odpoveď a prílohy. Všetko, čo príde z Telegramu, je vstup od ľudí
// a tak sa s tým zaobchádza — dĺžka je orezaná, nič sa nevykonáva.

/** Strop textu správy v databáze. Telegram sám pustí 4096 (popis 1024). */
export const MAX_TEXT = 4096;
/** Strop jednej prílohy — Bot API (getFile) väčší súbor stiahnuť nevie. */
export const MAX_PRILOHA_BAJTOV = 20 * 1024 * 1024;

export type TgUser = {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
};

type TgSubor = {
  file_id: string;
  file_unique_id: string;
  file_size?: number;
  file_name?: string;
  mime_type?: string;
};

export type TgMessage = {
  message_id: number;
  date: number;
  edit_date?: number;
  chat: { id: number; type: string; title?: string };
  from?: TgUser;
  text?: string;
  caption?: string;
  reply_to_message?: { message_id: number };
  photo?: TgSubor[];
  document?: TgSubor;
  video?: TgSubor;
  audio?: TgSubor;
  voice?: TgSubor;
  video_note?: TgSubor;
  animation?: TgSubor;
  sticker?: TgSubor & { emoji?: string };
  migrate_to_chat_id?: number;
};

export type TgUpdate = {
  update_id: number;
  message?: TgMessage;
  edited_message?: TgMessage;
};

export type Priloha = {
  typ: string;
  file_id: string;
  file_unique_id: string;
  nazov: string | null;
  mime: string | null;
  velkost: number | null;
  /** Cesta v buckete `telegram-prilohy`; null = nestiahnutá (veľká, chyba). */
  cesta?: string | null;
  chyba?: string | null;
};

export type SpravaNaUlozenie = {
  chat_id: number;
  message_id: number;
  autor_tg_id: number | null;
  autor_meno: string | null;
  autor_username: string | null;
  je_bot: boolean;
  text: string | null;
  odoslana_at: string;
  upravena_at: string | null;
  odpoved_na_message_id: number | null;
  prilohy: Priloha[];
};

export function jeSkupina(typ: string | undefined): boolean {
  return typ === "group" || typ === "supergroup";
}

export function menoAutora(u: TgUser | undefined): string | null {
  if (!u) return null;
  const m = [u.first_name, u.last_name].filter(Boolean).join(" ").trim();
  return orez(m || u.username || String(u.id), 200);
}

export function orez(t: string, max: number): string {
  return t.length > max ? t.slice(0, max) : t;
}

const iso = (unix: number) => new Date(unix * 1000).toISOString();

export function prilohySpravy(m: TgMessage): Priloha[] {
  const p: Priloha[] = [];
  const pridaj = (typ: string, s: TgSubor | undefined) => {
    if (!s?.file_id) return;
    p.push({
      typ,
      file_id: s.file_id,
      file_unique_id: s.file_unique_id,
      nazov: s.file_name ? orez(s.file_name, 200) : null,
      mime: s.mime_type ? orez(s.mime_type, 100) : null,
      velkost: typeof s.file_size === "number" ? s.file_size : null,
    });
  };
  // Fotka prichádza v niekoľkých veľkostiach — stačí najväčšia.
  if (m.photo?.length) {
    const naj = [...m.photo].sort((a, b) => (b.file_size ?? 0) - (a.file_size ?? 0))[0];
    pridaj("foto", { ...naj, mime_type: naj.mime_type ?? "image/jpeg" });
  }
  pridaj("dokument", m.document);
  pridaj("video", m.video);
  pridaj("audio", m.audio);
  pridaj("hlasovka", m.voice);
  pridaj("video_kruzok", m.video_note);
  pridaj("animacia", m.animation);
  pridaj("nalepka", m.sticker);
  return p;
}

/** Správa z aktualizácie, alebo null, keď nejde o správu zo skupiny. */
export function spravaZUpdate(
  u: TgUpdate,
): { sprava: SpravaNaUlozenie; uprava: boolean; m: TgMessage } | null {
  const m = u.message ?? u.edited_message;
  if (!m || !jeSkupina(m.chat?.type)) return null;
  const text = m.text ?? m.caption ?? null;
  return {
    uprava: !u.message,
    m,
    sprava: {
      chat_id: m.chat.id,
      message_id: m.message_id,
      autor_tg_id: m.from?.id ?? null,
      autor_meno: menoAutora(m.from),
      autor_username: m.from?.username ? orez(m.from.username, 100) : null,
      je_bot: !!m.from?.is_bot,
      text: text === null ? null : orez(text, MAX_TEXT),
      odoslana_at: iso(m.date),
      upravena_at: m.edit_date ? iso(m.edit_date) : null,
      odpoved_na_message_id: m.reply_to_message?.message_id ?? null,
      prilohy: prilohySpravy(m),
    },
  };
}

/**
 * Kód z príkazu `/skupina <kód>` (aj v tvare `/skupina@MenoBota <kód>`).
 * Null, keď správa nie je tento príkaz.
 */
export function parovaciKod(text: string | null | undefined): string | null {
  const m = /^\/skupina(?:@[A-Za-z0-9_]+)?\s+([A-Za-z0-9-]{6,64})\s*$/.exec((text ?? "").trim());
  return m ? m[1].toUpperCase() : null;
}

/** Bezpečný názov súboru do cesty v úložisku. */
export function bezpecnyNazov(n: string | null, zaloha: string): string {
  const s = (n ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._-]+/g, "_")
    .replace(/^[._]+/, "")
    .slice(0, 80);
  return s || zaloha;
}

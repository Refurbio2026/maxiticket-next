import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import {
  LANGS,
  jeNacitany,
  nacitajJazyk,
  translate,
  type Lang,
  type TranslateVars,
} from "@/lib/i18n";

const STORAGE_KEY = "lang";

type Ctx = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string, vars?: TranslateVars) => string;
};

const I18nContext = createContext<Ctx | null>(null);

export function I18nProvider({
  children,
  defaultLang = "sk",
}: {
  children: ReactNode;
  /** Jazyk bez uloženej voľby — podľa domény (eticketo.com = en). Rovnaký na SSR aj klientovi. */
  defaultLang?: Lang;
}) {
  // Start as "sk" on both SSR and the first client render so the React tree
  // matches the SSR HTML (no hydration mismatch). We read the saved language
  // from localStorage AFTER mount, exactly like ThemeProvider does.
  const [lang, setLangState] = useState<Lang>(defaultLang);
  const [mounted, setMounted] = useState(false);
  // Zvýši sa po načítaní slovníka neskorého jazyka, aby sa texty prekreslili.
  const [verzia, setVerzia] = useState(0);

  useEffect(() => {
    try {
      const v = localStorage.getItem(STORAGE_KEY);
      if (v && (LANGS as readonly string[]).includes(v)) {
        const l = v as Lang;
        if (jeNacitany(l)) setLangState(l);
        else {
          // Kým sa slovník načíta, texty idú po anglicky (fallback v translate).
          setLangState(l);
          nacitajJazyk(l)
            .then(() => setVerzia((x) => x + 1))
            .catch(() => {});
        }
      }
    } catch {
      /* localStorage môže byť zakázané (súkromné okno) — ostane predvolený jazyk. */
    }
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted) return;
    try {
      localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      /* Zápis do localStorage smie zlyhať; jazyk platí aspoň pre túto reláciu. */
    }
    if (typeof document !== "undefined") document.documentElement.lang = lang;
  }, [lang, mounted]);

  const setLang = useCallback((l: Lang) => {
    if (jeNacitany(l)) {
      setLangState(l);
      return;
    }
    // Prepnúť až s načítaným slovníkom; keď zlyhá, aspoň po anglicky.
    nacitajJazyk(l)
      .catch(() => {})
      .finally(() => {
        setLangState(l);
        setVerzia((x) => x + 1);
      });
  }, []);
  const t = useCallback(
    (key: string, vars?: TranslateVars) => translate(lang, key, vars),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- verzia: nový slovník
    [lang, verzia],
  );

  return <I18nContext.Provider value={{ lang, setLang, t }}>{children}</I18nContext.Provider>;
}

const ZALOHA = {
  lang: "sk" as Lang,
  setLang: () => {},
  t: (key: string, vars?: TranslateVars) => translate("sk", key, vars),
};

export function useI18n() {
  const c = useContext(I18nContext);
  // Mimo providera (chybová stránka koreňa, ktorá nahradí celý strom) nespadnúť —
  // vtedy po slovensky.
  return c ?? ZALOHA;
}

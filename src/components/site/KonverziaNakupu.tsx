// Konverzia „nákup" pre Google a Meta.
//
// Spúšťa sa na stránke s potvrdením objednávky, až po tom, čo návštevník
// prijal marketingové cookies — bez súhlasu sa nehlási nič.
//
// Dvakrát sa to počítať nesmie: číslo objednávky ide do `transaction_id`
// (Google) aj `eventID` (Meta), takže obnovenie stránky s potvrdením
// rozpoznajú ako ten istý nákup. Navyše si tu držíme, čo sme už poslali
// počas tohto načítania stránky.
import { useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { verejneMerania } from "@/lib/merania/merania.functions";
import { kodNakupu, maCoMerat } from "@/lib/merania/kody";
import { smieSa, type Suhlas } from "@/lib/merania/suhlas";
import { nacitajSuhlas, track, UDALOST_ZMENY } from "@/lib/merania/prehliadac";
import {
  KLUC_NAHLASENYCH,
  precitajNahlasene,
  pridajNahlasene,
  smieNahlasitNakup,
} from "@/lib/merania/google-ads";

export function KonverziaNakupu({
  objednavka,
  suma,
  mena,
  zaplatene,
}: {
  /** Id objednávky — len keď server potvrdil stav `paid`. */
  objednavka: string | undefined;
  suma: number | undefined;
  mena?: string;
  /** `orders.paid_at` zo servera; nákup sa hlási len do 2 h po zaplatení. */
  zaplatene: string | undefined;
}) {
  const nacitaj = useServerFn(verejneMerania);
  const { data } = useQuery({
    queryKey: ["merania"],
    queryFn: () => nacitaj({ data: undefined }),
    staleTime: 60 * 60_000,
  });
  const poslane = useRef<string | null>(null);
  const suhlasRef = useRef<Suhlas | null>(null);

  useEffect(() => {
    suhlasRef.current = nacitajSuhlas();
    const zmena = (e: Event) => {
      suhlasRef.current = (e as CustomEvent<Suhlas | null>).detail ?? null;
    };
    window.addEventListener(UDALOST_ZMENY, zmena);
    return () => window.removeEventListener(UDALOST_ZMENY, zmena);
  }, []);

  useEffect(() => {
    if (!data || !objednavka || typeof suma !== "number" || suma <= 0) return;
    if (!maCoMerat(data)) return;
    if (poslane.current === objednavka) return;
    // Nákup je marketingová konverzia; bez súhlasu s marketingom sa nehlási.
    if (!smieSa(nacitajSuhlas(), "marketing")) return;

    // Najviac raz na objednávku a len krátko po zaplatení — návrat na
    // potvrdenie o týždeň neskôr nie je nový nákup.
    let nahlasene: string[] = [];
    try {
      nahlasene = precitajNahlasene(window.localStorage.getItem(KLUC_NAHLASENYCH));
    } catch {
      /* zakázané úložisko — stačí ochrana počas tohto načítania */
    }
    if (!smieNahlasitNakup({ id: objednavka, stav: "paid", zaplatene }, nahlasene)) return;

    // GA4, Meta a TikTok cez kód nákupu; Google Ads cez `track` (jedna cesta
    // pre všetky konverzie Ads, transaction_id = číslo objednávky — to isté
    // posiela aj server do Meta/TikTok, takže sa nákup nezaráta dvakrát).
    const kod = kodNakupu({ ...data, konverznaNavestie: null }, { objednavka, suma, mena });
    if (kod) {
      const el = document.createElement("script");
      el.textContent = kod;
      document.head.appendChild(el);
      el.remove();
    }
    track("purchase", { value: suma, currency: mena || "EUR", transaction_id: objednavka });

    poslane.current = objednavka;
    try {
      window.localStorage.setItem(
        KLUC_NAHLASENYCH,
        JSON.stringify(pridajNahlasene(nahlasene, objednavka)),
      );
    } catch {
      /* viď vyššie */
    }
  }, [data, objednavka, suma, mena, zaplatene]);

  return null;
}

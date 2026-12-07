// Meracie kódy organizátora — na stránke jeho podujatia a na potvrdení
// nákupu jeho podujatia. Len po súhlase s cookies (analytika → GA4,
// marketing → Google Ads a Meta Pixel); bez rozhodnutia sa nevloží nič.
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { meraniaOrganizatora } from "@/lib/merania/merania.functions";
import {
  googleZaklad,
  gtagUrl,
  kodNakupuOrganizatora,
  kodZobrazeniaOrganizatora,
} from "@/lib/merania/kody";
import { googleConsent, smieSa, type Suhlas } from "@/lib/merania/suhlas";
import { nacitajSuhlas, UDALOST_ZMENY, vlozSkript } from "@/lib/merania/prehliadac";

function spusti(kod: string) {
  if (!kod) return;
  const el = document.createElement("script");
  el.textContent = kod;
  document.head.appendChild(el);
  el.remove();
}

export function MeraniaOrganizatora({
  eventId,
  nakup,
}: {
  eventId: string | undefined;
  /** Na potvrdení nákupu: číslo objednávky a suma. */
  nakup?: { objednavka: string; suma: number; mena?: string };
}) {
  const nacitaj = useServerFn(meraniaOrganizatora);
  const { data } = useQuery({
    queryKey: ["merania-organizatora", eventId],
    queryFn: () => nacitaj({ data: { event_id: eventId! } }),
    enabled: !!eventId,
    staleTime: 30 * 60_000,
  });

  const [suhlas, setSuhlas] = useState<Suhlas | null>(null);
  useEffect(() => {
    setSuhlas(nacitajSuhlas());
    const zmena = (e: Event) => setSuhlas((e as CustomEvent<Suhlas | null>).detail ?? null);
    window.addEventListener(UDALOST_ZMENY, zmena);
    return () => window.removeEventListener(UDALOST_ZMENY, zmena);
  }, []);

  // Čo už odišlo počas tohto načítania stránky — zobrazenie raz na podujatie,
  // nákup raz na objednávku.
  const poslane = useRef(new Set<string>());

  useEffect(() => {
    if (!data || !eventId) return;
    const povolene = {
      analytika: smieSa(suhlas, "analytika"),
      marketing: smieSa(suhlas, "marketing"),
    };
    if (!povolene.analytika && !povolene.marketing) return;

    const google = (povolene.analytika && data.ga4) || (povolene.marketing && data.googleAds);
    if (google) {
      // Consent Mode musí byť pred gtag.js (viď Merania.tsx). Ak ho už
      // vložil platformový kód, vlozSkript ho druhý raz nevloží.
      vlozSkript("google-zaklad", { kod: googleZaklad(googleConsent(suhlas)) });
      vlozSkript(`gtag-org-${google}`, { src: gtagUrl(google) });
      vlozSkript("google-js-start", { kod: "gtag('js',new Date());" });
    }

    const kluc = nakup ? `nakup:${nakup.objednavka}` : `zobrazenie:${eventId}`;
    if (poslane.current.has(kluc)) return;
    poslane.current.add(kluc);
    spusti(
      nakup
        ? kodNakupuOrganizatora(data, nakup, povolene)
        : kodZobrazeniaOrganizatora(data, povolene),
    );
  }, [data, suhlas, eventId, nakup]);

  return null;
}

// Odkaz / widget partnera na zážitky v meste (Tiqets, GetYourGuide, Classictic,
// tickadoo …). Odkaz ide vždy cez /go — zapíše klik s click_id a presmeruje.
//
// GetYourGuide má navyše widget so skriptom partnera. Ten sa načíta až po
// súhlase s marketingovými cookies A až keď lišta súhlasu partnerov menuje
// (`VERZIA_SUHLASU >= VERZIA_SO_ZAZITKAMI`); dovtedy ostáva odkaz. Odkazy
// vo widgete idú priamo k partnerovi (skript ich skladá sám), nie cez /go.
//
// PRI ZAPNUTÍ WIDGETU: doplň GetYourGuide do popisu marketingu
// v `SuhlasCookies.tsx` a zvýš `VERZIA_SUHLASU` na 5.
import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { useI18n } from "@/hooks/use-i18n";
import { KLUC_SUHLASU, precitajSuhlas, smieSa, VERZIA_SUHLASU } from "@/lib/merania/suhlas";
import { AFFILIATE_REL, goHladaj } from "@/lib/affiliate/go";

const VERZIA_SO_ZAZITKAMI = 5;

type Props = {
  /** Id providera (tiqets, gyg, classictic, tickadoo, awin:<slug>). */
  provider: string;
  label: string;
  city: string;
  /** Len pre widget GetYourGuide — partnerské id nie je tajné. */
  partnerId?: string | null;
  /** Nadpis bloku; default „Zážitky a atrakcie v meste …". */
  nadpis?: string;
};

/** Načíta skript partnera raz za stránku. */
function nacitajSkript(src: string, attrs: Record<string, string>) {
  if (document.querySelector(`script[src="${src}"]`)) return;
  const s = document.createElement("script");
  s.src = src;
  s.async = true;
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  document.body.appendChild(s);
}

export function AffiliateWidget({ provider, label, city, partnerId, nadpis }: Props) {
  const { t } = useI18n();
  const [skript, setSkript] = useState(false);
  const widget = provider === "gyg" && !!partnerId;

  useEffect(() => {
    if (!widget) return;
    const suhlas = precitajSuhlas(localStorage.getItem(KLUC_SUHLASU));
    setSkript(VERZIA_SUHLASU >= VERZIA_SO_ZAZITKAMI && smieSa(suhlas, "marketing"));
  }, [widget]);

  useEffect(() => {
    if (!skript || !partnerId) return;
    nacitajSkript("https://widget.getyourguide.com/dist/pa.umd.production.min.js", {
      "data-gyg-partner-id": partnerId,
    });
  }, [skript, partnerId]);

  if (!city) return null;
  const titulok = nadpis ?? t("ext.moreInCity", { city });

  if (skript && widget) {
    return (
      <div className="rounded-xl border border-border/50 bg-card/60 p-4">
        <div className="text-sm font-medium mb-3">{titulok}</div>
        <div
          data-gyg-widget="auto"
          data-gyg-partner-id={partnerId!}
          data-gyg-q={city}
          data-gyg-number-of-items="3"
          data-gyg-locale-code="en-US"
        />
        <p className="text-[11px] text-muted-foreground mt-2">{t("ext.disclaimer")}</p>
      </div>
    );
  }

  return (
    <a
      href={goHladaj(provider, city)}
      target="_blank"
      rel={AFFILIATE_REL}
      className="flex items-center justify-between gap-3 rounded-xl border border-border/50 bg-card/60 p-4 hover:border-primary transition"
    >
      <span>
        <span className="block text-sm font-medium">{titulok}</span>
        <span className="block text-[11px] text-muted-foreground mt-0.5">
          {t("ext.moreOn", { provider: label })} · {t("ext.disclaimer")}
        </span>
      </span>
      <ExternalLink className="size-4 shrink-0 text-muted-foreground" />
    </a>
  );
}

export default AffiliateWidget;

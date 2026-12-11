// Widget partnera Tiqets / GetYourGuide (zážitky a atrakcie v meste).
//
// Bez partnerského id sa nevykreslí nič. Cudzí skript sa načíta až po súhlase
// s marketingovými cookies A až keď lišta súhlasu partnerov menuje
// (`VERZIA_SUHLASU >= VERZIA_SO_ZAZITKAMI`). Dovtedy je tu len obyčajný
// partnerský odkaz — ten cookies na našej stránke nenastavuje.
//
// PRI ZAPNUTÍ WIDGETOV: doplň Tiqets a GetYourGuide do popisu marketingu
// v `SuhlasCookies.tsx` a zvýš `VERZIA_SUHLASU` na 5.
import { useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { useI18n } from "@/hooks/use-i18n";
import { KLUC_SUHLASU, precitajSuhlas, smieSa, VERZIA_SUHLASU } from "@/lib/merania/suhlas";

const VERZIA_SO_ZAZITKAMI = 5;

type Props = {
  provider: "tiqets" | "gyg";
  city: string;
  partnerId: string | null | undefined;
};

const NAZOV = { tiqets: "Tiqets", gyg: "GetYourGuide" } as const;

function odkaz(provider: Props["provider"], city: string, partnerId: string): string {
  const q = encodeURIComponent(city);
  return provider === "tiqets"
    ? `https://www.tiqets.com/en/search?q=${q}&partner=${encodeURIComponent(partnerId)}`
    : `https://www.getyourguide.com/s/?q=${q}&partner_id=${encodeURIComponent(partnerId)}`;
}

/** Načíta skript partnera raz za stránku. */
function nacitajSkript(src: string, attrs: Record<string, string>) {
  if (document.querySelector(`script[src="${src}"]`)) return;
  const s = document.createElement("script");
  s.src = src;
  s.async = true;
  for (const [k, v] of Object.entries(attrs)) s.setAttribute(k, v);
  document.body.appendChild(s);
}

export function AffiliateWidget({ provider, city, partnerId }: Props) {
  const { t } = useI18n();
  const [skript, setSkript] = useState(false);

  useEffect(() => {
    if (!partnerId) return;
    const suhlas = precitajSuhlas(localStorage.getItem(KLUC_SUHLASU));
    setSkript(VERZIA_SUHLASU >= VERZIA_SO_ZAZITKAMI && smieSa(suhlas, "marketing"));
  }, [partnerId]);

  useEffect(() => {
    if (!skript || !partnerId) return;
    // Tiqets widget potrebuje id destinácie, nie meno mesta — kým ho nemáme,
    // ostáva pri odkaze. GetYourGuide vie hľadať podľa textu.
    if (provider === "gyg") {
      nacitajSkript("https://widget.getyourguide.com/dist/pa.umd.production.min.js", {
        "data-gyg-partner-id": partnerId,
      });
    }
  }, [skript, partnerId, provider]);

  if (!partnerId || !city) return null;

  if (skript && provider === "gyg") {
    return (
      <div className="rounded-xl border border-border/50 bg-card/60 p-4">
        <div className="text-sm font-medium mb-3">{t("ext.moreInCity", { city })}</div>
        <div
          data-gyg-widget="auto"
          data-gyg-partner-id={partnerId}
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
      href={odkaz(provider, city, partnerId)}
      target="_blank"
      rel="sponsored nofollow noopener"
      className="flex items-center justify-between gap-3 rounded-xl border border-border/50 bg-card/60 p-4 hover:border-primary transition"
    >
      <span>
        <span className="block text-sm font-medium">{t("ext.moreInCity", { city })}</span>
        <span className="block text-[11px] text-muted-foreground mt-0.5">
          {t("ext.moreOn", { provider: NAZOV[provider] })} · {t("ext.disclaimer")}
        </span>
      </span>
      <ExternalLink className="size-4 shrink-0 text-muted-foreground" />
    </a>
  );
}

export default AffiliateWidget;

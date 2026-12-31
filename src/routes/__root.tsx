import { odstranTokenSkript } from "@/lib/token-z-adresy";
import { jazykDomeny } from "@/lib/jazyk-domeny";
import { HlaseniePritomnosti } from "@/components/site/HlaseniePritomnosti";
import { getZnackaDomeny } from "@/lib/znacka/znacka.functions";
import { COOKIE_NAHLADU, cssZnacky, nahradZnackuVTexte, type Znacka } from "@/lib/znacka/znacka";
import { ZnackaKontext } from "@/components/site/znacka-kontext";
import { getJazykDomeny } from "@/lib/jazyk-domeny.functions";
import type { Lang } from "@/lib/i18n";
import type { QueryClient } from "@tanstack/react-query";
import { SuhlasCookies } from "@/components/site/SuhlasCookies";
import { Merania } from "@/components/site/Merania";
import { useEffect } from "react";
import { zachytZdroj } from "@/lib/zdroj/prehliadac";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";

import appCss from "../styles.css?url";
import { listFooterPages, type SitePageLink } from "@/lib/site-pages.functions";
import { Providers } from "@/components/providers";
import { SupportChat } from "@/components/support/SupportChat";
import { useI18n } from "@/hooks/use-i18n";

function NotFoundComponent() {
  const { t } = useI18n();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">{t("ui.stranka_sa_nenasla")}</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("ui.tato_adresa_neexistuje_alebo_uz_nie_je_v_pre")}
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/events"
            className="inline-flex items-center justify-center rounded-md bg-gradient-flame px-4 py-2 text-sm font-medium text-primary-foreground shadow-glow transition-opacity hover:opacity-90"
          >
            {t("ui.pozriet_podujatia")}
          </Link>
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md border border-border/60 px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-muted/40"
          >
            {t("ui.na_uvod")}
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  const { t } = useI18n();
  console.error(error);
  const router = useRouter();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {t("ui.this_page_didn_t_load")}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("ui.something_went_wrong_on_our_end_you_can_try_")}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {t("ui.try_again")}
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            {t("ui.go_home")}
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: ({ loaderData }) => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "eticketo.eu" },
      // Overenie firemného profilu eticketo v ChatGPT (požiadavka 10. 12. 2026).
      // Len overovací kód, nič nenačítava. Nemazať, kým je profil overený.
      {
        name: "business-profile-verification",
        content: "UeFMMTYMqd36SPyirGq1gCpJxQ9-GXl4EpmA6oI_SOI",
      },
      // Overenie vlastníctva domény v Impact (affiliate, 10. 12. 2026). Impact
      // chce atribút `value`, nie `content`. Nemazať, kým je účet overený.
      { name: "impact-site-verification", value: "d8383946-fb03-4273-bd2d-22f24e346aab" },
      {
        name: "description",
        content:
          "Slovenská platforma na predaj vstupeniek. Koncerty, festivaly, divadlo a kultúra — vstupenku máš e-mailom hneď po zaplatení.",
      },
      { property: "og:title", content: "eticketo.eu" },
      {
        property: "og:description",
        content:
          "Slovenská platforma na predaj vstupeniek. Koncerty, festivaly, divadlo a kultúra — vstupenku máš e-mailom hneď po zaplatení.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "eticketo.eu" },
      {
        name: "twitter:description",
        content:
          "Slovenská platforma na predaj vstupeniek. Koncerty, festivaly, divadlo a kultúra — vstupenku máš e-mailom hneď po zaplatení.",
      },
      // Náhľad pri zdieľaní. Predtým to bol screenshot starého webu na cudzom
      // CDN — bola na ňom značka „maxiticket", takže každý zdieľaný odkaz
      // ukazoval starý názov. Obrázok je odteraz náš, v `public/og.png`.
      // Adresa musí byť absolútna, inak si ju sociálne siete nedotiahnu. `?v=` zvýš
      // pri novom obrázku — Facebook si starý drží podľa adresy.
      { property: "og:image", content: "https://eticketo.eu/og.png?v=2" },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:image", content: "https://eticketo.eu/og.png?v=2" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      // SVG pre prehliadače, PNG pre Google a ostatné služby (Google chce ikonu
      // s rozmerom násobku 48 px, SVG nečíta každý). `/favicon.ico` existuje
      // tiež — roboty si ho pýtajú naslepo a 404 znamenalo „bez loga".
      // Na doméne whitelabel tenanta len jeho ikona — inak by prehliadač
      // zobral SVG eTicketa a na karte by svietilo logo eTicketa.
      ...(loaderData?.znacka?.favicon
        ? [
            { rel: "icon", href: loaderData.znacka.favicon },
            { rel: "apple-touch-icon", href: loaderData.znacka.favicon },
          ]
        : [
            { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
            { rel: "icon", type: "image/png", sizes: "192x192", href: "/ikona-192.png" },
            { rel: "icon", type: "image/png", sizes: "512x512", href: "/ikona-512.png" },
            // iOS SVG ikonu nevie, na plochu aj do náhľadov chce PNG 180×180.
            { rel: "apple-touch-icon", sizes: "180x180", href: "/apple-touch-icon.png" },
          ]),
    ],
    scripts: [
      {
        // Údaje o firme pre Google a ďalšie služby — odtiaľto si berú logo
        // do výsledkov vyhľadávania a firemného profilu.
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "Organization",
          name: "eticketo.eu",
          url: "https://eticketo.eu/",
          logo: "https://eticketo.eu/ikona-512.png",
        }),
      },
    ],
  }),
  shellComponent: RootShell,
  // Obsahové stránky do pätičky (obchodné podmienky, ochrana údajov…) už
  // v HTML zo servera — overovatelia (affiliate siete, brány) JS nespúšťajú.
  // Zlyhanie nesmie zhodiť stránku: pätička bez odkazov je menšie zlo.
  loader: async (): Promise<{
    footerPages: SitePageLink[];
    predvolenyJazyk: Lang;
    znacka: Znacka | null;
  }> => {
    // Predvolený jazyk podľa domény (eticketo.com = angličtina). V prehliadači
    // ho poznáme z adresy, na serveri z hlavičky Host — výsledok je rovnaký,
    // takže SSR a hydratácia sa zhodujú.
    const predvolenyJazyk =
      typeof window !== "undefined"
        ? jazykDomeny(window.location.hostname)
        : await getJazykDomeny().catch(() => "sk" as Lang);
    // Whitelabel: logo a farby tenanta podľa domény (null = eTicketo).
    const znacka = await getZnackaDomeny().catch(() => null);
    try {
      return { footerPages: await listFooterPages(), predvolenyJazyk, znacka };
    } catch {
      return { footerPages: [], predvolenyJazyk, znacka };
    }
  },
  staleTime: 10 * 60_000,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

const themeInitScript = `(function(){try{var t=localStorage.getItem('theme');if(t!=='light'&&t!=='dark'){t='dark';}var d=document.documentElement;d.classList.remove('light','dark');d.classList.add(t);d.style.colorScheme=t;}catch(e){document.documentElement.classList.add('dark');}})();`;

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <head>
        <script dangerouslySetInnerHTML={{ __html: odstranTokenSkript }} />
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const { predvolenyJazyk, znacka } = Route.useLoaderData();
  const css = cssZnacky(znacka);

  // Odkiaľ návštevník prišiel (UTM, Facebook, newsletter…) — zapamätá sa
  // k objednávke. Hneď pri príchode, kým je v adrese pôvodný odkaz.
  useEffect(() => {
    zachytZdroj();
  }, []);

  // Na doméne tenanta jeho názov v titulku aj po prechode na inú stránku
  // (server to robí pri prvom načítaní, v prehliadači titulok mení router).
  useEffect(() => {
    if (!znacka || znacka.nahlad) return;
    const oprav = () => {
      const t = nahradZnackuVTexte(document.title, znacka.nazov);
      if (t !== document.title) document.title = t;
    };
    oprav();
    const mo = new MutationObserver(oprav);
    mo.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => mo.disconnect();
  }, [znacka]);

  // Náhľad vzhľadu whitelabel tenanta: ?nahlad=<slug> zapne, ?nahlad=0 vypne.
  useEffect(() => {
    const url = new URL(window.location.href);
    const n = url.searchParams.get("nahlad");
    if (n === null) return;
    document.cookie = /^[a-z0-9-]{3,32}$/.test(n)
      ? `${COOKIE_NAHLADU}=${n}; path=/; max-age=86400; samesite=lax; secure`
      : `${COOKIE_NAHLADU}=; path=/; max-age=0; samesite=lax; secure`;
    url.searchParams.delete("nahlad");
    window.location.replace(url.toString());
  }, []);

  return (
    <ZnackaKontext.Provider value={znacka}>
      <Providers queryClient={queryClient} defaultLang={predvolenyJazyk}>
        {/* Whitelabel: farby a ikona tenanta. CSS skladá cssZnacky len z overených
          farieb; React <link> presunie do <head>. */}
        {css && <style dangerouslySetInnerHTML={{ __html: css }} />}
        <HlaseniePritomnosti />
        {znacka?.nahlad && (
          <div className="fixed bottom-3 left-1/2 z-[100] -translate-x-1/2 rounded-full bg-black/85 px-4 py-2 text-xs text-white shadow-lg">
            Náhľad vzhľadu {znacka.nazov} ·{" "}
            <a href="?nahlad=0" className="font-semibold underline">
              Ukončiť náhľad
            </a>
          </div>
        )}
        {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
        <Outlet />
        {/* Customer-support chat assistant (hidden on staff screens by the component). */}
        <SupportChat />
        {/* Súhlas s cookies a vkladanie meracích kódov. V tomto poradí:
          kým sa návštevník nerozhodne, `Merania` nevloží ani jeden
          cudzí skript. */}
        <SuhlasCookies />
        <Merania />
      </Providers>
    </ZnackaKontext.Provider>
  );
}

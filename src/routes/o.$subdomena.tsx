// Verejný profil organizátora na /o/<subdomain>.
//
// Organizátorovi dáva jednu adresu, ktorú si dá do bia a na plagát, a nám
// stránku, na ktorej sú len jeho podujatia. Je to tá istá hodnota ako jeho
// subdoména (`profiles.subdomain`), takže po zavedení zástupného DNS záznamu
// a wildcard certifikátu bude `bbd.eticketo.eu` ukazovať to isté, čo dnes
// `eticketo.eu/o/bbd` — a rozposlané odkazy ostanú v platnosti.
//
// Neschválený ani skrytý organizátor tu neexistuje: server ho nevráti (pozri
// pohľad `public_organizers`), takže sa nedá nájsť ani uhádnutím adresy.
import { Plagat } from "@/components/events/Plagat";
import { zmensenyObrazok } from "@/lib/zmenseny-obrazok";
import { SledovatOrganizatora } from "@/components/organizer/SledovatOrganizatora";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { Calendar, ExternalLink, Globe, MapPin, ShieldQuestion } from "lucide-react";

import { Navbar } from "@/components/site/Navbar";
import { Footer } from "@/components/site/Footer";
import { Card } from "@/components/ui/card";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { getPublicOrganizer } from "@/lib/organizers-public.functions";
import { LINK_PLATFORMS } from "@/lib/organizer-profile";
import { odkazNaPodujatie } from "@/lib/adresa-podujatia";
import { verejnaAdresa } from "@/lib/site-url.server";
import { getKanonickaOrganizatora } from "@/lib/subdomena-seo.functions";
import type { PublicOrganizerPage } from "@/lib/organizers-public.functions";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/o/$subdomena")({
  // Profil ťahá loader, nie dopyt v prehliadači: neexistujúci alebo neschválený
  // organizátor tak vracia skutočnú **404** namiesto 200 so správou, a jeho
  // podujatia sú v HTML, takže ich vyhľadávač vidí.
  loader: async ({ params }) => {
    const [data, origin, kanonicka] = await Promise.all([
      getPublicOrganizer({ data: { subdomena: params.subdomena } }),
      verejnaAdresa().catch(() => ""),
      getKanonickaOrganizatora({ data: params.subdomena }).catch(() => ""),
    ]);
    // Neschválený ani skrytý organizátor tu neexistuje — rozhoduje pohľad
    // `public_organizers`, nie táto stránka.
    if (!data) throw notFound();
    return { ...data, origin, kanonicka: kanonicka || `${origin}/o/${data.organizer.subdomain}` };
  },
  // Na hlavnej doméne je to kópia koreňa subdomény — kanonická adresa
  // ukazuje na subdoménu (ak má certifikát), overenie Google sa tu nevypisuje.
  head: ({ loaderData }) => hlavaOrganizatora(loaderData, false),
  component: Page,
});

/**
 * Hlavička stránky organizátora. Spoločná pre `/o/<subdoména>` a koreň
 * `<subdoména>.eticketo.eu`. Titulok a popis si organizátor môže nastaviť
 * (`seo_title`, `seo_description`); inak sa poskladajú z profilu.
 * Overovací kód Google Search Console sa vypíše len na koreni subdomény.
 */
export function hlavaOrganizatora(
  loaderData: (PublicOrganizerPage & { kanonicka: string }) | undefined,
  naSubdomene: boolean,
) {
  {
    if (!loaderData?.organizer) return { meta: [{ title: "Organizátor · eticketo.eu" }] };
    const o = loaderData.organizer;
    const n = loaderData.upcoming.length;
    const url = loaderData.kanonicka;
    const titulok = o.seo_title?.trim() || `${o.display_name} – program a vstupenky | eticketo.eu`;
    // Bio je voliteľné; bez neho mala stránka popis z koreňa webu, rovnaký
    // ako všetky ostatné. Teraz vždy vlastný.
    const zaklad = o.seo_description?.trim()
      ? o.seo_description.trim()
      : o.bio?.trim()
        ? o.bio.trim()
        : `${o.display_name}${o.city ? ` (${o.city})` : ""}: ${
            n === 0
              ? "momentálne bez podujatí v predaji"
              : n === 1
                ? "1 podujatie v predaji"
                : n < 5
                  ? `${n} podujatia v predaji`
                  : `${n} podujatí v predaji`
          }. Program a vstupenky online na eticketo.eu.`;
    const popis = zaklad.length > 160 ? `${zaklad.slice(0, 157).trimEnd()}…` : zaklad;
    return {
      meta: [
        { title: titulok },
        { name: "description", content: popis },
        ...(naSubdomene && o.google_site_verification
          ? [{ name: "google-site-verification", content: o.google_site_verification }]
          : []),
        { property: "og:title", content: titulok.replace(" | eticketo.eu", "") },
        { property: "og:description", content: popis },
        { property: "og:url", content: url },
        ...(o.logo_url || o.cover_url
          ? [{ property: "og:image", content: (o.cover_url || o.logo_url) as string }]
          : []),
      ],
      links: [{ rel: "canonical", href: url }],
      scripts: [
        {
          type: "application/ld+json",
          children: JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Organization",
            name: o.display_name,
            url,
            ...(o.logo_url ? { logo: o.logo_url } : {}),
            ...(o.website ? { sameAs: [o.website] } : {}),
            ...(o.city
              ? {
                  address: {
                    "@type": "PostalAddress",
                    addressLocality: o.city,
                    addressCountry: "SK",
                  },
                }
              : {}),
          }),
        },
      ],
    };
  }
}

const NAZOV_PLATFORMY = new Map(LINK_PLATFORMS.map((p) => [p.key as string, p.label]));

function Page() {
  return <StrankaOrganizatora data={Route.useLoaderData()} />;
}

/** Obsah stránky organizátora — aj pre koreň jeho subdomény. */
export function StrankaOrganizatora({ data }: { data: PublicOrganizerPage }) {
  const { t } = useI18n();
  const { organizer: o, links, upcoming, past_count } = data;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Navbar />

      {/* Hlavička s titulným obrázkom; bez neho ostane farebný podklad. */}
      <section className="relative pt-32">
        <div
          className="h-48 w-full bg-hero noise bg-cover bg-center md:h-64"
          style={o.cover_url ? { backgroundImage: `url(${o.cover_url})` } : undefined}
        />
        <div className="mx-auto max-w-7xl px-4">
          <div className="-mt-12 flex flex-wrap items-end gap-5">
            <div className="size-24 shrink-0 overflow-hidden rounded-2xl border border-border/60 bg-card shadow-glow">
              {o.logo_url ? (
                <img src={o.logo_url} alt="" className="size-full object-cover" />
              ) : (
                <div className="grid size-full place-items-center font-display text-2xl font-bold text-muted-foreground">
                  {o.display_name.slice(0, 1).toUpperCase()}
                </div>
              )}
            </div>
            <div className="min-w-0 flex-1 pb-1">
              <h1 className="font-display text-3xl font-bold tracking-tight md:text-4xl">
                {o.display_name}
              </h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {o.city ? `${o.city} · ` : ""}
                {upcoming.length > 0
                  ? `${upcoming.length} ${upcoming.length === 1 ? "najbližšie podujatie" : "najbližších podujatí"}`
                  : t("ui.zatial_bez_vypisanych_podujati")}
                {past_count > 0 ? t("ui.x_odohranych", { past_count: past_count }) : ""}
              </p>
            </div>
            <div className="pb-1">
              <SledovatOrganizatora organizerId={o.id} meno={o.display_name} />
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-7xl space-y-12 px-4 py-12">
        {(o.bio || o.website || links.length > 0) && (
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
            {o.bio && (
              <Card className="p-6 bg-card/60 border-border/50">
                <p className="whitespace-pre-line text-[15px] leading-relaxed text-foreground/80">
                  {o.bio}
                </p>
              </Card>
            )}
            {(o.website || links.length > 0) && (
              <Card className="p-6 bg-card/60 border-border/50">
                <h2 className="font-display text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                  {t("ui.kde_nas_najdes")}
                </h2>
                <ul className="mt-3 space-y-2 text-sm">
                  {o.website && (
                    <li>
                      <a
                        className="inline-flex items-center gap-2 text-primary hover:underline"
                        href={o.website}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        <Globe className="size-3.5" /> {o.website.replace(/^https?:\/\//, "")}
                      </a>
                    </li>
                  )}
                  {links.map((l) => (
                    <li key={l.platform}>
                      <a
                        className="inline-flex items-center gap-2 text-primary hover:underline"
                        href={l.url}
                        target="_blank"
                        rel="noreferrer noopener"
                      >
                        <ExternalLink className="size-3.5" />
                        {NAZOV_PLATFORMY.get(l.platform) ?? l.platform}
                      </a>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </section>
        )}

        <section className="space-y-5">
          <h2 className="font-display text-2xl font-bold tracking-tight">
            {t("ui.najblizsie_podujatia")}
          </h2>
          {upcoming.length === 0 ? (
            <Card className="p-10 text-center bg-card/60 border-dashed border-border/60">
              <p className="text-sm text-muted-foreground">
                {t("ui.prave_teraz_nie_je_v_predaji_ziadne_podujati")}{" "}
                <Link to="/events" className="text-primary hover:underline">
                  {t("ui.celu_ponuku")}
                </Link>
                .
              </p>
            </Card>
          ) : (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {upcoming.map((e) => (
                <Card
                  key={e.id}
                  className="group overflow-hidden bg-card/60 border-border/50 transition hover:border-primary/40 hover:shadow-glow"
                >
                  <Link
                    {...odkazNaPodujatie(e)}
                    className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-background"
                  >
                    <Plagat
                      src={zmensenyObrazok(e.image_url, 700)}
                      alt={e.title}
                      imgClassName="transition-transform group-hover:scale-[1.02]"
                    />
                    <div className="space-y-2 p-5">
                      <span className="text-[10px] font-semibold uppercase tracking-widest text-primary">
                        {e.category}
                      </span>
                      <h3 className="font-display text-lg font-semibold leading-tight">
                        {e.title}
                      </h3>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Calendar className="size-3.5" /> {e.event_date} · {e.event_time}
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <MapPin className="size-3.5" /> {e.venue}, {e.city}
                      </div>
                      <div className="flex items-center justify-between pt-2">
                        <div className="text-sm">
                          {e.base_price !== null && (
                            <>
                              <span className="text-muted-foreground">{t("ui.od_afc7")} </span>
                              <span className="font-display text-base font-bold">
                                €{e.base_price.toFixed(2)}
                              </span>
                            </>
                          )}
                        </div>
                        <span
                          className={cn(
                            buttonVariants({ size: "sm" }),
                            "bg-gradient-flame text-primary-foreground shadow-glow",
                          )}
                        >
                          {t("ui.kupit_vstupenky")}
                        </span>
                      </div>
                    </div>
                  </Link>
                </Card>
              ))}
            </div>
          )}
        </section>

        {/* Storno podmienky a reklamačný kontakt sú povinná informácia pri predaji
            na diaľku — preto sú na profile, nie schované vo VOP platformy. */}
        {(o.cancellation_policy || o.complaint_contact || o.company_name) && (
          <section>
            <Card className="p-6 bg-card/60 border-border/50 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldQuestion className="size-4 text-muted-foreground" />
                <h2 className="font-display text-sm font-semibold uppercase tracking-widest text-muted-foreground">
                  {t("ui.nakup_a_reklamacie")}
                </h2>
              </div>
              {o.cancellation_policy && (
                <p className="whitespace-pre-line text-sm leading-relaxed text-foreground/80">
                  {o.cancellation_policy}
                </p>
              )}
              <div className="grid grid-cols-1 gap-2 text-sm text-muted-foreground sm:grid-cols-2">
                {o.company_name && (
                  <div>
                    {t("ui.organizator_b8b1")}{" "}
                    <span className="text-foreground">{o.company_name}</span>
                    {o.ico ? t("ui.ico_x_8673", { ico: o.ico }) : ""}
                  </div>
                )}
                {o.complaint_contact && (
                  <div>
                    {t("ui.reklamacie")}{" "}
                    <span className="text-foreground">{o.complaint_contact}</span>
                  </div>
                )}
              </div>
            </Card>
          </section>
        )}
      </main>
      <Footer />
    </div>
  );
}

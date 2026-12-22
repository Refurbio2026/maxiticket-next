// Spolupráca.
//
// Čo tu bolo predtým a prečo to je dole: affiliate program („až 8 % provízia,
// mesačné výplaty, dedikovaný manažér") — nič z toho neexistuje, ani
// sledovanie odkazov; sponzoring a mediálne kampane — nemáme ich v ponuke;
// a štyri čísla v rámčeku („450+ organizátorov, 8 200+ podujatí ročne,
// 1,2 M+ vstupeniek, 98 % spokojnosť partnerov"), ktoré boli vymyslené.
//
// Stránka teraz ponúka dve veci, ktoré naozaj vieme: predaj vstupeniek pre
// organizátorov a rozhovor o čomkoľvek ďalšom. Keď pribudne program so
// skutočnými podmienkami, pribudne sem s nimi.
import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell, FeatureGrid } from "@/components/site/PageShell";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Building2, Code2, Store, QrCode, Handshake, ArrowRight } from "lucide-react";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/partners")({
  head: () => ({
    meta: [
      { title: "Spolupráca · eticketo.eu" },
      {
        name: "description",
        content:
          "Predaj vstupeniek pre organizátorov podujatí — pokladňa, check-in a vyúčtovanie. Alebo nám napíšte s návrhom na spoluprácu.",
      },
      { property: "og:title", content: "Spolupráca · eticketo.eu" },
      { property: "og:description", content: "Predávajte vstupenky cez eticketo.eu." },
    ],
  }),
  component: PartnersPage,
});

function PartnersPage() {
  const { t } = useI18n();
  return (
    <PageShell
      eyebrow={t("Spolupráca")}
      title={
        <>
          {t("ui.predavajte_vstupenky")}{" "}
          <span className="text-gradient-flame">{t("ui.s_nami")}</span>
        </>
      }
      description={t("ui.sme_slovenska_platforma_na_predaj_vstupeniek")}
      cta={
        <>
          <Button asChild className="bg-gradient-flame text-primary-foreground shadow-glow">
            <Link to="/onboarding">
              {t("ui.chcem_predavat_vstupenky")} <ArrowRight className="size-4 ml-1.5" />
            </Link>
          </Button>
          <Button asChild variant="outline" className="border-border/60">
            <Link to="/contact">{t("ui.napisat_nam")}</Link>
          </Button>
        </>
      }
    >
      <FeatureGrid
        items={[
          {
            icon: Building2,
            title: t("ui.predaj_online"),
            description: t("ui.podujatie_cenove_kategorie_aj_rozsadenie_si_"),
          },
          {
            icon: Store,
            title: t("ui.pokladna_na_mieste"),
            description: t("ui.predaj_pri_vchode_aj_v_hotovosti_s_pokladnik"),
          },
          {
            icon: QrCode,
            title: t("ui.check_in_pri_vchode"),
            description: t("ui.vstupenky_overis_skenom_v_telefone_aj_ked_na"),
          },
          {
            icon: Code2,
            title: t("ui.predaj_na_vlastnom_webe"),
            description: t("ui.vloz_na_svoju_stranku_jeden_riadok_kodu_a_pr"),
          },
        ]}
      />

      <Card className="p-8 bg-card/60 border-border/60">
        <div className="flex items-start gap-4">
          <div className="size-11 rounded-xl bg-gradient-flame grid place-items-center shadow-glow shrink-0">
            <Handshake className="size-5 text-primary-foreground" />
          </div>
          <div>
            <h2 className="font-display text-2xl font-bold">{t("ui.mate_iny_navrh")}</h2>
            <p className="text-muted-foreground max-w-2xl mt-2">
              {t("ui.zastupujete_kulturne_centrum_siet_podujati_a")}
            </p>
            <Button asChild className="mt-5 bg-gradient-flame text-primary-foreground shadow-glow">
              <Link to="/contact">{t("ui.napisat_nam")}</Link>
            </Button>
          </div>
        </div>
      </Card>
    </PageShell>
  );
}

import { useI18n } from "@/hooks/use-i18n"; // Textová značka v hlavičke a pätičke.
//
// Pôvodne tu bol obrázok `assets/logo.png`, ktorý ešte niesol starý názov
// vipky.sk — pri premenovaní na eticketo.eu sa naň zabudlo, lebo grep po texte
// obrázok nenájde. Kým bude hotová vlastná grafika, značka sa vysádza písmom
// aplikácie: nesie správny názov, škáluje sa a v tmavom režime nepotrebuje
// prevracať farby.

export function Wordmark({ className = "" }: { className?: string }) {
  const { t } = useI18n();
  return (
    <span
      className={`select-none text-2xl font-bold tracking-tight leading-none ${className}`}
      aria-label={t("ui.eticketo_eu_eb57")}
    >
      <span className="text-foreground">{t("ui.eticketo")}</span>
      <span className="text-primary">{t("ui.eu")}</span>
    </span>
  );
}

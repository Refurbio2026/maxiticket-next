import { useI18n } from "@/hooks/use-i18n";
import { useZnacka } from "./znacka-kontext";

// Logo v hlavičke a pätičke (grafika z public/brand, alebo logo whitelabel
// tenanta podľa domény). Svetlá verzia má tmavý text, tmavá biely — prepína
// ich trieda `dark` na <html>, takže netreba čakať na JavaScript a nič nebliká.
export function Wordmark({ className = "h-8" }: { className?: string }) {
  const { t } = useI18n();
  const znacka = useZnacka();
  const popis = znacka?.nazov ?? t("ui.eticketo_eu_eb57");
  const svetle = znacka?.logoSvetle ?? (znacka ? null : "/brand/eticketo-light.svg");
  const tmave = znacka?.logoTmave ?? (znacka ? null : "/brand/eticketo-dark.svg");
  if (znacka && !svetle && !tmave) {
    // Tenant bez loga: názov značky textom.
    return (
      <span
        className={`inline-flex select-none items-center font-display text-xl font-bold ${className}`}
      >
        {znacka.nazov}
      </span>
    );
  }
  const rozmer = znacka ? {} : { width: 1815, height: 390 };
  return (
    <span className={`inline-flex select-none items-center ${className}`}>
      <img
        src={svetle ?? tmave ?? ""}
        alt={popis}
        {...rozmer}
        className="block h-full w-auto dark:hidden"
        decoding="async"
      />
      <img
        src={tmave ?? svetle ?? ""}
        alt={popis}
        {...rozmer}
        className="hidden h-full w-auto dark:block"
        decoding="async"
      />
    </span>
  );
}

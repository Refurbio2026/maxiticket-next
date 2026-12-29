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
  // Logo tenanta býva vyššie (napr. s nápisom „Powered by eTicketo“), preto
  // o stupeň väčšie, aby bol aj podnadpis čitateľný.
  const trieda = znacka ? zvacsi(className) : className;
  return (
    <span className={`inline-flex min-w-0 select-none items-center ${trieda}`}>
      <img
        src={svetle ?? tmave ?? ""}
        alt={popis}
        {...rozmer}
        className="block h-full w-auto max-w-full object-contain object-left dark:hidden"
        decoding="async"
      />
      <img
        src={tmave ?? svetle ?? ""}
        alt={popis}
        {...rozmer}
        className="hidden h-full w-auto max-w-full object-contain object-left dark:block"
        decoding="async"
      />
    </span>
  );
}

const VACSIE: Record<string, string> = {
  "h-7": "h-10",
  "h-8": "h-11",
  "h-9": "h-12",
  "h-10": "h-14",
};

function zvacsi(trieda: string): string {
  return trieda.replace(
    /(^|\s|:)(h-(?:7|8|9|10))(?=\s|$)/g,
    (_, p: string, h: string) => p + VACSIE[h],
  );
}

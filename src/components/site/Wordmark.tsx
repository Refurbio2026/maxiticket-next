import { useI18n } from "@/hooks/use-i18n";

// Logo eTicketo.eu v hlavičke a pätičke (grafika z public/brand).
// Svetlá verzia má čierny text, tmavá biely — prepína ich trieda `dark`
// na <html>, takže netreba čakať na JavaScript a nič nebliká.
export function Wordmark({ className = "h-8" }: { className?: string }) {
  const { t } = useI18n();
  const popis = t("ui.eticketo_eu_eb57");
  return (
    <span className={`inline-flex select-none items-center ${className}`}>
      <img
        src="/brand/eticketo-light.svg"
        alt={popis}
        width={1815}
        height={390}
        className="block h-full w-auto dark:hidden"
        decoding="async"
      />
      <img
        src="/brand/eticketo-dark.svg"
        alt={popis}
        width={1815}
        height={390}
        className="hidden h-full w-auto dark:block"
        decoding="async"
      />
    </span>
  );
}

// Viditeľné omrvinky. Tie isté položky idú do JSON-LD (BreadcrumbList),
// takže Google ich v rovnakom poradí ukáže aj vo výsledku vyhľadávania.
import { ChevronRight } from "lucide-react";

export function Omrvinky({ polozky }: { polozky: { nazov: string; cesta: string }[] }) {
  return (
    <nav aria-label="Omrvinky" className="text-xs text-muted-foreground">
      <ol className="flex flex-wrap items-center gap-1">
        {polozky.map((o, i) => (
          <li key={o.cesta} className="flex items-center gap-1">
            {i > 0 && <ChevronRight className="size-3 shrink-0" aria-hidden />}
            {i === polozky.length - 1 ? (
              <span aria-current="page" className="text-foreground/80">
                {o.nazov}
              </span>
            ) : (
              // Obyčajný <a>: cesty sú dynamické a niektoré (mesto, kategória)
              // ešte nemusia mať typovú routu v klientovi.
              <a href={o.cesta} className="hover:text-foreground hover:underline">
                {o.nazov}
              </a>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

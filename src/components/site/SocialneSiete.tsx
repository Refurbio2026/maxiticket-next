// Ikony profilov eticketo.eu v pätke. Bez vyplnených profilov sa nezobrazí nič.
import type { ReactElement } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Facebook, Instagram, Linkedin, Youtube } from "lucide-react";
import { SIETE, type Siet } from "@/lib/socialne-siete";
import { verejneSocialneSiete } from "@/lib/socialne-siete.functions";

function TikTokIkona({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5 2.59 2.59 0 0 1 0-5.18c.27 0 .53.04.77.12V9.68a5.7 5.7 0 0 0-.77-.05A5.68 5.68 0 0 0 4.18 15.3 5.68 5.68 0 0 0 9.86 21a5.68 5.68 0 0 0 5.68-5.68V9.01a7.35 7.35 0 0 0 4.28 1.37V7.3a4.28 4.28 0 0 1-3.22-1.48Z" />
    </svg>
  );
}

function TelegramIkona({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M21.94 4.3 18.7 19.6c-.24 1.07-.88 1.34-1.78.83l-4.93-3.63-2.38 2.29c-.26.26-.48.48-.99.48l.35-5.02 9.14-8.26c.4-.35-.09-.55-.62-.2L6.2 13.2l-4.86-1.52c-1.06-.33-1.08-1.06.22-1.57l19-7.32c.88-.32 1.65.21 1.38 1.51Z" />
    </svg>
  );
}

function XIkona({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M17.75 3h3.07l-6.71 7.67L22 21h-6.18l-4.84-6.33L5.44 21H2.37l7.18-8.2L2 3h6.34l4.37 5.78L17.75 3Zm-1.08 16.2h1.7L7.4 4.73H5.58L16.67 19.2Z" />
    </svg>
  );
}

const IKONY: Record<Siet, (p: { className?: string }) => ReactElement> = {
  facebook: (p) => <Facebook {...p} />,
  instagram: (p) => <Instagram {...p} />,
  tiktok: TikTokIkona,
  youtube: (p) => <Youtube {...p} />,
  linkedin: (p) => <Linkedin {...p} />,
  telegram: TelegramIkona,
  x: XIkona,
};

export function SocialneSiete() {
  const nacitaj = useServerFn(verejneSocialneSiete);
  const { data } = useQuery({
    queryKey: ["socialne-siete"],
    queryFn: () => nacitaj(),
    staleTime: 60 * 60_000,
  });
  const profily = (Object.keys(SIETE) as Siet[]).filter((k) => data?.[k]);
  if (profily.length === 0) return null;
  return (
    <div className="mt-5 flex gap-3">
      {profily.map((k) => {
        const Ikona = IKONY[k];
        return (
          <a
            key={k}
            href={data![k]}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={SIETE[k].nazov}
            title={SIETE[k].nazov}
            className="text-muted-foreground transition-colors hover:text-foreground"
          >
            <Ikona className="size-5" />
          </a>
        );
      })}
    </div>
  );
}

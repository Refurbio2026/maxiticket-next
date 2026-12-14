// Odkazy pri podujatí — editor vo formulári a zobrazenie na verejnej stránke.
//
// Video (YouTube, Vimeo) sa na stránke podujatia ukáže ako náhľad; prehrávač
// sa načíta až po kliknutí. Dovtedy sa nič nesťahuje od tretej strany, takže
// to nepotrebuje súhlas s cookies (a stránka sa nespomalí).
import { useState } from "react";
import {
  AudioLines,
  Clapperboard,
  Facebook,
  Globe,
  Instagram,
  Music2,
  Play,
  Plus,
  Trash2,
  Twitter,
  Youtube,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  MAX_ODKAZOV,
  NAZOV_PLATFORMY,
  embedVidea,
  normalizujOdkaz,
  platformaOdkazu,
  youtubeId,
  type OdkazPodujatia,
  type Platforma,
} from "@/lib/odkazy-podujatia";

const IKONA: Record<Platforma, typeof Globe> = {
  youtube: Youtube,
  vimeo: Clapperboard,
  instagram: Instagram,
  tiktok: Music2,
  facebook: Facebook,
  spotify: AudioLines,
  soundcloud: AudioLines,
  x: Twitter,
  web: Globe,
};

export function OdkazyEditor({
  odkazy,
  onChange,
}: {
  odkazy: OdkazPodujatia[];
  onChange: (o: OdkazPodujatia[]) => void;
}) {
  const zmen = (i: number, zmena: Partial<OdkazPodujatia>) =>
    onChange(odkazy.map((o, j) => (j === i ? { ...o, ...zmena } : o)));
  return (
    <div className="space-y-2">
      {odkazy.map((o, i) => {
        const url = normalizujOdkaz(o.url);
        const p = url ? platformaOdkazu(url) : null;
        const Ikona = p ? IKONA[p] : Globe;
        return (
          <div key={i} className="space-y-1">
            <div className="flex items-center gap-2">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border/50 text-muted-foreground"
                title={p ? NAZOV_PLATFORMY[p] : undefined}
              >
                <Ikona className="h-4 w-4" />
              </div>
              <Input
                value={o.url}
                onChange={(e) => zmen(i, { url: e.target.value })}
                placeholder="https://www.youtube.com/watch?v=…"
                className="min-w-0 flex-[2]"
              />
              <Input
                value={o.nazov ?? ""}
                onChange={(e) => zmen(i, { nazov: e.target.value })}
                placeholder="Popis (nepovinné)"
                maxLength={80}
                className="min-w-0 flex-1"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0"
                onClick={() => onChange(odkazy.filter((_, j) => j !== i))}
                aria-label="Odstrániť odkaz"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>
            {o.url.trim() && !url && (
              <p className="pl-11 text-[11px] text-destructive">
                Neplatná adresa — musí začínať https://. Pri uložení sa vynechá.
              </p>
            )}
            {url && embedVidea(url) && (
              <p className="pl-11 text-[11px] text-muted-foreground">
                Na stránke podujatia sa zobrazí ako video.
              </p>
            )}
          </div>
        );
      })}
      {odkazy.length < MAX_ODKAZOV && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-1.5"
          onClick={() => onChange([...odkazy, { url: "" }])}
        >
          <Plus className="h-4 w-4" /> Pridať odkaz
        </Button>
      )}
      <p className="text-[11px] text-muted-foreground">
        YouTube a Vimeo sa ukážu ako prehrávač, Instagram, TikTok, Facebook, Spotify a ďalšie ako
        odkazy s ikonou. Najviac {MAX_ODKAZOV} odkazov.
      </p>
    </div>
  );
}

function Video({ url, nazov }: { url: string; nazov?: string | null }) {
  const [hra, setHra] = useState(false);
  const embed = embedVidea(url)!;
  const yt = youtubeId(url);
  return (
    <div className="relative aspect-video overflow-hidden rounded-xl border border-border/60 bg-black">
      {hra ? (
        <iframe
          src={embed}
          title={nazov || "Video k podujatiu"}
          className="absolute inset-0 h-full w-full"
          allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <button
          type="button"
          onClick={() => setHra(true)}
          className="group absolute inset-0 flex items-center justify-center"
          aria-label={`Prehrať video${nazov ? `: ${nazov}` : ""}`}
        >
          {yt && (
            <img
              src={`https://i.ytimg.com/vi/${yt}/hqdefault.jpg`}
              alt=""
              loading="lazy"
              className="absolute inset-0 h-full w-full object-cover opacity-80 transition-opacity group-hover:opacity-100"
            />
          )}
          <span className="relative flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg transition-transform group-hover:scale-105">
            <Play className="ml-1 h-7 w-7 fill-current" />
          </span>
          {nazov && (
            <span className="absolute bottom-3 left-3 right-3 truncate text-left text-sm font-medium text-white drop-shadow">
              {nazov}
            </span>
          )}
        </button>
      )}
    </div>
  );
}

/** Verejné zobrazenie: najprv videá, potom odkazy s ikonou platformy. */
export function OdkazyPodujatiaVerejne({ odkazy }: { odkazy: OdkazPodujatia[] }) {
  const platne = odkazy
    .map((o) => ({ ...o, url: normalizujOdkaz(o.url) }))
    .filter((o): o is OdkazPodujatia & { url: string } => Boolean(o.url));
  const videa = platne.filter((o) => embedVidea(o.url));
  const ostatne = platne.filter((o) => !embedVidea(o.url));
  if (!platne.length) return null;
  return (
    <div className="space-y-4">
      {videa.length > 0 && (
        <div className={videa.length > 1 ? "grid gap-4 sm:grid-cols-2" : ""}>
          {videa.map((v) => (
            <Video key={v.url} url={v.url} nazov={v.nazov} />
          ))}
        </div>
      )}
      {ostatne.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {ostatne.map((o) => {
            const p = platformaOdkazu(o.url);
            const Ikona = IKONA[p];
            return (
              <a
                key={o.url}
                href={o.url}
                target="_blank"
                rel="noopener noreferrer nofollow"
                className="inline-flex items-center gap-2 rounded-full border border-border/60 bg-card/60 px-4 py-2 text-sm transition-colors hover:border-primary/50"
              >
                <Ikona className="h-4 w-4 text-primary" />
                {o.nazov ||
                  (p === "web"
                    ? new URL(o.url).hostname.replace(/^www\./, "")
                    : NAZOV_PLATFORMY[p])}
              </a>
            );
          })}
        </div>
      )}
    </div>
  );
}

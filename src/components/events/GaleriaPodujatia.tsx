// Galéria obrázkov podujatia — editor vo formulári a mriežka na stránke
// podujatia (pod mapou miesta konania). Obrázky idú rovnako ako hlavný
// obrázok priamo do úložiska podpísaným odkazom, nie cez náš server.
import { useCallback, useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, ImagePlus, Loader2, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { pripravNahratieObrazka } from "@/lib/event-images.functions";
import { nahrajObrazok } from "@/lib/event-images";
import { useI18n } from "@/hooks/use-i18n";
import { MAX_GALERIA } from "@/lib/galeria";

const POVOLENE_TYPY = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];
const MAX_BAJTOV = 5 * 1024 * 1024;

export function GaleriaEditor({
  obrazky,
  onChange,
}: {
  obrazky: string[];
  onChange: (obrazky: string[]) => void;
}) {
  const { t } = useI18n();
  const priprav = useServerFn(pripravNahratieObrazka);
  const vstup = useRef<HTMLInputElement>(null);
  const [nahravam, setNahravam] = useState(0);

  const pridaj = async (subory: FileList | null) => {
    if (!subory?.length) return;
    const volne = MAX_GALERIA - obrazky.length;
    const vybrane = Array.from(subory).slice(0, Math.max(0, volne));
    if (subory.length > volne) toast.info(t("eventForm.galleryLimit", { max: MAX_GALERIA }));
    let aktualne = obrazky;
    setNahravam(vybrane.length);
    for (const subor of vybrane) {
      try {
        if (!POVOLENE_TYPY.includes(subor.type)) throw new Error(t("eventForm.imageBadType"));
        if (subor.size > MAX_BAJTOV) throw new Error(t("eventForm.imageTooLarge"));
        const url = await nahrajObrazok(priprav, subor);
        aktualne = [...aktualne, url];
        onChange(aktualne);
      } catch (err) {
        toast.error(`${subor.name}: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setNahravam((n) => n - 1);
      }
    }
    if (vstup.current) vstup.current.value = "";
  };

  const posun = (i: number, smer: -1 | 1) => {
    const j = i + smer;
    if (j < 0 || j >= obrazky.length) return;
    const nove = [...obrazky];
    [nove[i], nove[j]] = [nove[j], nove[i]];
    onChange(nove);
  };

  return (
    <div className="space-y-2">
      {obrazky.length > 0 && (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {obrazky.map((url, i) => (
            <div
              key={url}
              className="group relative aspect-[4/3] overflow-hidden rounded-md border border-border/50 bg-muted"
            >
              <img src={url} alt="" className="h-full w-full object-cover" loading="lazy" />
              <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/55 p-1">
                <div className="flex gap-1">
                  <button
                    type="button"
                    className="rounded p-0.5 text-white hover:bg-white/20 disabled:opacity-30"
                    onClick={() => posun(i, -1)}
                    disabled={i === 0}
                    aria-label={t("eventForm.galleryMoveLeft")}
                  >
                    <ChevronLeft className="size-4" />
                  </button>
                  <button
                    type="button"
                    className="rounded p-0.5 text-white hover:bg-white/20 disabled:opacity-30"
                    onClick={() => posun(i, 1)}
                    disabled={i === obrazky.length - 1}
                    aria-label={t("eventForm.galleryMoveRight")}
                  >
                    <ChevronRight className="size-4" />
                  </button>
                </div>
                <button
                  type="button"
                  className="rounded p-0.5 text-white hover:bg-red-500/70"
                  onClick={() => onChange(obrazky.filter((_, k) => k !== i))}
                  aria-label={t("eventForm.galleryRemove")}
                >
                  <X className="size-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-center gap-3">
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="gap-1.5"
          disabled={nahravam > 0 || obrazky.length >= MAX_GALERIA}
          onClick={() => vstup.current?.click()}
        >
          {nahravam > 0 ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <ImagePlus className="size-3.5" />
          )}
          {nahravam > 0 ? t("eventForm.imageUploading") : t("eventForm.galleryAdd")}
        </Button>
        <span className="text-[11px] text-muted-foreground">
          {obrazky.length} / {MAX_GALERIA}
        </span>
      </div>
      <input
        ref={vstup}
        type="file"
        accept={POVOLENE_TYPY.join(",")}
        multiple
        className="hidden"
        onChange={(e) => pridaj(e.target.files)}
      />
    </div>
  );
}

export function GaleriaVerejna({ obrazky, nazov }: { obrazky: string[]; nazov: string }) {
  const { t } = useI18n();
  const [otvoreny, setOtvoreny] = useState<number | null>(null);
  const pocet = obrazky.length;
  const posun = useCallback(
    (smer: -1 | 1) => setOtvoreny((i) => (i === null ? i : (i + smer + pocet) % pocet)),
    [pocet],
  );

  useEffect(() => {
    if (otvoreny === null) return;
    const klaves = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") posun(-1);
      if (e.key === "ArrowRight") posun(1);
    };
    window.addEventListener("keydown", klaves);
    return () => window.removeEventListener("keydown", klaves);
  }, [otvoreny, posun]);

  if (pocet === 0) return null;

  return (
    <div>
      <h2 className="font-display font-semibold text-lg mb-3">{t("ui.galeria")}</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {obrazky.map((url, i) => (
          <button
            key={url}
            type="button"
            onClick={() => setOtvoreny(i)}
            className="group relative aspect-[4/3] overflow-hidden rounded-lg border border-border/50 bg-muted focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label={t("ui.x_obrazok_x", { nazov: nazov, p1: i + 1 })}
          >
            <img
              src={url}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          </button>
        ))}
      </div>

      <Dialog open={otvoreny !== null} onOpenChange={(o) => !o && setOtvoreny(null)}>
        <DialogContent className="max-w-5xl border-none bg-black/95 p-2 sm:p-4">
          <DialogTitle className="sr-only">
            {t("ui.x_obrazok_x_z_x", { nazov: nazov, p3: (otvoreny ?? 0) + 1, pocet: pocet })}
          </DialogTitle>
          {otvoreny !== null && (
            <div className="relative flex items-center justify-center">
              <img
                src={obrazky[otvoreny]}
                alt=""
                className="max-h-[80vh] w-auto max-w-full rounded object-contain"
              />
              {pocet > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() => posun(-1)}
                    className="absolute left-1 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 text-white hover:bg-black/80"
                    aria-label={t("ui.predchadzajuci_obrazok")}
                  >
                    <ChevronLeft className="size-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => posun(1)}
                    className="absolute right-1 top-1/2 -translate-y-1/2 rounded-full bg-black/60 p-2 text-white hover:bg-black/80"
                    aria-label={t("ui.dalsi_obrazok")}
                  >
                    <ChevronRight className="size-5" />
                  </button>
                  <div className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-2.5 py-0.5 text-xs text-white">
                    {otvoreny + 1} / {pocet}
                  </div>
                </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

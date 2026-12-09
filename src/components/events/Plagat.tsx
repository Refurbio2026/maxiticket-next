import { cn } from "@/lib/utils";

/**
 * Plagát podujatia vo formáte 4:5 (formát Instagramu, v ňom posiela väčšina
 * organizátorov). Obrázok sa nikdy neoreže: celý sa zmestí dovnútra a voľné
 * miesto okolo vyplní jeho rozmazaná kópia. Staršie obrázky na šírku (16:9)
 * tak netreba nahrávať znova.
 *
 * Pomer sa dá prebiť cez `className` (napr. `aspect-video`).
 */
export function Plagat({
  src,
  alt = "",
  className,
  imgClassName,
  eager,
}: {
  src?: string | null;
  alt?: string;
  className?: string;
  /** Doplnkové triedy pre samotný obrázok (napr. efekt pri hoveri). */
  imgClassName?: string;
  /** Detail podujatia: obrázok nad zlomom, nenačítavať lenivo. */
  eager?: boolean;
}) {
  return (
    <div className={cn("relative aspect-[4/5] overflow-hidden bg-muted", className)}>
      {src && (
        <>
          <div
            aria-hidden
            className="absolute inset-0 scale-110 bg-cover bg-center opacity-70 blur-2xl"
            style={{ backgroundImage: `url(${src})` }}
          />
          <img
            src={src}
            alt={alt}
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            className={cn("relative size-full object-contain", imgClassName)}
          />
        </>
      )}
    </div>
  );
}

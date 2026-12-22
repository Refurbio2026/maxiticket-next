import { useEffect, useState } from "react";
import { FORMATY_TLACE, nacitajFormat, ulozFormat, type FormatTlace } from "@/lib/print-tickets";
import { cn } from "@/lib/utils";

/** Formát tlače z pokladne; pamätá sa v prehliadači, predvolená termotlačiareň. */
export function useFormatTlace(): [FormatTlace, (f: FormatTlace) => void] {
  const [format, setFormat] = useState<FormatTlace>("termo80");
  useEffect(() => {
    setFormat(nacitajFormat(typeof window === "undefined" ? null : window.localStorage));
  }, []);
  return [
    format,
    (f) => {
      setFormat(f);
      ulozFormat(f);
    },
  ];
}

/** Prepínač formátu vedľa tlačidla „Tlačiť“. */
export function VolbaFormatuTlace({
  format,
  onZmena,
  className,
}: {
  format: FormatTlace;
  onZmena: (f: FormatTlace) => void;
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label="Formát tlače"
      className={cn("inline-flex rounded-md border border-border p-0.5", className)}
    >
      {FORMATY_TLACE.map((f) => (
        <button
          key={f.id}
          type="button"
          role="radio"
          aria-checked={format === f.id}
          onClick={() => onZmena(f.id)}
          className={cn(
            "rounded px-2.5 py-1 text-xs font-medium transition-colors",
            format === f.id
              ? "bg-foreground text-background"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {f.nazov}
        </button>
      ))}
    </div>
  );
}

// Rolovací zoznam s vyhľadávacím poľom — náhrada za <Select>, keď je položiek
// veľa (organizátori, podujatia). Hľadá bez ohľadu na diakritiku a veľkosť
// písmen v názve aj v doplnkovom texte (e-mail, dátum…).
import { useMemo, useState } from "react";
import { Check, ChevronsUpDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

export type MoznostVyberu = { value: string; label: string; popis?: string | null };

const bezDiakritiky = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();

export function VyberSHladanim({
  value,
  onChange,
  moznosti,
  placeholder = "Vyberte…",
  hladajText = "Hľadať…",
  prazdne = "Nič sa nenašlo.",
  className,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  moznosti: MoznostVyberu[];
  placeholder?: string;
  hladajText?: string;
  prazdne?: string;
  className?: string;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const vybrana = moznosti.find((m) => m.value === value);
  // cmdk filtruje podľa `value` položky — dáme doň normalizovaný text
  // a hodnotu si nesieme bokom.
  const polozky = useMemo(
    () =>
      moznosti.map((m) => ({
        ...m,
        kluc: `${bezDiakritiky(`${m.label} ${m.popis ?? ""}`)} ${m.value}`,
      })),
    [moznosti],
  );

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          disabled={disabled}
          className={cn("h-auto min-h-9 w-full justify-between px-3 py-1.5 font-normal", className)}
        >
          {vybrana ? (
            <span className="min-w-0 truncate text-left">
              {vybrana.label}
              {vybrana.popis && <span className="text-muted-foreground"> · {vybrana.popis}</span>}
            </span>
          ) : (
            <span className="text-muted-foreground">{placeholder}</span>
          )}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-72 p-0" align="start">
        <Command filter={(kluc, hladane) => (kluc.includes(bezDiakritiky(hladane.trim())) ? 1 : 0)}>
          <CommandInput placeholder={hladajText} />
          <CommandList className="max-h-72">
            <CommandEmpty>{prazdne}</CommandEmpty>
            <CommandGroup>
              {polozky.map((m) => (
                <CommandItem
                  key={m.value}
                  value={m.kluc}
                  onSelect={() => {
                    onChange(m.value);
                    setOpen(false);
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 h-4 w-4 shrink-0",
                      m.value === value ? "opacity-100" : "opacity-0",
                    )}
                  />
                  <span className="min-w-0">
                    <span className="block truncate">{m.label}</span>
                    {m.popis && (
                      <span className="block truncate text-xs text-muted-foreground">
                        {m.popis}
                      </span>
                    )}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}

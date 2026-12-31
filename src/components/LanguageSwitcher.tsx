import { Globe, Check, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
} from "@/components/ui/dropdown-menu";
import { LANGS, LANG_LABELS } from "@/lib/i18n";
import { VlajkaJazyka } from "@/components/VlajkaJazyka";
import { useI18n } from "@/hooks/use-i18n";

export function LanguageSwitcher({
  className,
  pill,
}: {
  className?: string;
  /** Kapsula s kódom jazyka (SK ▾) namiesto ikonky glóbusu. */
  pill?: boolean;
}) {
  const { lang, setLang, t } = useI18n();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {pill ? (
          <button
            type="button"
            className={`inline-flex h-9 items-center gap-1.5 rounded-tlacidlo border border-foreground/10 px-3 text-xs font-semibold uppercase text-foreground/80 transition-colors hover:bg-foreground/5 hover:text-foreground ${className ?? ""}`}
            aria-label={t("common.language")}
            title={t("common.language")}
          >
            <VlajkaJazyka lang={lang} />
            {lang}
            <ChevronDown className="size-3.5 opacity-60" />
          </button>
        ) : (
          <Button
            variant="ghost"
            size="icon"
            className={className}
            aria-label={t("common.language")}
            title={t("common.language")}
          >
            <Globe className="size-4" />
          </Button>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-40">
        {LANGS.map((l) => (
          <DropdownMenuItem key={l} onClick={() => setLang(l)} className="gap-2 cursor-pointer">
            <VlajkaJazyka lang={l} />
            <span className="flex-1">{LANG_LABELS[l]}</span>
            {lang === l && <Check className="size-3.5 text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

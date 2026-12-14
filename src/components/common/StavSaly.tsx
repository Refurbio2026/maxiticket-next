import { STAV_SALY_TEXT, type StavSaly } from "@/lib/layout-types";

const STAV_FARBA: Record<StavSaly, string> = {
  draft: "bg-muted text-muted-foreground",
  pending: "bg-amber-500/15 text-amber-600 dark:text-amber-400",
  approved: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400",
  rejected: "bg-destructive/15 text-destructive",
};

/** Štítok so stavom schválenia sály. */
export function StavSalyStitok({ stav }: { stav: StavSaly }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${STAV_FARBA[stav]}`}
    >
      {STAV_SALY_TEXT[stav]}
    </span>
  );
}

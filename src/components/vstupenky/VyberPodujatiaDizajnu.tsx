// Výber „pre všetky podujatia“ alebo konkrétne podujatie pri dizajne vstupenky.
import { useMemo } from "react";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/hooks/use-i18n";
import type { EventRecord } from "@/hooks/use-events";
import type { UkazkovePodujatie } from "./EditorVstupenky";

export function VyberPodujatiaDizajnu({
  podujatia,
  eventId,
  onZmena,
}: {
  podujatia: EventRecord[];
  eventId: string | null;
  onZmena: (id: string | null) => void;
}) {
  const { t } = useI18n();
  const zoradene = useMemo(
    () => [...podujatia].sort((a, b) => b.event_date.localeCompare(a.event_date)),
    [podujatia],
  );
  return (
    <div className="space-y-1.5">
      <Label>{t("Podujatie")}</Label>
      <select
        value={eventId ?? ""}
        onChange={(e) => onZmena(e.target.value || null)}
        className="h-9 w-full max-w-md rounded-md border border-input bg-background px-2 text-sm"
      >
        <option value="">{t("Všetky podujatia (dizajn organizátora)")}</option>
        {zoradene.map((e) => (
          <option key={e.id} value={e.id}>
            {e.title} · {e.event_date}
          </option>
        ))}
      </select>
    </div>
  );
}

/** Údaje podujatia do náhľadu (stabilný objekt podľa id). */
export function ukazkaZPodujatia(e: EventRecord | undefined | null): UkazkovePodujatie | null {
  if (!e) return null;
  return {
    title: e.title,
    event_date: e.event_date,
    event_time: (e.event_time ?? "").slice(0, 5),
    venue: e.venue ?? "",
    city: e.city ?? "",
  };
}

import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/hooks/use-i18n";
import { useEvents } from "@/hooks/use-events";
import { listOrganizers } from "@/lib/events.functions";
import { EditorVstupenky } from "@/components/vstupenky/EditorVstupenky";
import {
  VyberPodujatiaDizajnu,
  ukazkaZPodujatia,
} from "@/components/vstupenky/VyberPodujatiaDizajnu";

export const Route = createFileRoute("/admin/events/ticket-design")({
  head: () => ({ meta: [{ title: "Dizajn vstupenky · eticketo.eu Admin" }] }),
  component: Page,
});

function Page() {
  const { t } = useI18n();
  const nacitajOrg = useServerFn(listOrganizers);
  const { data: organizatori = [] } = useQuery({
    queryKey: ["admin-organizatori-vyber"],
    queryFn: () => nacitajOrg(),
  });
  const { data: podujatia = [] } = useEvents({ scope: "all" });
  const [organizerId, setOrganizerId] = useState<string>("");
  const [eventId, setEventId] = useState<string | null>(null);

  const jehoPodujatia = useMemo(
    () => podujatia.filter((e) => e.organizer_id === organizerId),
    [podujatia, organizerId],
  );
  const ukazka = useMemo(
    () => ukazkaZPodujatia(jehoPodujatia.find((e) => e.id === eventId)),
    [jehoPodujatia, eventId],
  );
  const zoradeni = useMemo(
    () =>
      [...organizatori].sort((a, b) =>
        (a.company_name || a.full_name).localeCompare(b.company_name || b.full_name, "sk"),
      ),
    [organizatori],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">{t("Dizajn vstupenky")}</h1>
        <p className="mt-1 text-muted-foreground">
          {t(
            "Logá, farba a texty na vstupenke — v PDF, ktoré ide zákazníkovi e-mailom, aj v tlači z pokladne.",
          )}
        </p>
      </div>
      <div className="flex flex-wrap gap-4">
        <div className="space-y-1.5">
          <Label>{t("Organizátor")}</Label>
          <select
            value={organizerId}
            onChange={(e) => {
              setOrganizerId(e.target.value);
              setEventId(null);
            }}
            className="h-9 w-full min-w-64 max-w-md rounded-md border border-input bg-background px-2 text-sm"
          >
            <option value="">{t("Vyber organizátora…")}</option>
            {zoradeni.map((o) => (
              <option key={o.id} value={o.id}>
                {o.company_name || o.full_name}
                {o.email ? ` · ${o.email}` : ""}
              </option>
            ))}
          </select>
        </div>
        {organizerId && (
          <VyberPodujatiaDizajnu podujatia={jehoPodujatia} eventId={eventId} onZmena={setEventId} />
        )}
      </div>
      {organizerId && (
        <EditorVstupenky
          key={`${organizerId}:${eventId ?? ""}`}
          organizerId={organizerId}
          eventId={eventId}
          podujatie={ukazka}
        />
      )}
    </div>
  );
}

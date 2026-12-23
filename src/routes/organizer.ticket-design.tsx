import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useI18n } from "@/hooks/use-i18n";
import { useAuth } from "@/hooks/use-auth";
import { useEvents } from "@/hooks/use-events";
import { EditorVstupenky } from "@/components/vstupenky/EditorVstupenky";
import {
  VyberPodujatiaDizajnu,
  ukazkaZPodujatia,
} from "@/components/vstupenky/VyberPodujatiaDizajnu";

export const Route = createFileRoute("/organizer/ticket-design")({
  head: () => ({ meta: [{ title: "Dizajn vstupenky · eticketo.eu" }] }),
  component: Page,
});

function Page() {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data: podujatia = [] } = useEvents({ scope: "mine" });
  const [eventId, setEventId] = useState<string | null>(null);
  const moje = useMemo(
    () => podujatia.filter((e) => e.organizer_id === user?.id),
    [podujatia, user?.id],
  );
  const ukazka = useMemo(
    () => ukazkaZPodujatia(moje.find((e) => e.id === eventId)),
    [moje, eventId],
  );
  if (!user) return null;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">{t("Dizajn vstupenky")}</h1>
        <p className="mt-1 text-muted-foreground">
          {t(
            "Vaše logo, logá partnerov a texty na vstupenke — v PDF, ktoré ide zákazníkovi e-mailom, aj v tlači z pokladne.",
          )}
        </p>
      </div>
      <VyberPodujatiaDizajnu podujatia={moje} eventId={eventId} onZmena={setEventId} />
      <EditorVstupenky
        key={eventId ?? "org"}
        organizerId={user.id}
        eventId={eventId}
        podujatie={ukazka}
      />
    </div>
  );
}

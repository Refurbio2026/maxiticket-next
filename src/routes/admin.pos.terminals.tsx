import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { PanelHladania } from "@/components/admin/PanelHladania";
import { sedi } from "@/lib/hladanie";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Loader2, Usb } from "lucide-react";
import { listDevices } from "@/lib/devices.functions";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/pos/terminals")({
  head: () => ({ meta: [{ title: "Terminály · Admin" }] }),
  component: AdminPosTerminalsPage,
});

const TYPE_LABEL: Record<string, string> = {
  terminal: "Platobný terminál",
  printer: "Tlačiareň",
  kiosk: "Predajný kiosk",
  scanner: "Čítačka vstupeniek",
};

function AdminPosTerminalsPage() {
  const { t } = useI18n();
  // Zariadenia sú jeden register (`scanner_devices`) — tu sa z neho ukazuje
  // len to, čo patrí k pokladni. Čítačky nájdeš v Zariadenia / čítačky.
  const fetchDevices = useServerFn(listDevices);
  const devices = useQuery({
    queryKey: ["devices"],
    queryFn: () => fetchDevices({ data: undefined as never }),
  });

  const vsetky = useMemo(
    () =>
      (devices.data ?? []).filter((d) => ["terminal", "printer", "kiosk"].includes(d.device_type)),
    [devices.data],
  );
  const [hladaj, setHladaj] = useState("");
  const rows = useMemo(
    () =>
      vsetky.filter((d) => sedi(hladaj, [d.name, d.organizer_name, d.location, d.serial_number])),
    [vsetky, hladaj],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold">{t("ui.terminaly")}</h1>
        <p className="text-sm text-muted-foreground mt-1">
          {t("ui.platobne_terminaly_tlaciarne_a_kiosky_naprie")}{" "}
          <Link to="/admin/eticketo/devices" className="text-primary hover:underline">
            {t("ui.zariadeniach")}
          </Link>
          {t("ui.samotne_spojenie_s_terminalom_je_zatial_simu")}
        </p>
      </div>

      <PanelHladania
        hladaj={hladaj}
        zmenHladaj={setHladaj}
        placeholder={t("ui.hladat_nazov_organizatora_umiestnenie")}
        pocet={rows.length}
        spolu={vsetky.length}
      />

      <Card className="p-5 bg-card/60 border-border/50 overflow-x-auto">
        {devices.isLoading ? (
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        ) : vsetky.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">
            {t("ui.ziadny_terminal_ani_tlaciaren")}
          </p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-6">{t("ui.nic_sa_nenaslo")}</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-xs text-muted-foreground border-b border-border/50">
              <tr>
                <th className="text-left py-2">{t("ui.zariadenie")}</th>
                <th className="text-left">{t("ui.typ")}</th>
                <th className="text-left">{t("ui.organizator_c9f9")}</th>
                <th className="text-left">{t("ui.umiestnenie")}</th>
                <th className="text-left">{t("ui.seriove_cislo")}</th>
                <th className="text-left">{t("ui.naposledy")}</th>
                <th className="text-left">{t("ui.stav")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((d) => (
                <tr key={d.id} className="border-b border-border/30">
                  <td className="py-2 font-medium">
                    <span className="inline-flex items-center gap-2">
                      <Usb className="size-3.5 text-muted-foreground" />
                      {d.name}
                    </span>
                  </td>
                  <td className="text-xs text-muted-foreground">
                    {TYPE_LABEL[d.device_type] ?? d.device_type}
                  </td>
                  <td className="text-xs text-muted-foreground">{d.organizer_name ?? "—"}</td>
                  <td className="text-xs text-muted-foreground">{d.location ?? "—"}</td>
                  <td className="font-mono text-xs text-muted-foreground">
                    {d.serial_number ?? "—"}
                  </td>
                  <td className="text-xs text-muted-foreground">
                    {d.last_seen_at
                      ? new Date(d.last_seen_at).toLocaleString("sk-SK")
                      : t("ui.nikdy")}
                  </td>
                  <td>
                    {d.status === "active" ? (
                      <Badge>{t("ui.v_prevadzke_6bc1")}</Badge>
                    ) : (
                      <Badge variant="outline">{t("ui.vyradeny")}</Badge>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}

// Zariadenia pokladne — evidencia v `scanner_devices` (rovnaká tabuľka ako
// Admin → Zariadenia a Terminály).
//
// Predtým sa evidovali len v localStorage prehliadača a tlačidlo „Test" vždy
// hlásilo úspech, lebo „pripájal" simulovaný terminál. Pokladňa so
// zariadeniami nekomunikuje (platba kartou sa robí na samostatnom termináli),
// takže tu je poctivá evidencia: čo máme, kde stojí a či sa používa.
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useI18n } from "@/hooks/use-i18n";
import {
  deleteDevice,
  listDevices,
  upsertDevice,
  type DeviceRecord,
  type DeviceType,
} from "@/lib/devices.functions";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Cpu, Loader2, Plus, Power, Printer, ScanLine, Trash2, Usb, Monitor } from "lucide-react";
import { toast } from "sonner";

export const Route = createFileRoute("/organizer/pos/devices")({
  head: () => ({ meta: [{ title: "Zariadenia · eticketo.eu" }] }),
  component: DevicesPage,
});

const TYPE_ICON: Record<DeviceType, React.ComponentType<{ className?: string }>> = {
  terminal: Usb,
  printer: Printer,
  scanner: ScanLine,
  kiosk: Monitor,
};

function DevicesPage() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const fetchList = useServerFn(listDevices);
  const save = useServerFn(upsertDevice);
  const remove = useServerFn(deleteDevice);
  const { data: devices = [], isLoading } = useQuery({
    queryKey: ["devices", "pos"],
    queryFn: () => fetchList(),
  });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    device_type: "terminal" as DeviceType,
    serial_number: "",
    location: "",
  });

  const obnov = () => qc.invalidateQueries({ queryKey: ["devices"] });

  const pridaj = useMutation({
    mutationFn: () =>
      save({
        data: {
          name: form.name.trim(),
          device_type: form.device_type,
          serial_number: form.serial_number.trim() || null,
          location: form.location.trim() || null,
        },
      }),
    onSuccess: () => {
      toast.success(t("orgPosDevices.toastAdded"));
      setOpen(false);
      setForm({ name: "", device_type: "terminal", serial_number: "", location: "" });
      obnov();
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : String(e)),
  });

  const prepni = useMutation({
    mutationFn: (d: DeviceRecord) =>
      save({
        data: {
          id: d.id,
          name: d.name,
          device_type: d.device_type,
          serial_number: d.serial_number,
          location: d.location,
          event_id: d.event_id,
          note: d.note,
          status: d.status === "active" ? "inactive" : "active",
        },
      }),
    onSuccess: obnov,
    onError: (e) => toast.error(e instanceof Error ? e.message : String(e)),
  });

  const zmaz = useMutation({
    mutationFn: (id: string) => remove({ data: { id } }),
    onSuccess: obnov,
    onError: (e) => toast.error(e instanceof Error ? e.message : String(e)),
  });

  const typLabel = (d: DeviceType) =>
    d === "terminal"
      ? t("orgPosDevices.typeTerminal")
      : d === "printer"
        ? t("orgPosDevices.typePrinter")
        : d === "scanner"
          ? t("orgPosDevices.typeScanner")
          : "Kiosk";

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight">
            {t("orgPosDevices.title")}
          </h1>
          <p className="mt-1 text-muted-foreground">{t("orgPosDevices.evidenceNote")}</p>
        </div>
        <Button onClick={() => setOpen(true)} className="gap-1.5">
          <Plus className="size-4" /> {t("orgPosDevices.addButton")}
        </Button>
      </div>

      <Card className="border-border/50 bg-card/60 p-5">
        {isLoading ? (
          <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
        ) : devices.length === 0 ? (
          <div className="py-10 text-center">
            <Cpu className="mx-auto mb-3 size-10 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">{t("orgPosDevices.empty")}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {devices.map((d) => {
              const Icon = TYPE_ICON[d.device_type] ?? Cpu;
              return (
                <div
                  key={d.id}
                  className="flex min-w-0 items-start gap-3 rounded-xl border border-border/50 bg-background p-4"
                >
                  <Icon className="mt-0.5 size-5 shrink-0 text-primary" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{d.name}</div>
                    <div className="text-xs text-muted-foreground">
                      {typLabel(d.device_type)}
                      {d.location ? ` · ${d.location}` : ""}
                      {d.serial_number ? ` · ${d.serial_number}` : ""}
                    </div>
                    {d.last_seen_at && (
                      <div className="text-[11px] text-muted-foreground">
                        {t("orgPosDevices.lastConnected")}:{" "}
                        {new Date(d.last_seen_at).toLocaleString("sk-SK")}
                      </div>
                    )}
                    <Badge
                      variant={d.status === "active" ? "default" : "outline"}
                      className="mt-1 text-[10px]"
                    >
                      {d.status === "active"
                        ? t("orgPosDevices.statusActive")
                        : t("orgPosDevices.statusInactive")}
                    </Badge>
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8"
                      title={
                        d.status === "active"
                          ? t("orgPosDevices.statusInactive")
                          : t("orgPosDevices.statusActive")
                      }
                      onClick={() => prepni.mutate(d)}
                    >
                      <Power className="size-4" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8 text-destructive"
                      aria-label={t("posx.delete")}
                      onClick={() => confirm(`${d.name}?`) && zmaz.mutate(d.id)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("orgPosDevices.dialogTitle")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div>
              <Label className="text-xs">{t("orgPosDevices.name")}</Label>
              <Input
                value={form.name}
                maxLength={120}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div>
              <Label className="text-xs">{t("orgPosDevices.deviceType")}</Label>
              <select
                value={form.device_type}
                onChange={(e) => setForm({ ...form, device_type: e.target.value as DeviceType })}
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
              >
                <option value="terminal">{t("orgPosDevices.typeTerminal")}</option>
                <option value="printer">{t("orgPosDevices.typePrinter")}</option>
                <option value="scanner">{t("orgPosDevices.typeScanner")}</option>
                <option value="kiosk">{t("ui.kiosk")}</option>
              </select>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <Label className="text-xs">{t("orgPosDevices.location")}</Label>
                <Input
                  value={form.location}
                  placeholder={t("orgPosDevices.locationPlaceholder")}
                  onChange={(e) => setForm({ ...form, location: e.target.value })}
                />
              </div>
              <div>
                <Label className="text-xs">{t("orgPosDevices.serial")}</Label>
                <Input
                  value={form.serial_number}
                  onChange={(e) => setForm({ ...form, serial_number: e.target.value })}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              onClick={() => pridaj.mutate()}
              disabled={!form.name.trim() || pridaj.isPending}
            >
              {pridaj.isPending && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
              {t("orgPosDevices.saveButton")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

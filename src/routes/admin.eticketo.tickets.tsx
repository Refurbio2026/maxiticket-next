import { stiahniCsv, zostavCsvZRiadkov } from "@/lib/csv";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { listOrganizerTickets } from "@/lib/organizer-tickets.functions";
import { listOrganizerAccounts } from "@/lib/settlements.functions";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Ticket, Download, RotateCcw } from "lucide-react";
import { useI18n } from "@/hooks/use-i18n";

export const Route = createFileRoute("/admin/eticketo/tickets")({
  head: () => ({ meta: [{ title: "Vstupenky organizátorov · eticketo.eu Admin" }] }),
  component: Page,
});

const fmtEur = (n: number) =>
  `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;

function Page() {
  const { t: tr } = useI18n();
  const fetchTickets = useServerFn(listOrganizerTickets);
  const fetchOrganizers = useServerFn(listOrganizerAccounts);

  const [organizer, setOrganizer] = useState("all");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const q = useQuery({
    queryKey: ["organizer-tickets", organizer, from, to],
    queryFn: () =>
      fetchTickets({
        data: {
          organizer_id: organizer === "all" ? null : organizer,
          from: from || null,
          to: to || null,
        },
      }),
  });
  const organizers = useQuery({
    queryKey: ["organizer-accounts"],
    queryFn: () => fetchOrganizers({ data: undefined as never }),
  });

  const rows = q.data?.rows ?? [];
  const t = q.data?.totals;
  // Koľko vydaných vstupeniek naozaj prešlo dverami. Pri budúcom podujatí je
  // prirodzene nízka — je to prehľad, nie hodnotenie.
  const attendance = t && t.issued > 0 ? (t.scanned / t.issued) * 100 : null;

  const exportCsv = () => {
    const head = [
      "Organizátor",
      "Podujatie",
      "Termín",
      "Mesto",
      "Vydané",
      "Z toho web",
      "Z toho pokladňa",
      "Refundované",
      "Naskenované",
      "Tržba",
    ];
    const data = rows.map((r) => [
      r.organizer_name,
      r.event_title,
      r.event_date,
      r.city,
      r.issued,
      r.channel_web,
      r.channel_pos,
      r.refunded,
      r.scanned,
      r.gross.toFixed(2),
    ]);
    stiahniCsv(
      `vstupenky-${new Date().toISOString().slice(0, 10)}.csv`,
      zostavCsvZRiadkov(head, data),
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight">
            {tr("ui.vstupenky_organizatorov")}
          </h1>
          <p className="text-muted-foreground mt-1">
            {tr("ui.kolko_sa_za_koho_vydalo_vstupeniek_kolko_ich")}
          </p>
        </div>
        <Button variant="outline" onClick={exportCsv} disabled={rows.length === 0}>
          <Download className="size-4 mr-1.5" /> {tr("ui.export_csv")}
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Tile label={tr("ui.vydane_vstupenky")} value={String(t?.issued ?? 0)} />
        <Tile
          label={tr("ui.naskenovane")}
          value={String(t?.scanned ?? 0)}
          hint={
            attendance !== null ? tr("ui.x_z_vydanych", { p0: attendance.toFixed(0) }) : undefined
          }
        />
        <Tile label={tr("ui.refundovane")} value={String(t?.refunded ?? 0)} />
        <Tile label={tr("ui.trzba")} value={fmtEur(t?.gross ?? 0)} accent />
      </div>

      <Card className="p-4 bg-card/60 border-border/50">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_repeat(2,minmax(0,180px))_auto] xl:items-end [&>*]:min-w-0">
          <div className="space-y-1.5">
            <Label className="text-xs">{tr("ui.organizator_c9f9")}</Label>
            <Select value={organizer} onValueChange={setOrganizer}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{tr("ui.vsetci_organizatori")}</SelectItem>
                {(organizers.data ?? []).map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.company_name || o.full_name || o.email}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">{tr("ui.termin_od")}</Label>
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">{tr("ui.termin_do")}</Label>
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <Button
            variant="ghost"
            onClick={() => {
              setOrganizer("all");
              setFrom("");
              setTo("");
            }}
          >
            <RotateCcw className="size-4 mr-1.5" /> {tr("ui.zrusit_filtre")}
          </Button>
        </div>
      </Card>

      <Card className="bg-card/60 border-border/50 overflow-x-auto">
        {q.isLoading ? (
          <div className="p-10 text-center">
            <Loader2 className="mx-auto size-5 animate-spin text-muted-foreground" />
          </div>
        ) : rows.length === 0 ? (
          <div className="p-12 text-center">
            <Ticket className="mx-auto size-6 text-muted-foreground mb-2" />
            <div className="font-semibold">{tr("ui.ziadne_podujatia")}</div>
            <p className="text-sm text-muted-foreground mt-1">
              {tr("ui.za_zvoleny_filter_sa_nic_nenaslo")}
            </p>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-xs uppercase tracking-wider text-muted-foreground">
              <tr className="border-b border-border/40">
                <th className="text-left p-3">{tr("ui.podujatie")}</th>
                <th className="text-left p-3">{tr("ui.organizator_c9f9")}</th>
                <th className="text-right p-3">{tr("ui.vydane")}</th>
                <th className="text-left p-3">{tr("ui.kanal")}</th>
                <th className="text-right p-3">{tr("ui.naskenovane")}</th>
                <th className="text-right p-3">{tr("ui.refundovane")}</th>
                <th className="text-right p-3">{tr("ui.trzba")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.event_id} className="border-b border-border/20 hover:bg-muted/10">
                  <td className="p-3 max-w-[260px]">
                    <Link
                      to="/events/$id"
                      params={{ id: r.event_id }}
                      target="_blank"
                      className="hover:underline"
                    >
                      {r.event_title}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      {r.event_date} · {r.city}
                    </div>
                  </td>
                  <td className="p-3 text-muted-foreground">{r.organizer_name}</td>
                  <td className="p-3 text-right tabular-nums font-semibold">{r.issued}</td>
                  <td className="p-3 whitespace-nowrap">
                    {r.issued === 0 ? (
                      <span className="text-muted-foreground text-xs">—</span>
                    ) : (
                      <div className="flex gap-1">
                        {r.channel_web > 0 && (
                          <Badge variant="outline" className="text-[10px]">
                            {tr("ui.web_x", { channel_web: r.channel_web })}
                          </Badge>
                        )}
                        {r.channel_pos > 0 && (
                          <Badge variant="outline" className="text-[10px]">
                            {tr("ui.pokladna_x_aa60", { channel_pos: r.channel_pos })}
                          </Badge>
                        )}
                      </div>
                    )}
                  </td>
                  <td className="p-3 text-right tabular-nums">
                    {r.scanned}
                    {r.issued > 0 && (
                      <span className="text-xs text-muted-foreground">
                        {" "}
                        ({Math.round((r.scanned / r.issued) * 100)} %)
                      </span>
                    )}
                  </td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {r.refunded || "—"}
                  </td>
                  <td className="p-3 text-right tabular-nums font-semibold whitespace-nowrap">
                    {fmtEur(r.gross)}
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

function Tile({
  label,
  value,
  hint,
  accent,
}: {
  label: string;
  value: string;
  hint?: string;
  accent?: boolean;
}) {
  return (
    <Card className={`p-5 bg-card/60 ${accent ? "border-primary/40" : "border-border/50"}`}>
      <div className="text-xs uppercase tracking-wider text-muted-foreground">{label}</div>
      <div className="font-display text-2xl font-bold mt-1 tabular-nums">{value}</div>
      {hint && <div className="text-xs text-muted-foreground mt-1">{hint}</div>}
    </Card>
  );
}

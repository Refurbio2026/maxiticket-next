// Vrátenia peňazí bankovým prevodom (`refund_tasks`).
//
// Brána tu nič nevracia — peniaze posiela človek z účtu platformy. Postup:
// skontrolovať / doplniť IBAN → schváliť → stiahnuť hromadný príkaz SEPA a
// nahrať ho do internet bankingu → po odoslaní „Odoslané". Keď odchádzajúca
// platba príde vo výpise, párovanie ju samo spáruje a úlohu uzavrie.
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { PanelHladania, VSETKO, moznostiZ } from "@/components/admin/PanelHladania";
import { sedi, vRozsahuDatumov } from "@/lib/hladanie";
import { toast } from "sonner";
import {
  Check,
  CheckCheck,
  FileDown,
  Loader2,
  Pencil,
  RotateCcw,
  Send,
  X,
  Banknote,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  HromadnaLista,
  useVyber,
  VyberRiadok,
  VyberVsetky,
  type HromadnaAkcia,
} from "@/components/admin/HromadneAkcie";
import {
  exportujSepa,
  listVratenia,
  upravVratenie,
  zmenStavVratenia,
  type VratenieRiadok,
} from "@/lib/vratenia-prevodom.functions";
import {
  chybaPredSchvalenim,
  daSaUpravit,
  DOVODY_VRATENIA,
  formatujIban,
  platnyIban,
  STAVY_VRATENIA,
  type StavVratenia,
} from "@/lib/vratenia-prevodom";
import { errorMessage } from "@/lib/error-message";

export const Route = createFileRoute("/admin/eticketo/refund-transfers")({
  head: () => ({ meta: [{ title: "Vrátenia prevodom · eticketo.eu Admin" }] }),
  component: Page,
});

const fmtEur = (n: number) =>
  `${n.toLocaleString("sk-SK", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
const fmtDatum = (s: string) =>
  new Date(s).toLocaleString("sk-SK", {
    timeZone: "Europe/Bratislava",
    day: "numeric",
    month: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

const TON: Record<StavVratenia, string> = {
  requested: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
  approved: "bg-sky-500/15 text-sky-600 dark:text-sky-400 border-sky-500/30",
  exported: "bg-violet-500/15 text-violet-600 dark:text-violet-400 border-violet-500/30",
  sent: "bg-primary/15 text-primary border-primary/30",
  confirmed: "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30",
  rejected: "bg-muted text-muted-foreground border-border",
};

const idRiadku = (r: VratenieRiadok) => r.id;

/** Najbližší pracovný deň (dnes, ak je pracovný). */
function pracovnyDen(): string {
  const d = new Date();
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return d.toLocaleDateString("sv-SE", { timeZone: "Europe/Bratislava" });
}

function stiahniXml(subor: string, obsah: string) {
  const url = URL.createObjectURL(new Blob([obsah], { type: "application/xml" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = subor;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5_000);
}

function Page() {
  const qc = useQueryClient();
  const fetchList = useServerFn(listVratenia);
  const uprav = useServerFn(upravVratenie);
  const zmenStav = useServerFn(zmenStavVratenia);
  const exportuj = useServerFn(exportujSepa);

  const [rozsah, setRozsah] = useState<"otvorene" | "vsetky">("otvorene");
  const [upravuje, setUpravuje] = useState<VratenieRiadok | null>(null);
  const [zamieta, setZamieta] = useState<VratenieRiadok | null>(null);
  const [sepa, setSepa] = useState<VratenieRiadok[] | null>(null);

  const q = useQuery({
    queryKey: ["vratenia-prevodom", rozsah],
    queryFn: () => fetchList({ data: { rozsah } }),
  });
  const vsetky = useMemo(() => q.data?.riadky ?? [], [q.data]);
  const [hladaj, setHladaj] = useState("");
  const [filterStav, setFilterStav] = useState(VSETKO);
  const [filterDovod, setFilterDovod] = useState(VSETKO);
  const [od, setOd] = useState("");
  const [po, setPo] = useState("");
  const riadky = useMemo(
    () =>
      vsetky.filter(
        (r) =>
          sedi(hladaj, [
            r.holder_name,
            r.iban,
            r.iban ? formatujIban(r.iban) : null,
            r.note,
            r.amount.toFixed(2),
            r.objednavka?.kratke_id,
            r.objednavka?.zakaznik,
            r.objednavka?.email,
            r.objednavka?.podujatie,
            r.objednavka?.vs,
          ]) &&
          (filterStav === VSETKO || r.status === filterStav) &&
          (filterDovod === VSETKO || r.reason === filterDovod) &&
          vRozsahuDatumov(r.created_at, od, po),
      ),
    [vsetky, hladaj, filterStav, filterDovod, od, po],
  );
  const vyber = useVyber(riadky, idRiadku);
  const obnov = () => qc.invalidateQueries({ queryKey: ["vratenia-prevodom"] });

  const stav = useMutation({
    mutationFn: (v: { id: string; stav: StavVratenia; dovod?: string }) =>
      zmenStav({ data: v as never }),
    onSuccess: () => obnov(),
    onError: (e) => toast.error(errorMessage(e)),
  });

  const sucet = (stavy: StavVratenia[]) => {
    const r = vsetky.filter((x) => stavy.includes(x.status));
    return { n: r.length, suma: r.reduce((a, x) => a + x.amount, 0) };
  };
  const naSchvalenie = sucet(["requested"]);
  const naOdoslanie = sucet(["approved", "exported"]);
  const odoslane = sucet(["sent"]);

  const akcie: HromadnaAkcia<VratenieRiadok>[] = [
    {
      id: "schvalit",
      nazov: "Schváliť",
      ikona: <Check className="size-3.5" />,
      potvrdenie: (n) =>
        `Schváliť ${n} vrátení? Schváliť sa dajú len tie s platným IBAN-om a menom.`,
      spusti: async (r) => {
        if (r.status !== "requested") return "preskočené (nie je na schválenie)";
        await zmenStav({ data: { id: r.id, stav: "approved" } });
      },
    },
    {
      id: "sepa",
      nazov: "Príkaz SEPA",
      ikona: <FileDown className="size-3.5" />,
      // Príkaz je jeden súbor za celý výber, nie akcia po riadkoch.
      spusti: async () => {},
      naCelyVyber: (r) => setSepa(r),
    },
    {
      id: "odoslane",
      nazov: "Označiť odoslané",
      ikona: <Send className="size-3.5" />,
      potvrdenie: (n) =>
        `Označiť ${n} vrátení ako odoslané? Urob to až po autorizácii príkazu v banke.`,
      spusti: async (r) => {
        if (r.status !== "approved" && r.status !== "exported")
          return "preskočené (nie je schválené ani v príkaze)";
        await zmenStav({ data: { id: r.id, stav: "sent" } });
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">Vrátenia prevodom</h1>
        <p className="text-muted-foreground mt-1 max-w-3xl">
          Peniaze, ktoré brána vrátiť nevie — refund objednávky zaplatenej prevodom, preplatok alebo
          platba po lehote. Skontroluj IBAN, schváľ, stiahni hromadný príkaz SEPA a nahraj ho do
          internet bankingu. Keď odchádzajúca platba príde vo{" "}
          <Link to="/admin/eticketo/accounting-bank" className="text-primary hover:underline">
            výpise
          </Link>
          , spáruje sa sama a vrátenie sa uzavrie.
        </p>
      </div>

      {!q.isLoading && !q.data?.ucetPlatformy && (
        <Card className="p-4 border-amber-500/40 bg-amber-500/10 text-sm">
          Chýba IBAN účtu platformy, z ktorého sa vracia — bez neho sa príkaz SEPA nedá zostaviť.
          Doplň ho v{" "}
          <Link to="/admin/system/payments" className="text-primary hover:underline">
            Systém → Platobné brány
          </Link>{" "}
          (prevod na účet).
        </Card>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Tile label="Na schválenie" n={naSchvalenie.n} suma={naSchvalenie.suma} />
        <Tile label="Schválené, čaká na odoslanie" n={naOdoslanie.n} suma={naOdoslanie.suma} />
        <Tile label="Odoslané, čaká na výpis" n={odoslane.n} suma={odoslane.suma} />
      </div>

      <div className="flex flex-wrap gap-2">
        {(["otvorene", "vsetky"] as const).map((r) => (
          <Button
            key={r}
            size="sm"
            variant={rozsah === r ? "default" : "outline"}
            onClick={() => setRozsah(r)}
          >
            {r === "otvorene" ? "Otvorené" : "Všetky (posledných 500)"}
          </Button>
        ))}
      </div>

      <PanelHladania
        hladaj={hladaj}
        zmenHladaj={setHladaj}
        placeholder="Hľadať meno, IBAN, číslo objednávky, e-mail, VS…"
        filtre={[
          {
            kluc: "stav",
            nazov: "Stav",
            hodnota: filterStav,
            zmen: setFilterStav,
            moznosti: moznostiZ(
              vsetky,
              (r) => r.status,
              (v) => STAVY_VRATENIA[v as StavVratenia] ?? v,
            ),
          },
          {
            kluc: "dovod",
            nazov: "Dôvod",
            hodnota: filterDovod,
            zmen: setFilterDovod,
            moznosti: moznostiZ(
              vsetky,
              (r) => r.reason,
              (v) => DOVODY_VRATENIA[v] ?? v,
            ),
          },
        ]}
        datumy={{ od, po, zmenOd: setOd, zmenPo: setPo, nazov: "Vznik" }}
        pocet={riadky.length}
        spolu={vsetky.length}
      />

      <Card className="bg-card/60 border-border/50 overflow-hidden">
        {q.isLoading ? (
          <div className="p-10 flex justify-center">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ) : q.error ? (
          <div className="p-6 text-sm text-destructive">{errorMessage(q.error)}</div>
        ) : vsetky.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">
            <Banknote className="size-8 mx-auto mb-2 opacity-50" />
            {rozsah === "otvorene" ? "Žiadne otvorené vrátenia." : "Zatiaľ žiadne vrátenia."}
          </div>
        ) : riadky.length === 0 ? (
          <div className="p-10 text-center text-sm text-muted-foreground">Nič sa nenašlo.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-xs text-muted-foreground border-b border-border/50">
                <tr className="text-left">
                  <th className="p-3 w-8">
                    <VyberVsetky vyber={vyber} />
                  </th>
                  <th className="p-3">Vznik</th>
                  <th className="p-3">Objednávka</th>
                  <th className="p-3">Dôvod</th>
                  <th className="p-3 text-right">Suma</th>
                  <th className="p-3">Príjemca</th>
                  <th className="p-3">Stav</th>
                  <th className="p-3 text-right">Akcie</th>
                </tr>
              </thead>
              <tbody>
                {riadky.map((r) => {
                  const chyby = chybaPredSchvalenim(r);
                  return (
                    <tr key={r.id} className="border-b border-border/30 align-top">
                      <td className="p-3">
                        <VyberRiadok vyber={vyber} id={r.id} />
                      </td>
                      <td className="p-3 whitespace-nowrap text-muted-foreground">
                        {fmtDatum(r.created_at)}
                      </td>
                      <td className="p-3 min-w-[12rem]">
                        {r.objednavka ? (
                          <>
                            <div className="font-mono text-xs">#{r.objednavka.kratke_id}</div>
                            <div className="font-medium">{r.objednavka.zakaznik ?? "—"}</div>
                            <div className="text-xs text-muted-foreground break-all">
                              {r.objednavka.email}
                            </div>
                            {r.objednavka.podujatie && (
                              <div className="text-xs text-muted-foreground">
                                {r.objednavka.podujatie}
                              </div>
                            )}
                          </>
                        ) : (
                          <span className="text-muted-foreground">bez objednávky</span>
                        )}
                      </td>
                      <td className="p-3">
                        <div>{DOVODY_VRATENIA[r.reason] ?? r.reason}</div>
                        {r.note && (
                          <div className="text-xs text-muted-foreground max-w-[16rem]">
                            {r.note}
                          </div>
                        )}
                      </td>
                      <td className="p-3 text-right font-medium whitespace-nowrap">
                        {fmtEur(r.amount)}
                      </td>
                      <td className="p-3 min-w-[14rem]">
                        {r.iban ? (
                          <div
                            className={`font-mono text-xs ${platnyIban(r.iban) ? "" : "text-destructive"}`}
                          >
                            {formatujIban(r.iban)}
                          </div>
                        ) : (
                          <div className="text-xs text-destructive">IBAN chýba</div>
                        )}
                        <div className="text-xs text-muted-foreground">
                          {r.holder_name ?? "meno chýba"}
                        </div>
                      </td>
                      <td className="p-3">
                        <Badge variant="outline" className={TON[r.status]}>
                          {STAVY_VRATENIA[r.status]}
                        </Badge>
                        {r.status === "rejected" && r.reject_reason && (
                          <div className="text-xs text-muted-foreground mt-1 max-w-[12rem]">
                            {r.reject_reason}
                          </div>
                        )}
                        {r.status === "requested" && chyby.length > 0 && (
                          <div className="text-xs text-amber-600 dark:text-amber-400 mt-1">
                            {chyby.join(", ")}
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        <div className="flex flex-wrap justify-end gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-8"
                            title="Upraviť príjemcu a poznámku"
                            onClick={() => setUpravuje(r)}
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          {r.status === "requested" && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={chyby.length > 0 || stav.isPending}
                              onClick={() => stav.mutate({ id: r.id, stav: "approved" })}
                            >
                              <Check className="size-3.5 mr-1" /> Schváliť
                            </Button>
                          )}
                          {(r.status === "approved" || r.status === "exported") && (
                            <Button
                              size="sm"
                              variant="outline"
                              disabled={stav.isPending}
                              onClick={() => {
                                if (
                                  confirm(
                                    `Peniaze (${fmtEur(r.amount)}) už odišli z banky? Označ až po autorizácii príkazu.`,
                                  )
                                )
                                  stav.mutate({ id: r.id, stav: "sent" });
                              }}
                            >
                              <Send className="size-3.5 mr-1" /> Odoslané
                            </Button>
                          )}
                          {r.status === "sent" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={stav.isPending}
                              title="Bežne to spraví párovanie výpisu samo"
                              onClick={() => {
                                const dovod = prompt(
                                  'Potvrdiť ručne bez výpisu? Napíš, ako si to overil (napr. „výpis z 12. 12., riadok 4"):',
                                );
                                if (dovod?.trim())
                                  stav.mutate({ id: r.id, stav: "confirmed", dovod: dovod.trim() });
                              }}
                            >
                              <CheckCheck className="size-3.5 mr-1" /> Potvrdiť
                            </Button>
                          )}
                          {(r.status === "approved" || r.status === "exported") && (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-8"
                              title="Vrátiť na schválenie (napr. príkaz sa v banke nepodaril)"
                              disabled={stav.isPending}
                              onClick={() => stav.mutate({ id: r.id, stav: "requested" })}
                            >
                              <RotateCcw className="size-3.5" />
                            </Button>
                          )}
                          {r.status === "rejected" && (
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={stav.isPending}
                              onClick={() => stav.mutate({ id: r.id, stav: "requested" })}
                            >
                              <RotateCcw className="size-3.5 mr-1" /> Znovu otvoriť
                            </Button>
                          )}
                          {["requested", "approved", "exported"].includes(r.status) && (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-8 text-destructive"
                              title="Zamietnuť"
                              onClick={() => setZamieta(r)}
                            >
                              <X className="size-3.5" />
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <HromadnaLista
        vyber={vyber}
        akcie={akcie}
        nazovRiadku={(r) => r.objednavka?.zakaznik ?? r.id.slice(0, 8)}
        onHotovo={obnov}
        export={{
          subor: "vratenia-prevodom",
          stlpce: [
            { nazov: "Vznik", hodnota: (r) => fmtDatum(r.created_at) },
            { nazov: "Objednávka", hodnota: (r) => r.objednavka?.kratke_id ?? "" },
            { nazov: "Zákazník", hodnota: (r) => r.objednavka?.zakaznik ?? "" },
            { nazov: "E-mail", hodnota: (r) => r.objednavka?.email ?? "" },
            { nazov: "Dôvod", hodnota: (r) => DOVODY_VRATENIA[r.reason] ?? r.reason },
            { nazov: "Suma", hodnota: (r) => r.amount },
            { nazov: "IBAN", hodnota: (r) => r.iban ?? "" },
            { nazov: "Majiteľ účtu", hodnota: (r) => r.holder_name ?? "" },
            { nazov: "Stav", hodnota: (r) => STAVY_VRATENIA[r.status] },
          ],
        }}
      />

      {upravuje && (
        <UpravaDialog
          r={upravuje}
          onClose={() => setUpravuje(null)}
          onSave={async (v) => {
            await uprav({ data: { id: upravuje.id, ...v } });
            toast.success("Uložené");
            setUpravuje(null);
            obnov();
          }}
        />
      )}

      {zamieta && (
        <ZamietnutieDialog
          r={zamieta}
          onClose={() => setZamieta(null)}
          onSave={async (dovod) => {
            await zmenStav({ data: { id: zamieta.id, stav: "rejected", dovod } });
            toast.success("Vrátenie zamietnuté");
            setZamieta(null);
            obnov();
          }}
        />
      )}

      {sepa && (
        <SepaDialog
          riadky={sepa}
          onClose={() => setSepa(null)}
          onExport={async (splatnost) => {
            const ids = sepa.map((r) => r.id);
            const v = await exportuj({ data: { ids, splatnost } });
            stiahniXml(v.subor, v.xml);
            toast.success(
              `Príkaz s ${v.pocet} platbami stiahnutý. Nahraj ho do internet bankingu.`,
            );
            setSepa(null);
            vyber.zrus();
            obnov();
          }}
        />
      )}
    </div>
  );
}

function Tile({ label, n, suma }: { label: string; n: number; suma: number }) {
  return (
    <Card className="p-4 bg-card/60 border-border/50">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{fmtEur(suma)}</div>
      <div className="text-xs text-muted-foreground">{n} vrátení</div>
    </Card>
  );
}

function UpravaDialog({
  r,
  onClose,
  onSave,
}: {
  r: VratenieRiadok;
  onClose: () => void;
  onSave: (v: {
    iban: string | null;
    holder_name: string | null;
    note: string | null;
  }) => Promise<void>;
}) {
  const [iban, setIban] = useState(r.iban ? formatujIban(r.iban) : "");
  const [meno, setMeno] = useState(r.holder_name ?? "");
  const [poznamka, setPoznamka] = useState(r.note ?? "");
  const [uklada, setUklada] = useState(false);
  const upravitelne = daSaUpravit(r.status);
  const ibanZly = iban.trim() !== "" && !platnyIban(iban);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Vrátenie {fmtEur(r.amount)}</DialogTitle>
          <DialogDescription>
            {upravitelne
              ? "Účet, na ktorý peniaze odídu. IBAN si nechaj potvrdiť od zákazníka."
              : "Vrátenie je už schválené — príjemcu nemožno meniť. Ak treba, vráť ho najprv na schválenie."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label className="text-xs">IBAN zákazníka</Label>
            <Input
              value={iban}
              disabled={!upravitelne}
              onChange={(e) => setIban(e.target.value)}
              placeholder="SK00 0000 0000 0000 0000 0000"
              className="font-mono"
            />
            {ibanZly && <p className="text-xs text-destructive">IBAN nie je platný.</p>}
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Majiteľ účtu</Label>
            <Input value={meno} disabled={!upravitelne} onChange={(e) => setMeno(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Poznámka</Label>
            <Textarea rows={3} value={poznamka} onChange={(e) => setPoznamka(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Zrušiť
          </Button>
          <Button
            disabled={uklada || ibanZly}
            onClick={async () => {
              setUklada(true);
              try {
                await onSave({
                  iban: iban.trim() || null,
                  holder_name: meno.trim() || null,
                  note: poznamka.trim() || null,
                });
              } catch (e) {
                toast.error(errorMessage(e));
              } finally {
                setUklada(false);
              }
            }}
          >
            {uklada && <Loader2 className="size-3.5 mr-1.5 animate-spin" />}
            Uložiť
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ZamietnutieDialog({
  r,
  onClose,
  onSave,
}: {
  r: VratenieRiadok;
  onClose: () => void;
  onSave: (dovod: string) => Promise<void>;
}) {
  const [dovod, setDovod] = useState("");
  const [uklada, setUklada] = useState(false);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Zamietnuť vrátenie {fmtEur(r.amount)}?</DialogTitle>
          <DialogDescription>
            Napríklad keď zákazník peniaze dostal inak alebo platba nebola jeho. Dá sa znovu
            otvoriť.
          </DialogDescription>
        </DialogHeader>
        <Textarea
          rows={3}
          value={dovod}
          onChange={(e) => setDovod(e.target.value)}
          placeholder="Dôvod (povinný)"
        />
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Späť
          </Button>
          <Button
            variant="destructive"
            disabled={!dovod.trim() || uklada}
            onClick={async () => {
              setUklada(true);
              try {
                await onSave(dovod.trim());
              } catch (e) {
                toast.error(errorMessage(e));
              } finally {
                setUklada(false);
              }
            }}
          >
            Zamietnuť
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SepaDialog({
  riadky,
  onClose,
  onExport,
}: {
  riadky: VratenieRiadok[];
  onClose: () => void;
  onExport: (splatnost: string) => Promise<void>;
}) {
  const [splatnost, setSplatnost] = useState(pracovnyDen());
  const [pracuje, setPracuje] = useState(false);
  const schvalene = riadky.filter((r) => r.status === "approved");
  const ostatne = riadky.length - schvalene.length;
  const spolu = schvalene.reduce((a, r) => a + r.amount, 0);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Hromadný príkaz SEPA</DialogTitle>
          <DialogDescription>
            Súbor XML (pain.001) na import do internet bankingu. Banka ho nepošle sama — po nahratí
            ho treba autorizovať. Vrátenia sa preklopia na „V príkaze", aby neodišli dvakrát.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <p>
            Platieb: <strong>{schvalene.length}</strong>, spolu <strong>{fmtEur(spolu)}</strong>
          </p>
          {ostatne > 0 && (
            <p className="text-amber-600 dark:text-amber-400">
              {ostatne} z vybraných nie je schválených — do príkazu sa nedostanú. Najprv ich schváľ
              alebo zruš výber.
            </p>
          )}
          <div className="space-y-1.5">
            <Label className="text-xs">Dátum splatnosti</Label>
            <Input type="date" value={splatnost} onChange={(e) => setSplatnost(e.target.value)} />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Zrušiť
          </Button>
          <Button
            disabled={schvalene.length === 0 || ostatne > 0 || pracuje || !splatnost}
            onClick={async () => {
              setPracuje(true);
              try {
                await onExport(splatnost);
              } catch (e) {
                toast.error(errorMessage(e));
              } finally {
                setPracuje(false);
              }
            }}
          >
            {pracuje && <Loader2 className="size-3.5 mr-1.5 animate-spin" />}
            <FileDown className="size-3.5 mr-1.5" /> Stiahnuť príkaz
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

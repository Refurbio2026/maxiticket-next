// API a webhooky organizátora: kľúče na čítanie podujatí a predaja a webhook
// pri zaplatení objednávky. Dokumentácia priamo na stránke.
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Copy, KeyRound, Trash2, Webhook } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  mojeApi,
  pridajWebhook,
  vytvorApiKluc,
  zmazWebhook,
  zrusApiKluc,
} from "@/lib/verejne-api.functions";

export const Route = createFileRoute("/organizer/api")({ component: ApiStranka });

const den = (d: string | null) => (d ? new Date(d).toLocaleString("sk-SK") : "—");
const kopiruj = (t: string) =>
  navigator.clipboard.writeText(t).then(() => toast.success("Skopírované."));

function JedenRaz({
  nadpis,
  hodnota,
  onClose,
}: {
  nadpis: string;
  hodnota: string;
  onClose: () => void;
}) {
  return (
    <Card className="border-emerald-500/40 bg-emerald-500/5 p-4 space-y-2">
      <div className="text-sm font-semibold">{nadpis}</div>
      <div className="flex gap-2">
        <code className="flex-1 break-all rounded bg-muted px-2 py-1.5 text-xs">{hodnota}</code>
        <Button size="sm" variant="outline" onClick={() => kopiruj(hodnota)} aria-label="Kopírovať">
          <Copy className="size-4" />
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Uložte si ho teraz — znova ho už neuvidíte, u nás je uložený len jeho odtlačok.
      </p>
      <Button size="sm" variant="ghost" onClick={onClose}>
        Mám ho uložený
      </Button>
    </Card>
  );
}

function ApiStranka() {
  const qc = useQueryClient();
  const fetch = useServerFn(mojeApi);
  const q = useQuery({ queryKey: ["moje-api"], queryFn: () => fetch() });
  const obnov = () => qc.invalidateQueries({ queryKey: ["moje-api"] });
  const [nazov, setNazov] = useState("");
  const [url, setUrl] = useState("");
  const [novyKluc, setNovyKluc] = useState<string | null>(null);
  const [tajomstvo, setTajomstvo] = useState<string | null>(null);

  const vytvor = useServerFn(vytvorApiKluc);
  const zrus = useServerFn(zrusApiKluc);
  const pridaj = useServerFn(pridajWebhook);
  const zmaz = useServerFn(zmazWebhook);
  const chyba = (e: unknown) => toast.error(e instanceof Error ? e.message : "Nepodarilo sa.");

  const mVytvor = useMutation({
    mutationFn: () => vytvor({ data: { nazov } }),
    onSuccess: (r) => {
      setNovyKluc(r.kluc);
      setNazov("");
      obnov();
    },
    onError: chyba,
  });
  const mPridaj = useMutation({
    mutationFn: () => pridaj({ data: { url } }),
    onSuccess: (r) => {
      setTajomstvo(r.tajomstvo);
      setUrl("");
      obnov();
    },
    onError: chyba,
  });

  const base = typeof window !== "undefined" ? window.location.origin : "https://eticketo.eu";

  return (
    <div className="space-y-8 max-w-4xl">
      <div>
        <h1 className="font-display text-4xl font-bold tracking-tight">API a webhooky</h1>
        <p className="text-muted-foreground mt-1">
          Napojte eTicketo na váš web, CRM alebo účtovníctvo. API vidí len vaše podujatia a nevracia
          osobné údaje kupujúcich.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
          <KeyRound className="size-5" /> API kľúče
        </h2>
        {novyKluc && (
          <JedenRaz nadpis="Nový API kľúč" hodnota={novyKluc} onClose={() => setNovyKluc(null)} />
        )}
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (nazov.trim()) mVytvor.mutate();
          }}
        >
          <Input
            className="max-w-xs"
            placeholder="Názov, napr. Web divadla"
            value={nazov}
            onChange={(e) => setNazov(e.target.value)}
            aria-label="Názov kľúča"
          />
          <Button type="submit" disabled={!nazov.trim() || mVytvor.isPending}>
            Vytvoriť kľúč
          </Button>
        </form>
        <Card className="divide-y p-0">
          {(q.data?.kluce ?? []).length === 0 && (
            <div className="p-4 text-sm text-muted-foreground">Zatiaľ nemáte žiadny kľúč.</div>
          )}
          {(q.data?.kluce ?? []).map((k) => (
            <div key={k.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
              <div className="flex-1 min-w-0">
                <div className="font-medium">{k.nazov}</div>
                <div className="text-xs text-muted-foreground">
                  <code>{k.prefix}…</code> · vytvorený {den(k.created_at)} · naposledy použitý{" "}
                  {den(k.last_used_at)}
                </div>
              </div>
              {k.revoked_at ? (
                <Badge variant="secondary">Zrušený</Badge>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    confirm("Zrušiť kľúč? Aplikácie, ktoré ho používajú, prestanú fungovať.") &&
                    zrus({ data: { id: k.id } }).then(obnov, chyba)
                  }
                >
                  Zrušiť
                </Button>
              )}
            </div>
          ))}
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="flex items-center gap-2 font-display text-xl font-semibold">
          <Webhook className="size-5" /> Webhooky
        </h2>
        <p className="text-sm text-muted-foreground">
          Pri každej zaplatenej objednávke na vaše podujatie pošleme na adresu POST s udalosťou{" "}
          <code>order.paid</code>.
        </p>
        {tajomstvo && (
          <JedenRaz
            nadpis="Tajomstvo na overenie podpisu"
            hodnota={tajomstvo}
            onClose={() => setTajomstvo(null)}
          />
        )}
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (url.trim()) mPridaj.mutate();
          }}
        >
          <Input
            className="max-w-md"
            placeholder="https://vas-web.sk/eticketo-webhook"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            aria-label="Adresa webhooku"
          />
          <Button type="submit" disabled={!url.trim() || mPridaj.isPending}>
            Pridať webhook
          </Button>
        </form>
        <Card className="divide-y p-0">
          {(q.data?.webhooky ?? []).length === 0 && (
            <div className="p-4 text-sm text-muted-foreground">Zatiaľ nemáte žiadny webhook.</div>
          )}
          {(q.data?.webhooky ?? []).map((h) => (
            <div key={h.id} className="flex flex-wrap items-center gap-3 p-4 text-sm">
              <div className="flex-1 min-w-0">
                <div className="break-all font-medium">{h.url}</div>
                <div className="text-xs text-muted-foreground">
                  Posledné odoslanie {den(h.posledne_odoslanie)}
                  {h.posledny_stav ? ` · HTTP ${h.posledny_stav}` : ""}
                  {h.posledna_chyba ? ` · chyba: ${h.posledna_chyba}` : ""}
                </div>
              </div>
              <Button
                size="icon"
                variant="ghost"
                aria-label="Zmazať webhook"
                onClick={() =>
                  confirm("Zmazať webhook?") && zmaz({ data: { id: h.id } }).then(obnov, chyba)
                }
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-xl font-semibold">Dokumentácia</h2>
        <Card className="space-y-4 p-5 text-sm">
          <p>
            Každá požiadavka posiela hlavičku <code>Authorization: Bearer et_live_…</code>. Limit je
            600 požiadaviek za hodinu na kľúč. Odpovede sú JSON v tvare <code>{"{ data: … }"}</code>
            , chyby <code>{'{ error: "…" }'}</code>.
          </p>
          <table className="w-full text-left text-xs">
            <thead className="text-muted-foreground">
              <tr>
                <th className="py-1 pr-3 font-medium">Endpoint</th>
                <th className="py-1 font-medium">Čo vráti</th>
              </tr>
            </thead>
            <tbody className="align-top">
              <tr>
                <td className="py-1 pr-3">
                  <code>GET /api/public/v1/events</code>
                </td>
                <td className="py-1">Vaše podujatia s termínmi, menou a odkazom na predaj</td>
              </tr>
              <tr>
                <td className="py-1 pr-3">
                  <code>GET /api/public/v1/events/&lt;id&gt;/sales</code>
                </td>
                <td className="py-1">
                  Súčty predaja: vstupenky, objednávky, tržba, priebeh po dňoch
                </td>
              </tr>
              <tr>
                <td className="py-1 pr-3">
                  <code>GET /api/public/v1/events/&lt;id&gt;/orders?since=&lt;ISO&gt;</code>
                </td>
                <td className="py-1">
                  Zaplatené objednávky (id, termín, kanál, suma, počet vstupeniek), bez osobných
                  údajov
                </td>
              </tr>
            </tbody>
          </table>
          <pre className="overflow-x-auto rounded bg-muted p-3 text-xs">{`curl -H "Authorization: Bearer et_live_…" ${base}/api/public/v1/events`}</pre>
          <p>
            <strong>Overenie webhooku:</strong> hlavička{" "}
            <code>X-Eticketo-Signature: t=&lt;unix&gt;,v1=&lt;hex&gt;</code>. Vypočítajte
            HMAC-SHA256 z reťazca <code>&lt;t&gt;.&lt;telo požiadavky&gt;</code> s tajomstvom
            webhooku a porovnajte s <code>v1</code>. Odmietnite správu staršiu ako 5 minút.
          </p>
          <pre className="overflow-x-auto rounded bg-muted p-3 text-xs">{`{
  "type": "order.paid",
  "created": "2027-01-15T18:02:11.000Z",
  "data": { "order_id": "…", "event_id": "…", "event_date_id": "…",
            "channel": "web", "total_amount": 24, "currency": "EUR",
            "tickets": 2, "paid_at": "2027-01-15T18:02:09.000Z" }
}`}</pre>
        </Card>
      </section>
    </div>
  );
}

// Systém → Verejné API: kto má API kľúče a webhooky, kedy sa naposledy použili
// a správa kľúčov za vybraného organizátora (napr. keď mu to admin nastavuje).
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { KeyRound } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ApiSprava } from "@/components/api/ApiSprava";
import { adminApiPrehlad } from "@/lib/verejne-api.functions";
import { listOrganizers } from "@/lib/events.functions";

export const Route = createFileRoute("/admin/system/api")({
  head: () => ({ meta: [{ title: "Verejné API · Admin" }] }),
  component: AdminApi,
});

const kedy = (d: string | null) => (d ? new Date(d).toLocaleString("sk-SK") : "—");

function AdminApi() {
  const nacitajPrehlad = useServerFn(adminApiPrehlad);
  const nacitajOrg = useServerFn(listOrganizers);
  const prehlad = useQuery({ queryKey: ["admin-api-prehlad"], queryFn: () => nacitajPrehlad() });
  const organizatori = useQuery({ queryKey: ["admin-organizatori"], queryFn: () => nacitajOrg() });
  const [org, setOrg] = useState<string>("");

  const riadky = prehlad.data ?? [];

  return (
    <div className="space-y-8 p-6">
      <div>
        <h1 className="flex items-center gap-2 font-display text-2xl font-semibold">
          <KeyRound className="size-6" /> Verejné API
        </h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Organizátori si cez API napájajú svoj web, CRM alebo účtovníctvo: čítajú podujatia, predaj
          a objednávky (bez osobných údajov kupujúcich) a dostávajú webhook pri zaplatení. Kľúče si
          vytvárajú v portáli organizátora v časti „API a webhooky“; tu ich vidíte všetky a môžete
          ich spravovať za konkrétneho organizátora.
        </p>
      </div>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold">Kto používa API</h2>
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="p-3">Organizátor</th>
                <th className="p-3 text-right">Aktívne kľúče</th>
                <th className="p-3 text-right">Zrušené</th>
                <th className="p-3">Naposledy použitý</th>
                <th className="p-3 text-right">Webhooky</th>
                <th className="p-3" />
              </tr>
            </thead>
            <tbody>
              {prehlad.isLoading && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-muted-foreground">
                    Načítavam…
                  </td>
                </tr>
              )}
              {!prehlad.isLoading && riadky.length === 0 && (
                <tr>
                  <td colSpan={6} className="p-6 text-center text-muted-foreground">
                    Zatiaľ žiadny organizátor nemá API kľúč ani webhook.
                  </td>
                </tr>
              )}
              {riadky.map((r) => (
                <tr key={r.organizer_id} className="border-b last:border-0">
                  <td className="p-3 font-medium">{r.organizator}</td>
                  <td className="p-3 text-right tabular-nums">{r.aktivne_kluce}</td>
                  <td className="p-3 text-right tabular-nums text-muted-foreground">
                    {r.zrusene_kluce}
                  </td>
                  <td className="p-3">{kedy(r.posledne_pouzitie)}</td>
                  <td className="p-3 text-right tabular-nums">
                    {r.webhooky}
                    {r.webhooky_s_chybou > 0 && (
                      <Badge variant="destructive" className="ml-2">
                        {r.webhooky_s_chybou} s chybou
                      </Badge>
                    )}
                  </td>
                  <td className="p-3 text-right">
                    <button
                      type="button"
                      className="text-xs text-primary underline"
                      onClick={() => setOrg(r.organizer_id)}
                    >
                      Spravovať
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      </section>

      <section className="space-y-3">
        <h2 className="font-display text-lg font-semibold">Spravovať za organizátora</h2>
        <div className="max-w-md">
          <Select value={org} onValueChange={setOrg}>
            <SelectTrigger aria-label="Organizátor">
              <SelectValue placeholder="Vyberte organizátora" />
            </SelectTrigger>
            <SelectContent>
              {(organizatori.data ?? []).map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.company_name || o.full_name || o.email}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {org ? (
          <ApiSprava key={org} organizerId={org} />
        ) : (
          <p className="text-sm text-muted-foreground">
            Po výbere organizátora tu vytvoríte alebo zrušíte jeho kľúče a webhooky a uvidíte
            dokumentáciu API.
          </p>
        )}
      </section>
    </div>
  );
}

// Žiadosti o whitelabel z verejnej stránky /whitelabel — prehľad a vybavovanie.
import { Link, createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Building2, Palette } from "lucide-react";
import { toast } from "sonner";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  STAVY_ZIADOSTI,
  upravWhitelabel,
  zoznamWhitelabel,
  type StavZiadosti,
} from "@/lib/whitelabel.functions";

export const Route = createFileRoute("/admin/whitelabel")({
  head: () => ({ meta: [{ title: "Žiadosti o whitelabel · Admin" }] }),
  component: WhitelabelAdmin,
});

const NAZOV_STAVU: Record<StavZiadosti, string> = {
  nova: "Nová",
  kontaktovana: "Kontaktovaná",
  v_rieseni: "V riešení",
  prijata: "Prijatá",
  zamietnuta: "Zamietnutá",
};

const kedy = (d: string) => new Date(d).toLocaleString("sk-SK");

function WhitelabelAdmin() {
  const qc = useQueryClient();
  const nacitaj = useServerFn(zoznamWhitelabel);
  const uloz = useServerFn(upravWhitelabel);
  const q = useQuery({ queryKey: ["whitelabel-ziadosti"], queryFn: () => nacitaj() });
  const [filter, setFilter] = useState<"vsetky" | StavZiadosti>("vsetky");
  const [hladaj, setHladaj] = useState("");
  const [otvorena, setOtvorena] = useState<string | null>(null);
  const [stav, setStav] = useState<StavZiadosti>("nova");
  const [poznamka, setPoznamka] = useState("");

  const zoznam = useMemo(() => {
    const h = hladaj.trim().toLowerCase();
    return (q.data ?? []).filter(
      (z) =>
        (filter === "vsetky" || z.stav === filter) &&
        (!h ||
          [z.firma, z.kontakt_meno, z.email, z.pozadovana_domena, z.ico]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(h))),
    );
  }, [q.data, filter, hladaj]);

  const pocet = (s: StavZiadosti) => (q.data ?? []).filter((z) => z.stav === s).length;

  const m = useMutation({
    mutationFn: (id: string) => uloz({ data: { id, stav, admin_poznamka: poznamka } }),
    onSuccess: () => {
      toast.success("Uložené.");
      setOtvorena(null);
      qc.invalidateQueries({ queryKey: ["whitelabel-ziadosti"] });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Nepodarilo sa uložiť."),
  });

  return (
    <div className="space-y-6 p-6">
      <div>
        <h1 className="flex items-center gap-2 font-display text-2xl font-semibold">
          <Palette className="size-6" /> Žiadosti o whitelabel
        </h1>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Organizácie, ktoré chcú predávať vstupenky pod vlastnou značkou a doménou, posielajú
          žiadosť z verejnej stránky eticketo.eu/whitelabel. Tu ich vybavujete a zapisujete si stav
          a poznámky.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="sm"
          variant={filter === "vsetky" ? "default" : "outline"}
          onClick={() => setFilter("vsetky")}
        >
          Všetky ({q.data?.length ?? 0})
        </Button>
        {STAVY_ZIADOSTI.map((s) => (
          <Button
            key={s}
            size="sm"
            variant={filter === s ? "default" : "outline"}
            onClick={() => setFilter(s)}
          >
            {NAZOV_STAVU[s]} ({pocet(s)})
          </Button>
        ))}
        <Input
          className="ml-auto max-w-xs"
          placeholder="Hľadať firmu, meno, e-mail, doménu…"
          value={hladaj}
          onChange={(e) => setHladaj(e.target.value)}
        />
      </div>

      {q.isLoading && <p className="text-sm text-muted-foreground">Načítavam…</p>}
      {!q.isLoading && zoznam.length === 0 && (
        <Card className="p-8 text-center text-sm text-muted-foreground">
          Žiadne žiadosti{filter !== "vsetky" ? " v tomto stave" : ""}.
        </Card>
      )}

      <div className="space-y-3">
        {zoznam.map((z) => (
          <Card key={z.id} className="space-y-3 p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="font-semibold">
                  {z.firma}
                  {z.ico && <span className="ml-2 text-xs text-muted-foreground">IČO {z.ico}</span>}
                </div>
                <div className="text-sm text-muted-foreground">
                  {z.kontakt_meno} · <a href={`mailto:${z.email}`}>{z.email}</a>
                  {z.telefon && <> · {z.telefon}</>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={z.stav === "nova" ? "default" : "secondary"}>
                  {NAZOV_STAVU[z.stav as StavZiadosti] ?? z.stav}
                </Badge>
                <span className="text-xs text-muted-foreground">{kedy(z.created_at)}</span>
              </div>
            </div>
            <dl className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
              {z.typ_organizacie && (
                <div>
                  <dt className="inline text-muted-foreground">Typ: </dt>
                  <dd className="inline">{z.typ_organizacie}</dd>
                </div>
              )}
              {z.pozadovana_domena && (
                <div>
                  <dt className="inline text-muted-foreground">Doména: </dt>
                  <dd className="inline">{z.pozadovana_domena}</dd>
                </div>
              )}
              {z.web && (
                <div>
                  <dt className="inline text-muted-foreground">Web: </dt>
                  <dd className="inline break-all">{z.web}</dd>
                </div>
              )}
              {(z.podujatia_rocne != null || z.vstupenky_rocne != null) && (
                <div>
                  <dt className="inline text-muted-foreground">Ročne: </dt>
                  <dd className="inline">
                    {z.podujatia_rocne ?? "?"} podujatí, {z.vstupenky_rocne ?? "?"} vstupeniek
                  </dd>
                </div>
              )}
            </dl>
            {z.poznamka && (
              <p className="whitespace-pre-wrap rounded bg-muted/50 p-3 text-sm">{z.poznamka}</p>
            )}
            {z.admin_poznamka && otvorena !== z.id && (
              <p className="text-xs text-muted-foreground">
                Interná poznámka: <span className="whitespace-pre-wrap">{z.admin_poznamka}</span>
              </p>
            )}
            {otvorena === z.id ? (
              <div className="space-y-2 border-t pt-3">
                <Select value={stav} onValueChange={(v) => setStav(v as StavZiadosti)}>
                  <SelectTrigger className="max-w-xs" aria-label="Stav">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {STAVY_ZIADOSTI.map((s) => (
                      <SelectItem key={s} value={s}>
                        {NAZOV_STAVU[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Textarea
                  rows={3}
                  placeholder="Interná poznámka (žiadateľ ju nevidí)"
                  value={poznamka}
                  onChange={(e) => setPoznamka(e.target.value)}
                />
                <div className="flex gap-2">
                  <Button size="sm" onClick={() => m.mutate(z.id)} disabled={m.isPending}>
                    Uložiť
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setOtvorena(null)}>
                    Zrušiť
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setOtvorena(z.id);
                    setStav(z.stav as StavZiadosti);
                    setPoznamka(z.admin_poznamka ?? "");
                  }}
                >
                  Vybaviť
                </Button>
                {z.stav !== "zamietnuta" && (
                  <Button size="sm" variant="outline" asChild>
                    <Link
                      to="/admin/whitelabel/tenanti"
                      search={{
                        ziadost: z.id,
                        nazov: z.firma,
                        domena: z.pozadovana_domena ?? undefined,
                      }}
                    >
                      <Building2 className="mr-1 size-4" /> Založiť tenanta
                    </Link>
                  </Button>
                )}
              </div>
            )}
          </Card>
        ))}
      </div>
    </div>
  );
}

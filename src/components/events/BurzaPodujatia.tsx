// Burza vstupeniek na stránke podujatia: vstupenky, ktoré ponúkli iní
// kupujúci, za nominálnu cenu. Nákup rezervuje ponuku na 15 minút, založí
// objednávku a presmeruje na platobnú bránu rovnako ako bežný nákup.
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Repeat } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { burzaPodujatia, kupitZBurzy } from "@/lib/burza.functions";
import { startPaymentForOrder } from "@/lib/payments.functions";
import { formatCena } from "@/lib/meny";

const den = (d: string, c: string | null) =>
  `${new Date(`${d}T00:00:00`).toLocaleDateString("sk-SK")}${c ? ` ${c.slice(0, 5)}` : ""}`;

export function BurzaPodujatia({ eventId }: { eventId: string }) {
  const fetch = useServerFn(burzaPodujatia);
  const q = useQuery({
    queryKey: ["burza", eventId],
    queryFn: () => fetch({ data: { event_id: eventId } }),
    staleTime: 30_000,
  });
  const kup = useServerFn(kupitZBurzy);
  const plat = useServerFn(startPaymentForOrder);
  const [vybrana, setVybrana] = useState<string | null>(null);
  const [f, setF] = useState({ first_name: "", last_name: "", email: "", phone: "" });
  const [suhlas, setSuhlas] = useState(false);
  const [pracujem, setPracujem] = useState(false);

  const ponuky = q.data ?? [];
  if (ponuky.length === 0) return null;
  const p = ponuky.find((x) => x.id === vybrana);

  const odosli = async () => {
    if (!p) return;
    setPracujem(true);
    try {
      const o = await kup({
        data: {
          ponuka_id: p.id,
          customer: { ...f, phone: f.phone || undefined },
          terms: true,
        },
      });
      const { payment_url } = await plat({ data: { order_id: o.order_id } });
      window.location.href = payment_url;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Nákup sa nepodaril.");
      setPracujem(false);
      q.refetch();
    }
  };

  return (
    <Card id="burza" className="scroll-mt-24 space-y-3 p-5">
      <div>
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
          <Repeat className="size-5" /> Burza vstupeniek
        </h2>
        <p className="text-sm text-muted-foreground">
          Vstupenky od iných kupujúcich za pôvodnú cenu. Po zaplatení dostanete novú vstupenku s
          vlastným QR kódom, pôvodná prestane platiť.
        </p>
      </div>
      <ul className="divide-y">
        {ponuky.map((x) => (
          <li key={x.id} className="flex flex-wrap items-center justify-between gap-3 py-2 text-sm">
            <div>
              <div className="font-medium">{x.label}</div>
              <div className="text-xs text-muted-foreground">{den(x.datum, x.cas)}</div>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-semibold tabular-nums">{formatCena(x.cena, x.mena)}</span>
              <Button size="sm" onClick={() => setVybrana(x.id)}>
                Kúpiť
              </Button>
            </div>
          </li>
        ))}
      </ul>

      <Dialog open={!!p} onOpenChange={(o) => !o && !pracujem && setVybrana(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Kúpiť z burzy</DialogTitle>
            <DialogDescription>
              {p && `${p.label} · ${den(p.datum, p.cas)} · ${formatCena(p.cena, p.mena)}`}.
              Vstupenku vám podržíme 15 minút.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="bz-meno">Meno</Label>
              <Input
                id="bz-meno"
                value={f.first_name}
                onChange={(e) => setF({ ...f, first_name: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="bz-priezvisko">Priezvisko</Label>
              <Input
                id="bz-priezvisko"
                value={f.last_name}
                onChange={(e) => setF({ ...f, last_name: e.target.value })}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="bz-email">E-mail (pošleme naň vstupenku)</Label>
              <Input
                id="bz-email"
                type="email"
                value={f.email}
                onChange={(e) => setF({ ...f, email: e.target.value })}
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="bz-tel">Telefón (nepovinné)</Label>
              <Input
                id="bz-tel"
                value={f.phone}
                onChange={(e) => setF({ ...f, phone: e.target.value })}
              />
            </div>
            <label className="flex items-start gap-2 text-sm sm:col-span-2">
              <Checkbox checked={suhlas} onCheckedChange={(v) => setSuhlas(v === true)} />
              <span>
                Súhlasím s{" "}
                <a
                  className="underline"
                  href="/p/obchodne-podmienky"
                  target="_blank"
                  rel="noreferrer"
                >
                  obchodnými podmienkami
                </a>
                .
              </span>
            </label>
          </div>
          <DialogFooter>
            <Button
              onClick={odosli}
              disabled={
                pracujem ||
                !suhlas ||
                !f.first_name.trim() ||
                !f.last_name.trim() ||
                !/\S+@\S+\.\S+/.test(f.email)
              }
            >
              {pracujem ? "Presmerúvam na platbu…" : "Zaplatiť"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

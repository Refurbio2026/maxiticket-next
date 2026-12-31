// Sprievodca založením podujatia — krok za krokom pre organizátora, ktorý
// zakladá prvé podujatie. Ukladá cez ten istý `upsertEvent` ako plný formulár
// (EventFormDialog), takže podujatie je potom úplne bežné a dá sa doladiť tam.
// Zámerne pýta len to, bez čoho sa podujatie nedá predávať; zvyšok (galéria,
// DPH, strop na osobu, ceny zón) ostáva v plnom formulári.
import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useNavigate } from "@tanstack/react-router";
import { Check, ChevronLeft, ChevronRight, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useUpsertEvent } from "@/hooks/use-events";
import { listVenues } from "@/lib/venues.functions";
import { listEventCategories } from "@/lib/event-categories.functions";
import { krokyHotove, type SprievodcaStav, type TypVstupenky } from "@/lib/sprievodca-podujatia";

const KROKY = ["Podujatie", "Miesto", "Termín", "Vstupenky", "Kontrola"] as const;

const prazdnyTyp = (): TypVstupenky => ({ name: "", price: "", quantity: "" });

export function SprievodcaPodujatia() {
  const navigate = useNavigate();
  const upsert = useUpsertEvent();
  const fetchVenues = useServerFn(listVenues);
  const fetchCategories = useServerFn(listEventCategories);
  const venues = useQuery({ queryKey: ["venues"], queryFn: () => fetchVenues() });
  const categories = useQuery({
    queryKey: ["event-categories", "active"],
    queryFn: () => fetchCategories({ data: { only_active: true } }),
  });

  const [krok, setKrok] = useState(0);
  const [s, setS] = useState<SprievodcaStav>({
    title: "",
    category: "",
    description: "",
    venue_id: "",
    venue: "",
    city: "",
    address: "",
    event_date: "",
    event_time: "19:00",
    tickets: [{ name: "Vstupné", price: "", quantity: "" }],
  });
  const hotove = useMemo(() => krokyHotove(s), [s]);
  const venue = venues.data?.find((v) => v.id === s.venue_id);

  const uloz = async (zverejnit: boolean) => {
    try {
      const saved = await upsert.mutateAsync({
        title: s.title.trim(),
        category: s.category,
        description: s.description.trim() || null,
        venue_id: s.venue_id || null,
        venue: venue ? venue.name : s.venue.trim(),
        city: venue ? venue.city : s.city.trim(),
        address: venue ? (venue.address ?? null) : s.address.trim() || null,
        event_date: s.event_date,
        event_time: s.event_time,
        status: zverejnit ? "published" : "draft",
        sale_type: "standing",
        venue_layout_id: null,
        base_price: 0,
        vip_price: 0,
        total_tickets: 0,
        media_links: [],
        gallery: [],
        tickets: s.tickets.map((t) => ({
          name: t.name.trim(),
          price: Number(t.price.replace(",", ".")) || 0,
          quantity: Number(t.quantity) || 0,
          sale_from: null,
          sale_to: null,
          discount_pct: null,
          discount_amount: null,
          for_seats: false,
        })),
      });
      toast.success(zverejnit ? "Podujatie je zverejnené." : "Podujatie je uložené ako koncept.");
      navigate({ to: "/organizer/events", search: {} });
      return saved.id;
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Podujatie sa nepodarilo uložiť.");
    }
  };

  const zmenTyp = (i: number, patch: Partial<TypVstupenky>) =>
    setS({ ...s, tickets: s.tickets.map((t, j) => (j === i ? { ...t, ...patch } : t)) });

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-4xl font-bold tracking-tight">Nové podujatie</h1>
        <p className="text-muted-foreground mt-1">
          Päť krokov k podujatiu v predaji. Sálu s miestenkami, galériu a ďalšie nastavenia doplníte
          potom v detaile podujatia.
        </p>
      </div>

      <ol className="flex flex-wrap gap-2" aria-label="Kroky sprievodcu">
        {KROKY.map((nazov, i) => (
          <li key={nazov}>
            <button
              type="button"
              onClick={() => (i <= krok || hotove.slice(0, i).every(Boolean) ? setKrok(i) : null)}
              className={`flex items-center gap-2 rounded-tlacidlo border px-3 py-1.5 text-sm ${
                i === krok
                  ? "border-primary bg-primary/10 font-semibold"
                  : hotove.at(i)
                    ? "border-border"
                    : "border-dashed text-muted-foreground"
              }`}
              aria-current={i === krok ? "step" : undefined}
            >
              <span className="grid size-5 place-items-center rounded-full bg-muted text-xs">
                {hotove.at(i) && i !== krok ? <Check className="size-3" /> : i + 1}
              </span>
              {nazov}
            </button>
          </li>
        ))}
      </ol>

      <Card className="p-6 space-y-5">
        {krok === 0 && (
          <>
            <div className="space-y-2">
              <Label htmlFor="sp-nazov">Názov podujatia</Label>
              <Input
                id="sp-nazov"
                value={s.title}
                onChange={(e) => setS({ ...s, title: e.target.value })}
                placeholder="Napr. Vianočný koncert"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sp-kategoria">Kategória</Label>
              <select
                id="sp-kategoria"
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={s.category}
                onChange={(e) => setS({ ...s, category: e.target.value })}
              >
                <option value="">Vyberte kategóriu</option>
                {(categories.data ?? []).map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="sp-popis">Popis (nepovinné)</Label>
              <Textarea
                id="sp-popis"
                rows={4}
                value={s.description}
                onChange={(e) => setS({ ...s, description: e.target.value })}
                placeholder="Pár viet o podujatí pre kupujúcich"
              />
            </div>
          </>
        )}

        {krok === 1 && (
          <>
            <div className="space-y-2">
              <Label htmlFor="sp-miesto">Miesto konania</Label>
              <select
                id="sp-miesto"
                className="h-10 w-full rounded-md border bg-background px-3 text-sm"
                value={s.venue_id}
                onChange={(e) => setS({ ...s, venue_id: e.target.value })}
              >
                <option value="">Iné miesto (vyplním ručne)</option>
                {(venues.data ?? []).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}, {v.city}
                  </option>
                ))}
              </select>
            </div>
            {!s.venue_id && (
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="sp-venue">Názov miesta</Label>
                  <Input
                    id="sp-venue"
                    value={s.venue}
                    onChange={(e) => setS({ ...s, venue: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="sp-mesto">Mesto</Label>
                  <Input
                    id="sp-mesto"
                    value={s.city}
                    onChange={(e) => setS({ ...s, city: e.target.value })}
                  />
                </div>
                <div className="space-y-2 sm:col-span-2">
                  <Label htmlFor="sp-adresa">Adresa (nepovinné)</Label>
                  <Input
                    id="sp-adresa"
                    value={s.address}
                    onChange={(e) => setS({ ...s, address: e.target.value })}
                  />
                </div>
              </div>
            )}
            {venue?.default_layout_id && (
              <p className="text-sm text-muted-foreground">
                Toto miesto má sálu s miestenkami. Predaj na konkrétne sedadlá zapnete po uložení v
                detaile podujatia (Typ predaja → Mapa sály).
              </p>
            )}
          </>
        )}

        {krok === 2 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="sp-datum">Dátum</Label>
              <Input
                id="sp-datum"
                type="date"
                value={s.event_date}
                onChange={(e) => setS({ ...s, event_date: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sp-cas">Čas začiatku</Label>
              <Input
                id="sp-cas"
                type="time"
                value={s.event_time}
                onChange={(e) => setS({ ...s, event_time: e.target.value })}
              />
            </div>
            <p className="text-sm text-muted-foreground sm:col-span-2">
              Ďalšie termíny (reprízy) pridáte po uložení v časti Termíny.
            </p>
          </div>
        )}

        {krok === 3 && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Každý typ vstupenky má vlastnú cenu a počet kusov. Počet 0 znamená bez obmedzenia.
            </p>
            {s.tickets.map((t, i) => (
              <div key={i} className="grid gap-3 sm:grid-cols-[1fr_120px_120px_auto] items-end">
                <div className="space-y-1">
                  <Label htmlFor={`sp-t-${i}-n`}>Názov</Label>
                  <Input
                    id={`sp-t-${i}-n`}
                    value={t.name}
                    onChange={(e) => zmenTyp(i, { name: e.target.value })}
                    placeholder="Napr. Dospelý"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`sp-t-${i}-p`}>Cena (€)</Label>
                  <Input
                    id={`sp-t-${i}-p`}
                    inputMode="decimal"
                    value={t.price}
                    onChange={(e) => zmenTyp(i, { price: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`sp-t-${i}-q`}>Počet kusov</Label>
                  <Input
                    id={`sp-t-${i}-q`}
                    inputMode="numeric"
                    value={t.quantity}
                    onChange={(e) => zmenTyp(i, { quantity: e.target.value })}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label="Odstrániť typ vstupenky"
                  disabled={s.tickets.length === 1}
                  onClick={() => setS({ ...s, tickets: s.tickets.filter((_, j) => j !== i) })}
                >
                  <Trash2 className="size-4" />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setS({ ...s, tickets: [...s.tickets, prazdnyTyp()] })}
            >
              <Plus className="size-4 mr-1" /> Pridať typ vstupenky
            </Button>
          </div>
        )}

        {krok === 4 && (
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[160px_1fr] text-sm">
            <dt className="text-muted-foreground">Podujatie</dt>
            <dd className="font-medium">{s.title || "—"}</dd>
            <dt className="text-muted-foreground">Kategória</dt>
            <dd>{s.category || "—"}</dd>
            <dt className="text-muted-foreground">Miesto</dt>
            <dd>{venue ? `${venue.name}, ${venue.city}` : `${s.venue}, ${s.city}`}</dd>
            <dt className="text-muted-foreground">Termín</dt>
            <dd>
              {s.event_date} o {s.event_time}
            </dd>
            <dt className="text-muted-foreground">Vstupenky</dt>
            <dd>
              {s.tickets.map((t, i) => (
                <div key={i}>
                  {t.name} — {t.price || "0"} €{Number(t.quantity) > 0 ? `, ${t.quantity} ks` : ""}
                </div>
              ))}
            </dd>
          </dl>
        )}
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          variant="ghost"
          disabled={krok === 0}
          onClick={() => setKrok(krok - 1)}
        >
          <ChevronLeft className="size-4 mr-1" /> Späť
        </Button>
        {krok < KROKY.length - 1 ? (
          <Button type="button" disabled={!hotove.at(krok)} onClick={() => setKrok(krok + 1)}>
            Ďalej <ChevronRight className="size-4 ml-1" />
          </Button>
        ) : (
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              disabled={upsert.isPending || !hotove.slice(0, 4).every(Boolean)}
              onClick={() => uloz(false)}
            >
              Uložiť ako koncept
            </Button>
            <Button
              type="button"
              className="bg-gradient-flame text-primary-foreground"
              disabled={upsert.isPending || !hotove.slice(0, 4).every(Boolean)}
              onClick={() => uloz(true)}
            >
              Zverejniť a spustiť predaj
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

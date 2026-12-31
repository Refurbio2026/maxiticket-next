// Paraguay — informačná stránka pre paraguajský trh (eticketo.com/paraguay).
//
// Rovnaký princíp ako /austria: len verejné údaje (názov, mesto, departamento,
// druh prevádzky, kapacita z verejného zdroja) a odkaz na vlastný program
// prevádzky. Programy, texty ani obrázky sa nepreberajú a eTicketo pre tieto
// prevádzky nepredáva, kým s nimi nezačne spolupracovať. Text je po španielsky.
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { PageShell } from "@/components/site/PageShell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ExternalLink, MapPin, Users } from "lucide-react";
import prevadzky from "@/content/paraguaj-prevadzky.json";

type Prevadzka = {
  n: string;
  k: string;
  b: string;
  m: string;
  c: number | null;
  l: string;
  lp: boolean;
};
const PREVADZKY = prevadzky as Prevadzka[];

const DRUHY: Record<string, string> = {
  Divadlo: "Teatro",
  "Kultúrne centrum": "Centro cultural",
  "Koncertná sála": "Sala de conciertos",
  "Sála/eventová hala": "Salón y espacio de eventos",
  Festival: "Festival",
  "Producent/organizátor": "Productora",
  "Orchester/súbor": "Orquesta y elenco",
  Múzeum: "Museo",
  Kino: "Cine",
  "Univerzitná aula": "Auditorio universitario",
  "Futbalový klub": "Club de fútbol",
  Štadión: "Estadio",
  "Športová hala": "Estadio cubierto",
  Basketbal: "Básquetbol",
  Volejbal: "Vóleibol",
  Rugby: "Rugby",
  Futsal: "Futsal",
  Hádzaná: "Handball",
  Motošport: "Automovilismo",
  Dostihy: "Hipódromo",
  "Bojové športy": "Deportes de combate",
  "Bežecké podujatie": "Carrera",
  "Športový zväz": "Federación deportiva",
  "Tenis/padel": "Tenis y pádel",
  Iné: "Otros",
};
const PORADIE_DRUHOV = Object.keys(DRUHY);
const KULTURA = new Set(PORADIE_DRUHOV.slice(0, 10));
const KRAJINY = (() => {
  const c: Record<string, number> = {};
  for (const p of PREVADZKY) c[p.b] = (c[p.b] ?? 0) + 1;
  return Object.keys(c).sort((x, y) => c[y] - c[x] || x.localeCompare(y, "es"));
})();

export const Route = createFileRoute("/paraguay")({
  head: () => ({
    meta: [
      { title: "Teatros, centros culturales y estadios en Paraguay · eTicketo" },
      {
        name: "description",
        content: `${PREVADZKY.length} teatros, centros culturales, salas, festivales, estadios y clubes de Paraguay, con enlace a la programación de cada uno.`,
      },
      {
        property: "og:title",
        content: "Teatros, centros culturales y estadios en Paraguay · eTicketo",
      },
      { property: "og:url", content: "https://eticketo.com/paraguay" },
    ],
    links: [{ rel: "canonical", href: "https://eticketo.com/paraguay" }],
  }),
  component: ParaguayPage,
});

function Filter({
  aktivne,
  onClick,
  children,
}: {
  aktivne: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={aktivne}
      className={`rounded-tlacidlo border px-3 py-1 text-sm ${aktivne ? "bg-primary text-primary-foreground border-primary" : "hover:bg-muted"}`}
    >
      {children}
    </button>
  );
}

function ParaguayPage() {
  const [krajina, setKrajina] = useState("");
  const [oblast, setOblast] = useState<"" | "kultura" | "sport">("");
  const [druh, setDruh] = useState("");
  const [hladaj, setHladaj] = useState("");

  const vOblasti = (p: Prevadzka) =>
    !oblast || (oblast === "kultura" ? KULTURA.has(p.k) : !KULTURA.has(p.k));

  const poctyKrajin = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of PREVADZKY) c[p.b] = (c[p.b] ?? 0) + 1;
    return c;
  }, []);
  const poctyDruhov = useMemo(() => {
    const c: Record<string, number> = {};
    for (const p of PREVADZKY) if (vOblasti(p)) c[p.k] = (c[p.k] ?? 0) + 1;
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oblast]);

  const vybrane = useMemo(() => {
    const q = hladaj.trim().toLowerCase();
    return PREVADZKY.filter(
      (p) =>
        (!krajina || p.b === krajina) &&
        vOblasti(p) &&
        (!druh || p.k === druh) &&
        (!q || p.n.toLowerCase().includes(q) || p.m.toLowerCase().includes(q)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [krajina, oblast, druh, hladaj]);

  return (
    <PageShell
      eyebrow="Paraguay"
      title="Teatros, centros culturales, salas y estadios"
      description={`${PREVADZKY.length} espacios, festivales, productoras y clubes de todo el país. Por ahora, la programación y las entradas están en el sitio de cada uno; la venta a través de eTicketo se irá sumando espacio por espacio.`}
    >
      <div className="flex flex-col gap-3 mb-6">
        <Input
          value={hladaj}
          onChange={(e) => setHladaj(e.target.value)}
          placeholder="Buscar por nombre o ciudad"
          aria-label="Buscar por nombre o ciudad"
          className="md:max-w-xs"
        />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Cultura o deporte">
          <Filter
            aktivne={!oblast}
            onClick={() => {
              setOblast("");
              setDruh("");
            }}
          >
            Todo
          </Filter>
          <Filter
            aktivne={oblast === "kultura"}
            onClick={() => {
              setOblast("kultura");
              setDruh("");
            }}
          >
            Cultura
          </Filter>
          <Filter
            aktivne={oblast === "sport"}
            onClick={() => {
              setOblast("sport");
              setDruh("");
            }}
          >
            Deporte
          </Filter>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Tipo">
          {PORADIE_DRUHOV.filter((d) => poctyDruhov[d]).map((d) => (
            <Filter key={d} aktivne={druh === d} onClick={() => setDruh(druh === d ? "" : d)}>
              {DRUHY[d]} ({poctyDruhov[d]})
            </Filter>
          ))}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Departamento">
          <Filter aktivne={!krajina} onClick={() => setKrajina("")}>
            Todos los departamentos ({PREVADZKY.length})
          </Filter>
          {KRAJINY.map((k) => (
            <Filter key={k} aktivne={krajina === k} onClick={() => setKrajina(k)}>
              {k} ({poctyKrajin[k]})
            </Filter>
          ))}
        </div>
      </div>

      {vybrane.length === 0 ? (
        <p className="text-muted-foreground">No se encontraron resultados.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {vybrane.map((p) => (
            <li key={`${p.b}-${p.n}`}>
              <Card className="h-full p-5 flex flex-col gap-3">
                <div>
                  <div className="text-xs uppercase tracking-wide text-muted-foreground">
                    {DRUHY[p.k] ?? p.k}
                  </div>
                  <h2 className="font-semibold leading-snug">{p.n}</h2>
                </div>
                <div className="text-sm text-muted-foreground flex flex-col gap-1">
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 shrink-0" aria-hidden />
                    {p.m}, {p.b}
                  </span>
                  {p.c ? (
                    <span className="flex items-center gap-1.5">
                      <Users className="h-4 w-4 shrink-0" aria-hidden />
                      hasta {p.c.toLocaleString("es-PY")} personas
                    </span>
                  ) : null}
                </div>
                <a
                  href={p.l}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="mt-auto inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                >
                  {p.lp ? "Programación 2027 en su sitio" : "Más información"}
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-10 text-sm text-muted-foreground max-w-3xl">
        eTicketo no vende entradas para estos espacios, festivales ni clubes. Solo mostramos datos
        públicos (nombre, ciudad, departamento y, cuando se conoce, la capacidad) con un enlace a su
        sitio, donde rigen su programación, precios y condiciones actuales. ¿Quiere vender a través
        de eTicketo o corregir un dato? Escríbanos a{" "}
        <a className="underline" href="mailto:podpora@eticketo.eu">
          podpora@eticketo.eu
        </a>
        .
      </p>
    </PageShell>
  );
}

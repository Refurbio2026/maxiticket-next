// Österreich — informačná stránka pre rakúsky trh (eticketo.com/austria).
//
// Rovnaký princíp ako /australia: len verejné údaje (názov, mesto, spolková
// krajina, druh prevádzky, kapacita štadióna z verejného zdroja) a odkaz na
// vlastný program prevádzky. Programy, texty ani obrázky sa nepreberajú a
// eTicketo pre tieto prevádzky nepredáva, kým s nimi nezačne spolupracovať.
// Text je v rakúskej nemčine, publikum je rakúske.
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { PageShell } from "@/components/site/PageShell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ExternalLink, MapPin, Users } from "lucide-react";
import prevadzky from "@/content/rakusko-prevadzky.json";

type Prevadzka = {
  n: string;
  k: string;
  b: string;
  m: string;
  c: number | null;
  w: string;
  p: string;
};
const PREVADZKY = prevadzky as Prevadzka[];

const DRUHY: Record<string, string> = {
  Divadlo: "Theater",
  "Opera a koncertná sála": "Oper & Konzerthaus",
  "Kultúrne centrum": "Kulturzentrum",
  "Klub a hudobný priestor": "Club & Musiklokal",
  Festival: "Festival",
  Futbal: "Fußball",
  Hokej: "Eishockey",
  Hádzaná: "Handball",
  Basketbal: "Basketball",
  Volejbal: "Volleyball",
  "Aréna a štadión": "Arena & Stadion",
};
const PORADIE_DRUHOV = Object.keys(DRUHY);
const KULTURA = new Set([
  "Divadlo",
  "Opera a koncertná sála",
  "Kultúrne centrum",
  "Klub a hudobný priestor",
  "Festival",
]);
const KRAJINY = [
  "Wien",
  "Niederösterreich",
  "Oberösterreich",
  "Steiermark",
  "Tirol",
  "Salzburg",
  "Kärnten",
  "Vorarlberg",
  "Burgenland",
];

export const Route = createFileRoute("/austria")({
  head: () => ({
    meta: [
      { title: "Theater, Kulturzentren und Sportstätten in Österreich · eTicketo" },
      {
        name: "description",
        content: `${PREVADZKY.length} Theater, Konzerthäuser, Kulturzentren, Festivals und Sportvereine in ganz Österreich – mit Link zum Spielplan und Kartenverkauf jedes Hauses.`,
      },
      {
        property: "og:title",
        content: "Theater, Kulturzentren und Sportstätten in Österreich · eTicketo",
      },
      { property: "og:url", content: "https://eticketo.com/austria" },
    ],
    links: [{ rel: "canonical", href: "https://eticketo.com/austria" }],
  }),
  component: AustriaPage,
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

function AustriaPage() {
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
      eyebrow="Österreich"
      title="Theater, Kulturzentren und Sportstätten"
      description={`${PREVADZKY.length} Häuser und Vereine in allen neun Bundesländern. Spielplan und Karten gibt es vorerst auf der Website des jeweiligen Hauses – der Verkauf über eTicketo kommt Haus für Haus dazu.`}
    >
      <div className="flex flex-col gap-3 mb-6">
        <Input
          value={hladaj}
          onChange={(e) => setHladaj(e.target.value)}
          placeholder="Nach Haus, Verein oder Ort suchen"
          aria-label="Nach Haus, Verein oder Ort suchen"
          className="md:max-w-xs"
        />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Kultur oder Sport">
          <Filter
            aktivne={!oblast}
            onClick={() => {
              setOblast("");
              setDruh("");
            }}
          >
            Alles
          </Filter>
          <Filter
            aktivne={oblast === "kultura"}
            onClick={() => {
              setOblast("kultura");
              setDruh("");
            }}
          >
            Kultur
          </Filter>
          <Filter
            aktivne={oblast === "sport"}
            onClick={() => {
              setOblast("sport");
              setDruh("");
            }}
          >
            Sport
          </Filter>
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Art">
          {PORADIE_DRUHOV.filter((d) => poctyDruhov[d]).map((d) => (
            <Filter key={d} aktivne={druh === d} onClick={() => setDruh(druh === d ? "" : d)}>
              {DRUHY[d]} ({poctyDruhov[d]})
            </Filter>
          ))}
        </div>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Bundesland">
          <Filter aktivne={!krajina} onClick={() => setKrajina("")}>
            Alle Bundesländer ({PREVADZKY.length})
          </Filter>
          {KRAJINY.filter((k) => poctyKrajin[k]).map((k) => (
            <Filter key={k} aktivne={krajina === k} onClick={() => setKrajina(k)}>
              {k} ({poctyKrajin[k]})
            </Filter>
          ))}
        </div>
      </div>

      {vybrane.length === 0 ? (
        <p className="text-muted-foreground">Keine Einträge gefunden.</p>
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
                      bis zu {p.c.toLocaleString("de-AT")} Plätze
                    </span>
                  ) : null}
                </div>
                <a
                  href={p.p}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="mt-auto inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                >
                  Spielplan und Karten 2027 auf der Website
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                </a>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-10 text-sm text-muted-foreground max-w-3xl">
        eTicketo ist nicht Verkäufer für diese Häuser und Vereine. Angezeigt werden nur öffentliche
        Angaben (Name, Ort, Bundesland und bei Stadien das Fassungsvermögen) mit Link zur Website
        des Hauses, wo dessen aktueller Spielplan, Preise und Bedingungen gelten. Sie möchten über
        eTicketo verkaufen oder einen Eintrag korrigieren? Schreiben Sie uns an{" "}
        <a className="underline" href="mailto:podpora@eticketo.eu">
          podpora@eticketo.eu
        </a>
        .
      </p>
    </PageShell>
  );
}

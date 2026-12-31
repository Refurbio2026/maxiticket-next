// Australian venues — informačná stránka pre austrálsky trh (ET-158).
//
// Len verejné údaje: názov, mesto, štát, kapacita najväčšej sály a odkaz na
// vlastný web divadla. Programy, texty ani obrázky cudzích divadiel sa
// zámerne nepreberajú (autorské práva, podmienky webov, a podujatie bez
// nákupu na eTickete by pôsobilo, že ho predávame). Predaj konkrétneho
// divadla pribudne, až keď s ním začneme spolupracovať.
// Text je v austrálskej angličtine, publikum je austrálske.
import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { PageShell } from "@/components/site/PageShell";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { ExternalLink, MapPin, Users } from "lucide-react";
import divadla from "@/content/australia-divadla.json";

type Divadlo = { n: string; m: string; s: string; k: number | null; w: string };
const DIVADLA = divadla as Divadlo[];

const STATY: Record<string, string> = {
  NSW: "New South Wales",
  VIC: "Victoria",
  QLD: "Queensland",
  WA: "Western Australia",
  SA: "South Australia",
  TAS: "Tasmania",
  ACT: "Australian Capital Territory",
  NT: "Northern Territory",
};
const PORADIE = ["NSW", "VIC", "QLD", "WA", "SA", "TAS", "ACT", "NT"];

export const Route = createFileRoute("/australia")({
  head: () => ({
    meta: [
      { title: "Theatres and performing arts centres in Australia · eTicketo" },
      {
        name: "description",
        content:
          "A guide to 220 theatres and performing arts centres across Australia, with a link to each venue's own program and box office.",
      },
      {
        property: "og:title",
        content: "Theatres and performing arts centres in Australia · eTicketo",
      },
      { property: "og:url", content: "https://eticketo.com/australia" },
    ],
    // Hlavná adresa pre Austráliu je eticketo.com (ET-159); kópia na eticketo.eu
    // odkazuje na ňu, aby Google nevidel dve rovnaké stránky.
    links: [{ rel: "canonical", href: "https://eticketo.com/australia" }],
  }),
  component: AustraliaPage,
});

function AustraliaPage() {
  const [stat, setStat] = useState<string>("");
  const [hladaj, setHladaj] = useState("");
  const pocty = useMemo(() => {
    const p: Record<string, number> = {};
    for (const d of DIVADLA) p[d.s] = (p[d.s] ?? 0) + 1;
    return p;
  }, []);
  const vybrane = useMemo(() => {
    const q = hladaj.trim().toLowerCase();
    return DIVADLA.filter(
      (d) =>
        (!stat || d.s === stat) &&
        (!q || d.n.toLowerCase().includes(q) || d.m.toLowerCase().includes(q)),
    );
  }, [stat, hladaj]);

  return (
    <PageShell
      eyebrow="Australia"
      title="Theatres and performing arts centres"
      description={`${DIVADLA.length} venues across every state and territory. Program and tickets are on each venue's own website for now — online sales through eTicketo will follow venue by venue.`}
    >
      <div className="flex flex-col gap-3 md:flex-row md:items-center mb-6">
        <Input
          value={hladaj}
          onChange={(e) => setHladaj(e.target.value)}
          placeholder="Search by venue or town"
          aria-label="Search by venue or town"
          className="md:max-w-xs"
        />
        <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by state">
          <button
            type="button"
            onClick={() => setStat("")}
            aria-pressed={!stat}
            className={`rounded-tlacidlo border px-3 py-1 text-sm ${!stat ? "bg-primary text-primary-foreground border-primary" : "hover:bg-muted"}`}
          >
            All ({DIVADLA.length})
          </button>
          {PORADIE.filter((s) => pocty[s]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setStat(s)}
              aria-pressed={stat === s}
              title={STATY[s]}
              className={`rounded-tlacidlo border px-3 py-1 text-sm ${stat === s ? "bg-primary text-primary-foreground border-primary" : "hover:bg-muted"}`}
            >
              {s} ({pocty[s]})
            </button>
          ))}
        </div>
      </div>

      {vybrane.length === 0 ? (
        <p className="text-muted-foreground">No venues match your search.</p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {vybrane.map((d) => (
            <li key={`${d.s}-${d.n}`}>
              <Card className="h-full p-5 flex flex-col gap-3">
                <h2 className="font-semibold leading-snug">{d.n}</h2>
                <div className="text-sm text-muted-foreground flex flex-col gap-1">
                  <span className="flex items-center gap-1.5">
                    <MapPin className="h-4 w-4 shrink-0" aria-hidden />
                    {d.m}, {STATY[d.s] ?? d.s}
                  </span>
                  {d.k ? (
                    <span className="flex items-center gap-1.5">
                      <Users className="h-4 w-4 shrink-0" aria-hidden />
                      up to {d.k.toLocaleString("en-AU")} seats
                    </span>
                  ) : null}
                </div>
                {d.w ? (
                  <a
                    href={d.w}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className="mt-auto inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline"
                  >
                    Program and tickets on the venue's website
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                  </a>
                ) : null}
              </Card>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-10 text-sm text-muted-foreground max-w-3xl">
        eTicketo is not the seller for these venues. Listings show only public information (venue
        name, town and seating capacity) and link to each venue's own website, where its current
        program, prices and booking terms apply. Are you a venue and want to sell through eTicketo,
        or correct a listing? Write to us at{" "}
        <a className="underline" href="mailto:podpora@eticketo.eu">
          podpora@eticketo.eu
        </a>
        .
      </p>
    </PageShell>
  );
}

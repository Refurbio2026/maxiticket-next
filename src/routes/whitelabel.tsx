// Žiadosť o whitelabel — predaj vstupeniek pod vlastnou značkou a doménou.
// Statický obsah je v HTML zo servera; formulár ide cez poziadajWhitelabel.
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2 } from "lucide-react";
import { PageShell } from "@/components/site/PageShell";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { poziadajWhitelabel, SUHLAS_WHITELABEL } from "@/lib/whitelabel.functions";

const POPIS =
  "Predávajte vstupenky pod vlastnou značkou a na vlastnej doméne s technológiou eTicketo: web, pokladňa, skener, vstupenky aj API.";

export const Route = createFileRoute("/whitelabel")({
  head: () => ({
    meta: [
      { title: "Whitelabel predaj vstupeniek · eticketo.eu" },
      { name: "description", content: POPIS },
      { property: "og:title", content: "Whitelabel predaj vstupeniek · eticketo.eu" },
      { property: "og:description", content: POPIS },
    ],
    links: [{ rel: "canonical", href: "https://eticketo.eu/whitelabel" }],
  }),
  component: WhitelabelStranka,
});

const CO_ZISKATE = [
  ["Vlastná značka", "Logo, farby a texty na predajnej stránke aj na vstupenkách (PDF aj tlač)."],
  ["Vlastná adresa", "Predaj na vašej subdoméne alebo vlastnej doméne, s certifikátom HTTPS."],
  [
    "Celý predajný systém",
    "Mapy sál s výberom sedadla, cenové vlny, permanentky, kupóny, menné vstupenky.",
  ],
  [
    "Pokladňa a skener",
    "Predaj na mieste, denné a mesačné uzávierky a skener vstupeniek aj offline.",
  ],
  ["Prehľady a výplaty", "Štatistiky predaja, vyúčtovacie protokoly a export do Excelu a PDF."],
  ["API a webhooky", "Napojenie na váš web, CRM alebo účtovníctvo bez osobných údajov kupujúcich."],
] as const;

const POSTUP = [
  ["Pošlete žiadosť", "Vyplníte formulár nižšie. Stačí základ — podrobnosti doladíme spolu."],
  [
    "Konzultácia",
    "Ozveme sa vám, prejdeme vaše podujatia, predajné kanály a to, ako má predaj vyzerať.",
  ],
  [
    "Ponuka",
    "Cenu nastavíme podľa počtu podujatí a vstupeniek. Spolu dohodneme aj platby a fakturáciu.",
  ],
  ["Nastavenie", "Pripravíme značku, doménu, sály, vstupenky a účty pre váš tím a pokladníkov."],
  [
    "Test a spustenie",
    "Predaj si vyskúšate nanečisto, zaškolíme personál a spustíme ostrý predaj.",
  ],
] as const;

const prazdny = {
  firma: "",
  ico: "",
  kontakt_meno: "",
  email: "",
  telefon: "",
  web: "",
  pozadovana_domena: "",
  typ_organizacie: "",
  podujatia_rocne: "",
  vstupenky_rocne: "",
  poznamka: "",
  web2: "",
};

function WhitelabelStranka() {
  const odosli = useServerFn(poziadajWhitelabel);
  const [f, setF] = useState(prazdny);
  const [suhlas, setSuhlas] = useState(false);
  const [stav, setStav] = useState<"" | "odosiela" | "ok">("");
  const [chyba, setChyba] = useState("");
  const pole =
    (k: keyof typeof prazdny) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      setF((s) => ({ ...s, [k]: e.target.value }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setChyba("");
    if (!suhlas) {
      setChyba("Bez súhlasu so spracovaním údajov žiadosť neodošleme.");
      return;
    }
    setStav("odosiela");
    try {
      const r = await odosli({
        data: {
          ...f,
          podujatia_rocne: f.podujatia_rocne === "" ? null : Number(f.podujatia_rocne),
          vstupenky_rocne: f.vstupenky_rocne === "" ? null : Number(f.vstupenky_rocne),
          suhlas: true,
        },
      });
      if (r.ok) setStav("ok");
      else {
        setChyba(r.chyba ?? "Žiadosť sa nepodarilo odoslať.");
        setStav("");
      }
    } catch (err) {
      const sprava = err instanceof Error ? err.message : "";
      setChyba(
        sprava.includes("[") ? "Skontrolujte povinné polia a e-mail." : sprava || "Nepodarilo sa.",
      );
      setStav("");
    }
  }

  return (
    <PageShell eyebrow="Whitelabel" title="Predaj vstupeniek pod vašou značkou" description={POPIS}>
      <div className="space-y-12">
        <section className="space-y-4">
          <h2 className="font-display text-2xl font-semibold">Čo získate</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {CO_ZISKATE.map(([nadpis, text]) => (
              <Card key={nadpis} className="p-5">
                <div className="font-semibold">{nadpis}</div>
                <p className="mt-1 text-sm text-muted-foreground">{text}</p>
              </Card>
            ))}
          </div>
          <p className="text-sm text-muted-foreground">
            Pre koho: mestá a kultúrne strediská, divadlá, festivaly a usporiadatelia, ktorí chcú
            mať predaj vstupeniek na svojom webe a pod svojím menom.
          </p>
        </section>

        <section className="space-y-4">
          <h2 className="font-display text-2xl font-semibold">Ako to prebieha</h2>
          <ol className="grid gap-4 md:grid-cols-5">
            {POSTUP.map(([nadpis, text], i) => (
              <li key={nadpis} className="rounded-xl border p-4">
                <div className="text-xs font-semibold text-primary">Krok {i + 1}</div>
                <div className="mt-1 font-semibold">{nadpis}</div>
                <p className="mt-1 text-sm text-muted-foreground">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="ziadost" className="space-y-4">
          <h2 className="font-display text-2xl font-semibold">Žiadosť o whitelabel</h2>
          {stav === "ok" ? (
            <Card className="flex items-start gap-3 border-emerald-500/40 bg-emerald-500/5 p-6">
              <CheckCircle2 className="mt-0.5 size-6 text-emerald-600" />
              <div>
                <div className="font-semibold">Ďakujeme, žiadosť sme prijali.</div>
                <p className="text-sm text-muted-foreground">
                  Ozveme sa vám na zadaný e-mail. Otázky medzitým posielajte na{" "}
                  <a className="underline" href="mailto:podpora@eticketo.eu">
                    podpora@eticketo.eu
                  </a>
                  .
                </p>
              </div>
            </Card>
          ) : (
            <Card className="p-6">
              <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="wl-firma">Názov organizácie *</Label>
                  <Input id="wl-firma" required value={f.firma} onChange={pole("firma")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wl-ico">IČO</Label>
                  <Input id="wl-ico" value={f.ico} onChange={pole("ico")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wl-meno">Kontaktná osoba *</Label>
                  <Input
                    id="wl-meno"
                    required
                    value={f.kontakt_meno}
                    onChange={pole("kontakt_meno")}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wl-email">E-mail *</Label>
                  <Input
                    id="wl-email"
                    type="email"
                    required
                    value={f.email}
                    onChange={pole("email")}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wl-tel">Telefón</Label>
                  <Input id="wl-tel" value={f.telefon} onChange={pole("telefon")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wl-typ">Typ organizácie</Label>
                  <Input
                    id="wl-typ"
                    placeholder="mesto, kultúrne stredisko, divadlo, festival…"
                    value={f.typ_organizacie}
                    onChange={pole("typ_organizacie")}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wl-web">Váš web</Label>
                  <Input id="wl-web" placeholder="https://" value={f.web} onChange={pole("web")} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wl-dom">Požadovaná doména</Label>
                  <Input
                    id="wl-dom"
                    placeholder="napr. vstupenky.vasemesto.sk"
                    value={f.pozadovana_domena}
                    onChange={pole("pozadovana_domena")}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wl-pod">Podujatí ročne (odhad)</Label>
                  <Input
                    id="wl-pod"
                    type="number"
                    min={0}
                    value={f.podujatia_rocne}
                    onChange={pole("podujatia_rocne")}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="wl-vst">Vstupeniek ročne (odhad)</Label>
                  <Input
                    id="wl-vst"
                    type="number"
                    min={0}
                    value={f.vstupenky_rocne}
                    onChange={pole("vstupenky_rocne")}
                  />
                </div>
                <div className="space-y-1.5 sm:col-span-2">
                  <Label htmlFor="wl-pozn">Čo potrebujete</Label>
                  <Textarea
                    id="wl-pozn"
                    rows={4}
                    placeholder="Aké podujatia robíte, kde predávate dnes, čo vám chýba…"
                    value={f.poznamka}
                    onChange={pole("poznamka")}
                  />
                </div>
                <input
                  type="text"
                  name="web2"
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  className="hidden"
                  value={f.web2}
                  onChange={pole("web2")}
                />
                <label className="flex items-start gap-2 text-sm sm:col-span-2">
                  <Checkbox
                    checked={suhlas}
                    onCheckedChange={(v) => setSuhlas(v === true)}
                    className="mt-0.5"
                  />
                  <span>
                    {SUHLAS_WHITELABEL} Viac v{" "}
                    <Link
                      to="/p/$slug"
                      params={{ slug: "ochrana-osobnych-udajov" }}
                      className="underline"
                    >
                      ochrane osobných údajov
                    </Link>
                    .
                  </span>
                </label>
                {chyba && <p className="text-sm text-destructive sm:col-span-2">{chyba}</p>}
                <div className="sm:col-span-2">
                  <Button type="submit" disabled={stav === "odosiela"}>
                    {stav === "odosiela" ? "Odosielam…" : "Odoslať žiadosť"}
                  </Button>
                </div>
              </form>
            </Card>
          )}
        </section>
      </div>
    </PageShell>
  );
}

# Product Marketing Context — eTicketo (eticketo.eu)

**Document version:** v1
**Last updated:** 2026-12-22

> Návrh v1 zostavený z repozitára a databázy (22. 12. 2026). Čo sa z kódu nedá overiť,
> je označené **[DOPLNIŤ]** — nevymýšľa sa. Údaje z DB sú k 22. 12. 2026.

## Product Overview
**One-liner:** Slovenská platforma na predaj vstupeniek — online, na pokladni pri vchode aj s QR check-inom, s vyúčtovaním pre organizátora. *(zdroj: meta description, stránka Spolupráca)*
**What it does:** Organizátor si sám založí podujatie, termíny, cenové kategórie a rozsadenie sály. Zákazník kúpi vstupenku kartou alebo prevodom a QR vstupenku dostane e-mailom hneď po zaplatení. Na mieste organizátor predáva aj z pokladne (vrátane hotovosti), vstupenky overuje skenom v telefóne aj bez signálu a po podujatí dostane vyúčtovací protokol.
**Product category:** predaj vstupeniek / ticketing (zákazník hľadá: „vstupenky“, „lístky na koncert/divadlo“; organizátor: „predaj vstupeniek online“, „vstupenkový systém“)
**Product type:** dvojstranný marketplace (verejný katalóg pre zákazníkov) + SaaS pre organizátorov (predaj, pokladňa, skener, štatistiky, vyúčtovanie)
**Business model:** provízia z predanej vstupenky. Predvolená sadzba v systéme je 10 %, dá sa nastaviť individuálne na organizátora a zvlášť pre online a pokladňu. Verejne sa sadzba od 22. 12. 2026 neuvádza; balíky predplatného sa pripravujú. **[DOPLNIŤ: aktuálny cenník / balíky]**

## Target Audience
**Target companies (organizátori):** z dát — mestské a kultúrne inštitúcie a divadlá v regiónoch SR (Bratislavské bábkové divadlo, Mesto Trenčín, MsKS Šamorín), menší usporiadatelia koncertov a festivalov. 23 schválených organizátorov. **[DOPLNIŤ: ideálny typ a veľkosť organizátora, na ktorý cielite]**
**Decision-makers:** **[DOPLNIŤ]** (napr. riaditeľ kultúrneho strediska, produkcia, ekonomické oddelenie mesta?)
**Primary use case:** predať vstupenky na vlastné podujatia online aj na mieste z jedného systému a dostať vyúčtovanie.
**Jobs to be done:**
- predať vstupenky (aj s miestenkami v sále) bez vlastného e-shopu
- odbaviť ľudí pri vchode rýchlo a bez falšovaných/dvojitých vstupeniek
- mať prehľad predaja a čisté vyúčtovanie po podujatí
**Use cases:**
- divadelné predstavenia s reprízami a sedadlami (najčastejšia kategória: 65 z ~125 zverejnených podujatí)
- koncerty a festivaly (39 + 11)
- mestské kultúrne podujatia, darčekové poukazy
- predaj na vlastnom webe cez widget / vlastnú subdoménu organizátora

**Zákazník (B2C):** návštevníci kultúrnych podujatí na Slovensku; najviac podujatí v Bratislave (33+), Trenčíne (31) a Šamoríne (12). **[DOPLNIŤ: vek, motivácia, odkiaľ prichádzajú]**

## Personas
| Persona | Cares about | Challenge | Value we promise |
|---------|-------------|-----------|------------------|
| Organizátor / produkcia | predaj, obsadenosť, menej práce | zložité nastavenie, viac systémov naraz | podujatie, ceny aj sálu si nastaví sám; predaj online aj na mieste v jednom |
| Pokladník pri vchode | rýchlosť, istota | rady, výpadok internetu, hotovosť | pokladňa so zmenami a uzávierkou; skener funguje aj bez signálu |
| Ekonomika / účtovníčka | sedieť čísla | ručné párovanie, faktúry | vyúčtovací protokol, faktúry cez SuperFaktúru/Faktero, uzávierky |
| Zákazník | kúpiť rýchlo a bezpečne | strach z podvodu, poplatkov | vstupenka e-mailom hneď po zaplatení, bez skrytých poplatkov |
**[DOPLNIŤ: kto u organizátora reálne rozhoduje a kto platí]**

## Problems & Pain Points
**Core problem:** **[DOPLNIŤ vašimi slovami — čo organizátorov trápilo pred vami]**
**Why alternatives fall short:** **[DOPLNIŤ — nevymýšľam]**
**What it costs them:** **[DOPLNIŤ]**
**Emotional tension:** **[DOPLNIŤ]**

## Competitive Landscape
**Direct (SR):** Ticketportal, GoOut — SEO a katalóg analyzované 20. 12. 2026 (na tom stojí 1. a 2. etapa SEO). **[DOPLNIŤ: ďalší priami konkurenti (napr. predpredaj, Ticketmaster/Eventim?) a v čom zaostávajú z pohľadu vašich organizátorov]**
**Secondary:** **[DOPLNIŤ]** (napr. vlastný e-shop organizátora, Google formuláre + prevod?)
**Indirect:** **[DOPLNIŤ]** (napr. predaj len na mieste v hotovosti?)

## Differentiation
**Key differentiators (overené v kóde):**
- predaj online + pokladňa na mieste (hotovosť, karta cez terminál, zdarma) v jednom systéme, s dennou a mesačnou uzávierkou
- skener QR vstupeniek v telefóne aj offline, dvojitý vstup systém nepustí; mobilná appka skenera (Android)
- miestenky: editor sál, mapa sedadiel, 3D náhľad sály, blokovanie miest
- vlastná subdoména a verejná stránka organizátora, widget na vlastný web
- vyúčtovacie protokoly, fakturácia (SuperFaktúra / Faktero), platby ComGate
- vstupenky aj s logom a farbou organizátora, Google Wallet, web v SK/EN/DE/HU
- slovenská firma (MaxiTicket s.r.o., Pezinok)
**How we do it differently:** **[DOPLNIŤ]**
**Why customers choose us:** **[DOPLNIŤ — reálne dôvody od organizátorov]**

## Objections
| Objection | Response |
|-----------|----------|
| **[DOPLNIŤ]** | |

**Anti-persona:** falošní / neoverení predajcovia — organizátorov schvaľujeme ručne. **[DOPLNIŤ ďalšie]**

## Switching Dynamics
**Push:** **[DOPLNIŤ]**
**Pull:** **[DOPLNIŤ]**
**Habit:** **[DOPLNIŤ]**
**Anxiety:** **[DOPLNIŤ]**

## Customer Language
**How they describe the problem:** **[DOPLNIŤ — doslovné vety od organizátorov/zákazníkov]**
**How they describe us:** **[DOPLNIŤ]**
**Words to use:** vstupenka, podujatie, usporiadateľ/organizátor, pokladňa, QR kód, „hneď po zaplatení“, „bez skrytých poplatkov“
**Words to avoid:** **[DOPLNIŤ]**
**Glossary:**
| Term | Meaning |
|------|---------|
| termín | konkrétny dátum a čas podujatia; predaj sa viaže na termín |
| pokladňa | predaj na mieste (POS) s pokladníkmi a uzávierkou |
| protokol | vyúčtovanie organizátorovi za obdobie |
| subdoména | `<organizátor>.eticketo.eu` s podujatiami organizátora |

## Brand Values
*Návrhy odvodené z toho, čo produkt v kóde naozaj robí alebo odmieta — na potvrdenie.*

**1. Radšej menej než vymyslené.** Na webe nie sú čísla ani funkcie, ktoré nesedia.
*Costs us:* titulka bez „1,2M+ predaných“ a bez vymyslených podujatí; verejné štatistiky skryté, kým nie sú presvedčivé.

**2. Vstupenka hneď po zaplatení.** Zaplatíš a QR vstupenku máš v e-maile.
*Costs us:* **[DOPLNIŤ]**

**3. Na platforme nepredáva hocikto.** Organizátorov overujeme ručne.
*Costs us:* pomalší nábor organizátorov.

**4. Tvoje súkromie pred našou reklamou.** Bez súhlasu sa nenačíta nič od Googlu ani Mety.
*Costs us:* menej meraných konverzií z reklám (rozhodnutie 20. 12. 2026, prísny režim súhlasu).

**Where each one is enforced:**
1. `src/lib/public-stats.functions.ts`, `Trending.tsx` (komentáre o odstránených vymyslených údajoch); prepínač štatistík v admine
2. `order-settlement.server.ts` + `ticket-mail.server.ts`
3. `onboarding.tsx` („Žiadosť posudzujeme ručne“)
4. `merania/google-ads.ts`, lišta súhlasu

## Brand Voice
| Attribute | Means | Doesn't mean | Example line |
|-----------|-------|--------------|--------------|
| Priamy a konkrétny | povie presne, čo sa stane | marketingové superlatívy | „Vstupenky overíš skenom v telefóne, aj keď na mieste vypadne signál.“ |
| Úprimný | povie aj to, čo zatiaľ nevieme | sľuby nad rámec | „ozveme sa a povieme priamo, čo z toho vieme dnes a čo nie.“ |
| Ľudský, tykajúci zákazníkovi | „ty“ voči zákazníkovi | familiárnosť, slang | „Každý zážitok má svoj vstup.“ |

**Tone by context:**
- Support: vecne, s krokmi; vysvetlí aj prečo (FAQ)
- Launch: **[DOPLNIŤ]**
- Errors: po slovensky, čo sa stalo a čo spraviť
- Sales (organizátori): vykanie na stránke Spolupráca („Napíšte nám, čo potrebujete“) — **[DOPLNIŤ: tykať či vykať organizátorom?]**
- Social: **[DOPLNIŤ]**
**Terms we own:** „Každý zážitok má svoj vstup.“
**Never use (and why):** 10 % provízia a „bez mesačných poplatkov“ — odstránené z webu 22. 12. 2026 (pripravujú sa balíky); **[DOPLNIŤ]**

## Proof Points
**Metrics (DB, 22. 12. 2026):** 1 019 vydaných vstupeniek (vrátane prenesených zo starého systému), 23 schválených organizátorov, 21 zverejnených budúcich podujatí. Malé čísla — verejne sa zatiaľ neukazujú.
**Customers:** Bratislavské bábkové divadlo, Mesto Trenčín, MsKS Šamorín **[DOPLNIŤ: smú sa uvádzať verejne ako referencie?]**
**Testimonials:** **[DOPLNIŤ]**

## Goals
**Business goal:** **[DOPLNIŤ]**
**Conversion action:** zákazník — nákup vstupenky; organizátor — žiadosť o účet (`/onboarding`)
**Current metrics:** **[DOPLNIŤ]**

## Paid Ads (optional)
Google Ads je napojené len na meranie (ET-110/ET-115), čaká na AW-ID a návestia. **[DOPLNIŤ: rozpočet, cieľové CPA/ROAS]**
**Agent may:** read, compare, flag, draft, recommend
**Agent may not (without approval):** change budgets or bids, pause or launch, edit tracking, publish ads

## Learnings
*Decisions and tested lessons. Newest first.*
| Date | Learning | Evidence | Applies to | Status |
|------|----------|----------|------------|--------|
| 2026-12-22 | Výšku provízie a „bez mesačných poplatkov“ verejne neuvádzať, kým nebudú balíky | rozhodnutie podľa návrhu Stanislavy zo 17. 12. | web, FAQ, copy pre organizátorov | active |
| 2026-12-20 | Prísny súhlas s cookies — nič od Googlu pred súhlasom | rozhodnutie Patrika | ads, analytics | active |

## Changelog
- v1 (2026-12-22) — Initial context, návrh z repozitára a DB; otvorené body označené [DOPLNIŤ].

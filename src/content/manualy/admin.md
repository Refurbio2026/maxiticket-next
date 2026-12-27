## Úvod a prihlásenie

Administrácia eTicketa je na adrese **eticketo.eu/admin** a vidí ju len účet s rolou admin. Manuál je pre ľudí z eTicketa, ktorí spravujú podujatia, predaj, organizátorov a peniaze.

### Prihlásenie a dvojfázové overenie

1. Na eticketo.eu sa prihlás e-mailom a heslom.
2. Pri prvom vstupe do adminu ti appka ukáže **QR kód**. Naskenuj ho aplikáciou Google Authenticator, Microsoft Authenticator alebo 1Password.
3. Zadaj 6-miestny kód, ktorý ti aplikácia ukáže, a klikni **Zapnúť overenie**.
4. Pri každom ďalšom prihlásení zadáš len aktuálny kód z aplikácie. Mení sa každých 30 sekúnd.

**QR kód nikomu neposielaj a nefoť ho do chatu.** Je to tajný kľúč: kto ho má, vie generovať tvoje kódy. Keď stratíš telefón, iný admin ti overenie zruší v Systém → Používatelia → **2FA zrušiť** a nastavíš si ho nanovo.

**Dočasne vypnuté.** Dvojfázové overenie je od 14. 12. 2026 vypnuté, kým prebieha testovanie. Po jeho zapnutí sa postup vyššie znova uplatní.

### Roly

| Rola        | Čo smie                                                               |
| ----------- | --------------------------------------------------------------------- |
| Používateľ  | kupovať vstupenky, vidieť svoje objednávky                            |
| Organizátor | spravovať svoje podujatia, pokladňu a štatistiky v sekcii Organizátor |
| Admin       | všetko vrátane financií, používateľov a nastavení platformy           |

Rolu prideľuje len admin v Systém → Používatelia. Vlastnú rolu admin si odobrať nedá, aby sa nikto nezamkol mimo konzoly.

### Orientácia v admine

Ľavé menu má skupiny **Prehľad, eticketo.eu, Podujatia, Predaj, POS / Pokladňa, Dáta, Financie, Marketing, Systém, Reporty** a **Manuály**. Táto príručka ide po oblastiach práce, nie po poradí v menu; pri každom kroku je uvedená cesta v menu.

- **Plná zelená bodka** za názvom stránky = údaje sú v databáze a vidia ich všetci.
- **Dutá oranžová bodka** = stránka ukladá len do tohto prehliadača.

Všetky texty, ktoré zadáš, sa ukladajú hneď po kliknutí na Uložiť. Väčšina mazaní je bezpečná: čo sa už predalo alebo použilo, systém nezmaže, len skryje alebo deaktivuje.

## Podujatia

Podujatie sa predáva až vtedy, keď je **Publikované** a má aspoň jeden budúci termín v stave **V predaji**. Ak predávaš so sedadlami, potrebuješ k nemu aj sálu.

### Postup od nuly po predaj

1. **Miesto konania** (Podujatia → Miesta konania): ak miesto ešte neexistuje, založ ho. Povinné je Názov a Mesto. Ak sa tam sedí, priraď mu Predvolenú sálu.
2. **Sála** (Podujatia → Editor hál): len pri predaji so sedadlami. Postup je v časti Editor hál nižšie.
3. **Podujatie** (Podujatia → Podujatia → Pridať podujatie): vyplň formulár, Stav nechaj **Koncept** a ulož.
4. **Termíny** (Podujatia → Termíny): ak sa podujatie hrá viackrát, pridaj ďalšie termíny.
5. Skontroluj verejnú stránku cez ikonu náhľadu v riadku podujatia.
6. Klikni **Publikovať**.

### Formulár podujatia

| Pole                      | Čo zadať                                                                                                                                                                 |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Názov podujatia           | povinné                                                                                                                                                                  |
| Kategória                 | z číselníka Dáta → Kategórie podujatí                                                                                                                                    |
| Sadzba DPH                | zvyčajne Predvolená sadzba platformy. 5 % platí pre divadlo, operu, múzeá, výstavy a šport, **koncerty patria do 23 %**. V nejasných prípadoch sa opýtaj účtovníčky.     |
| Limit vstupeniek na osobu | strop pre jeden e-mail na celé podujatie (1–1000). Ak je pole prázdne, platí len 20 kusov na jednu objednávku.                                                           |
| Séria / skupina           | voliteľné, napríklad festivalový ročník                                                                                                                                  |
| Organizátor               | „Ja (admin)“ alebo organizátor, za ktorého podujatie zakladáš. Tomu potom pôjdu peniaze vo vyúčtovaní.                                                                   |
| Dátum, Čas začiatku       | prvý termín. Ak má podujatie viac termínov, menia sa v Termínoch.                                                                                                        |
| Miesto konania            | zo zoznamu, alebo „Zadať ručne…“ a potom Názov miesta a Mesto                                                                                                            |
| Obrázok podujatia         | JPG, PNG, WEBP, GIF alebo AVIF, najviac 5 MB, odporúčaný pomer 4:5                                                                                                       |
| Typ predaja               | **Státie** (bez miest), **Sedenie** (bez mapy) alebo **Sedenie s mapou** (zákazník si vyberá sedadlo)                                                                    |
| Cena vstupenky, VIP cena  | základná cena a cena pre VIP zónu                                                                                                                                        |
| Počet vstupeniek          | celková kapacita. 0 = neobmedzené.                                                                                                                                       |
| Mena                      | EUR alebo CZK — pre celý predaj, platbu aj faktúru. Po prvej objednávke sa nedá zmeniť a vyúčtovací protokol za obdobie s dvomi menami nevznikne (urob ho za podujatie). |
| Predáva permanentky       | vstupenky platia na všetky podujatia skupiny, na každý termín raz. Vyžaduje vyplnenú Sériu / skupinu.                                                                    |
| Menné vstupenky           | pri nákupe na webe sa zadáva meno pri každej vstupenke; je na PDF a skener ho ukáže. Pokladňa mená nevyžaduje.                                                           |

**Typy vstupeniek** (sekcia vo formulári, tlačidlo **Pridať typ**): každý typ má Názov, Cenu a Kapacitu, napríklad Parter za 25 € a 300 kusov. Typy platia pri predaji bez mapy a v pokladni. Už predané vstupenky si názov aj cenu nechávajú, aj keď typ neskôr zmeníš.

**Vlny podľa predaja (dynamická cena):** typy s vyplneným poľom **Vlna podľa predaja** (1, 2, 3…) sa predávajú postupne — vždy len prvá vlna, ktorá ešte nie je vypredaná v danom termíne. Po vypredaní kapacity sa sama otvorí ďalšia, drahšia. Server to stráži na webe aj v pokladni; zákazník na stránke vidí aktuálnu cenu a zostávajúci počet. Vlna bez kapacity sa nevypredá, preto patrí na koniec.

Organizátor môže podujatie založiť aj cez **Sprievodcu založením** v portáli organizátora (päť krokov, bez mapy sály).

Pri **Sedenie s mapou** pribudne pole **Rozloženie haly** a sekcia **Ceny zón sály**. Ak zóne nezadáš cenu, sedadlo sa predá za VIP cenu (vo VIP zóne), inak za základnú cenu. Cena, ktorú zákazník vidí v mape, je vždy tá, ktorú zaplatí.

### Zoznam podujatí

Filtre: **Aktívne** (publikované s budúcim termínom), **Koncepty**, **Odohrané**, **Zrušené** a **Všetky**. Tlačidlá v riadku:

- **QR lístky** stiahne PDF so všetkými predanými vstupenkami.
- **Stiahnuť** vráti podujatie do konceptu a predaj sa zastaví.
- **Zrušiť** zruší podujatie aj s vrátením peňazí, pozri kapitolu Predaj.
- **Zmazať** použi len na koncepty bez predaja. Podujatie, ktoré sa už predávalo, radšej stiahni alebo zruš.

### Termíny

Predaj sa viaže na termín, nie na podujatie. To isté sedadlo je teda v piatok a v sobotu voľné zvlášť a vypredaný piatok nezavrie sobotu.

- Nový termín pridáš tlačidlom **Pridať termín** pri podujatí. **Duplikovať o týždeň neskôr** urobí reprízu jedným klikom.
- **Kapacita termínu**: prázdne pole znamená, že termín preberá kapacitu podujatia.
- Termín s objednávkami sa nedá zmazať, len **Zrušiť termín**. Posledný termín podujatia sa nedá zmazať.

### Editor hál

1. Klikni **Nové rozloženie**.
2. Nástrojom **Rad sedadiel…** vygeneruj blok sedadiel. Zadáš Počet radov, Miest v rade, Označenie radov, Názov sektora a **Cenovú kategóriu** (zónu). Oblúkové hľadisko urobí **Zakrivený rad sedadiel…**.
3. Pridaj Pódium, Vstup a Text, aby sa zákazník v mape vyznal.
4. V paneli **Vlastnosti** vpravo dopíš Názov haly a klikni **Uložiť rozloženie**. Editor ukladá aj priebežne.

Ovládanie: koliesko myši približuje, ťahaním plochy sa posúvaš a Shift+klik vyberie viac objektov. Kapacitu vidíš vpravo hore. Sálu, ktorú používa podujatie, nezmažeš, kým podujatiu nenastavíš inú.

### Číselníky (skupina Dáta)

| Stránka            | Načo slúži                                     | Pozor                                                                               |
| ------------------ | ---------------------------------------------- | ----------------------------------------------------------------------------------- |
| Kategórie podujatí | ponuka kategórií vo formulári a filtre na webe | premenovanie sa prepíše do všetkých podujatí; používanú kategóriu systém len skryje |
| Skupiny podujatí   | série, festivaly, predplatné                   | podujatie patrí najviac do jednej skupiny                                           |
| Cenové kategórie   | zóny sály (napr. VIP, Balkón)                  | premenovanie nezmení zóny v už uložených sálach                                     |
| Účinkujúci         | umelci na stránke Umelci a pri podujatí        | priradeného účinkujúceho systém pri zmazaní len skryje                              |

### Zľavové kupóny

Podujatia → Zľavové kupóny → **Nový kupón**.

- **Kód**: 3–40 znakov, len písmená, číslice, pomlčka a podčiarkovník. Musí byť jedinečný v celej platforme.
- **Platí na**: všetky podujatia organizátora alebo jedno konkrétne podujatie.
- **Typ zľavy**: percento z objednávky (najviac 100 %) alebo pevná suma v eurách.
- Limity: **Celkový počet použití**, **Použití na jeden e-mail** a **Minimálna suma objednávky**.
- **Platí od / do** a **Stav** (Aktívny / Pozastavený).

Kupón, ktorý už niekto použil, sa nedá zmazať, len **Pozastaviť**. Kto ho použil, ukáže akcia **Kto kupón použil**.

## Predaj, refundácie a zrušenie podujatia

Všetky objednávky z webu aj z pokladne sú na jednom mieste: **Predaj → Predaj**. Objednávky sa nikdy nemažú. Peniaze sa vracajú tlačidlom **Refund** pri objednávke alebo hromadne zrušením podujatia.

### Zoznam objednávok

- **Filter stavu:** Zaplatené, Čaká, Čaká na platbu, Refundované, Zrušené, Zlyhala, Expirované. Expirované sú objednávky, ktoré zákazník nezaplatil včas, a ich sedadlá sa vrátili do predaja.
- **Hľadanie** podľa e-mailu, mena alebo ID objednávky. Zobrazí sa najviac 200 objednávok, pri väčšom počte zúž hľadanie.
- Stĺpec **Faktúra** otvorí PDF faktúry, ak bola vystavená.
- **Znova poslať vstupenky:** zaškrtni objednávky a použi hromadnú akciu. Nezaplatené objednávky sa preskočia.
- **Poznámky** pri objednávke sú interné a zákazník ich nevidí. Hodia sa na veci ako „volal, chce zmeniť meno“. Dôležitú poznámku pripni, aby ostala navrchu. Všetky poznámky nájdeš v Predaj → Poznámky.

Samostatný detail objednávky ani tlačidlo na stiahnutie PDF vstupeniek pri jednej objednávke admin zatiaľ nemá. Zákazníkovi vstupenky pošleš znova hromadnou akciou, aj keď označíš len jeho objednávku.

### Refund jednej objednávky

1. Pri zaplatenej objednávke klikni **Refund**.
2. **Suma refundu** je predvyplnená zostatkom, teda sumou mínus to, čo sa už vrátilo. Rýchle voľby sú **100 %** a **50 %**.
3. Vyber **Dôvod** z číselníka. Pri niektorých dôvodoch je povinná aj poznámka.
4. Nechaj zaškrtnuté **Odoslať potvrdenie zákazníkovi emailom** a klikni **Spracovať refund**.

| Situácia                          | Čo sa stane                                                                                                                                             |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Plný refund                       | Objednávka prejde do stavu Refundované, sedadlá sa uvoľnia a skener vstupenku odmietne („Vstupenka bola refundovaná“).                                  |
| Čiastočný refund                  | Objednávka ostáva Zaplatená a vstupenky platia. Dá sa opakovať, ale spolu najviac do sumy objednávky.                                                   |
| Brána vie vracať (ComGate, GoPay) | Peniaze vráti brána automaticky.                                                                                                                        |
| Brána nevie vracať (GP webpay)    | Hláška „peniaze pošli z jej portálu“. Vráť ich ručne v portáli brány.                                                                                   |
| Zaplatené prevodom                | Vznikne úloha vo **Vrátenia prevodom** (skupina eticketo.eu). Peniaze treba poslať z účtu. **Zákazník v tomto prípade e-mail nedostane**, napíš mu sám. |

Dva refundy tej istej objednávky naraz systém nepustí. Rovnaký refund sa dá spraviť aj z **Predaj → Platby** tlačidlom **Vrátiť peniaze**. Keď sa nedá, podržaním myši nad tlačidlom sa ukáže prečo.

Dôvody refundu spravuješ v eticketo.eu → **Typy refundácií**. Dôvod, ktorý sa už použil, sa nedá zmazať, len skryť. Prehľad všetkých refundov a storien podľa dôvodu je v **Predaj → Storno**.

### Zrušenie podujatia alebo termínu

1. V Podujatia → Podujatia klikni pri podujatí **Zrušiť**.
2. Ak má podujatie viac termínov, vyber, či rušíš celé podujatie alebo jeden termín.
3. Pozri náhľad: koľkých objednávok, vstupeniek a eur sa zrušenie týka.
4. Napíš **Dôvod pre zákazníka**. Tento text príde zákazníkom e-mailom.
5. Nechaj zaškrtnuté **Vrátiť peniaze** a **Poslať zákazníkom e-mail** a potvrď.

Systém najprv zastaví predaj, potom uvoľní rezervácie, vráti peniaze a každému pošle jeden e-mail. Skener odmietne vstupenky na zrušené podujatie aj vtedy, keď si peniaze nevrátil.

Ak výsledok hlási „N platieb treba vrátiť ručne“ alebo „N refundov neprešlo“, spusti zrušenie znovu. Už vrátené objednávky sa preskočia. Platby prevodom dokonči vo Vrátenia prevodom.

### Zásielky (Pošta)

Predaj → Zásielky slúži na vstupenky posielané poštou.

1. V záložke **Čaká na podaj** vyber zásielky.
2. Vytlač **Štítky**.
3. Klikni **Vytvoriť ePodací hárok**. Tlačidlo **Nasucho** to najprv len vyskúša a nič neodošle. Od vytvorenia hárku máš 10 dní na podanie na pošte.
4. Po podaní si vyžiadaj podacie čísla. Dovtedy pri zásielke svieti „čaká na podacie číslo“.

## Pokladňa a skener na vstupe

Pokladňa predáva do tej istej databázy ako web. Vstupenky z pokladne preto skener, kapacita, štatistiky aj vyúčtovanie vidia rovnako ako webové. Admin zakladá pokladníkov a čítačky, organizátor a jeho ľudia potom predávajú a skenujú.

### Pokladníci

POS / Pokladňa → **Pokladne**: najprv vyber **Organizátora**, potom klikni **Nový pokladník**.

- Vyplň Meno, Priezvisko a Zobrazované meno a nastav **PIN kód** (aspoň 4 číslice).
- **Oprávnenia** (aspoň jedno): Predaj vstupeniek, Storno predaja, Otvorenie pokladne, Uzávierka pokladne, Zobrazenie tržieb. Bez Storna pokladník predaj nezruší.
- Zabudnutý PIN zmeníš ikonou **Zmeniť PIN**. Pokladníka, ktorý už predával, systém nezmaže, len deaktivuje.

### Ako predáva pokladník

Pokladňa je v sekcii Organizátor → Pokladňa.

1. **Vyberte pokladníka**, zadaj PIN a klikni **Prihlásiť**. Po opakovaných zlých PIN-och sa pokladník na 15 minút zablokuje.
2. **Otvorenie pokladne**: zadaj počiatočnú hotovosť v zásuvke a klikni **Otvoriť pokladňu**.
3. Vyber podujatie a termín, potom typ vstupenky alebo sedadlo a klikni **+ Pridať do košíka**. Promo kód sa zadáva tu. Zľava z kupónu má prednosť pred ručnou zľavou pokladníka.
4. Vyber platbu: **Hotovosť**, **Karta (terminál)**, **Prevod** alebo **Guestlist** (zadarmo).
5. Pri karte zadaj sumu na platobnom termináli a predaj potvrď, **až keď terminál platbu schváli**. Pokladňa s terminálom nie je prepojená, schválenie neuvidí sama.
6. Po predaji môžeš vytlačiť vstupenky, stiahnuť doklad alebo poslať vstupenky zákazníkovi e-mailom.

**Storno** sa robí v Posledných predajoch: klikni pri zaplatenom predaji a zadaj dôvod. Treba otvorenú smenu a oprávnenie Storno predaja. Vstupenky sa zneplatnia a sedadlá vrátia do predaja.

**Uzávierka:** **Uzavrieť zmenu** sa pýta na spočítanú hotovosť a ukáže, či sedí alebo aký je rozdiel. **Uzavrieť deň** vytvorí protokol o uzávierke. Uzávierka je zmrazený doklad, ktorý neskôr už nijak nezmeníš. Všetky uzávierky vidíš v POS / Pokladňa → **Uzávierky** aj s PDF.

Odhlásenie pokladníka smenu nezatvorí, zatvorí ju až uzávierka. **Hotovosť z pokladne drží organizátor**, vo vyúčtovaní sa mu preto odčíta z výplaty.

### eKasa

POS / Pokladňa → **ORP / eKasa** eviduje doklady, ale **na finančnú správu sa zatiaľ neodosielajú**. Odosielanie je simulované. Na ostrú prevádzku treba certifikát a poskytovateľa eKasy.

### Čítačky a zariadenia

eticketo.eu → **Zariadenia / čítačky** → Nové zariadenie. Zadáš Názov (napr. „Hlavný vchod“), Typ (Čítačka vstupeniek, Platobný terminál, Tlačiareň, Samoobslužný kiosk), Umiestnenie, Sériové číslo a pre ktoré podujatia sa používa. Meno čítačky sa zapíše ku každému skenu, takže neskôr vidíš, kade kto prišiel. Stránka POS / Pokladňa → Terminály je len prehľad tých istých zariadení.

### Skener pri dverách

Skener je na adrese **eticketo.eu/scanner** a nepotrebuje prihlásenie. Otvorí sa **skenovacím kódom podujatia**, ktorý treba dať len obsluhe pri vstupe.

1. Naskenuj QR podujatia alebo zadaj kód a klikni **Načítať podujatie**.
2. Vyber zariadenie zo zoznamu čítačiek. Prehliadač si ho zapamätá.
3. Klikni **Stiahnuť** pri Offline, aby skener fungoval aj pri výpadku internetu. Zoznam starší ako 12 hodín treba obnoviť.
4. **Štart** zapne kameru. Poškodený kód sa dá zadať cez **Ručne**.

| Výsledok                   | Čo urobiť                                                                  |
| -------------------------- | -------------------------------------------------------------------------- |
| Platná vstupenka           | pustiť dnu                                                                 |
| Vstupenka už bola použitá  | overiť človeka. Ak odišiel a vracia sa, klikni **Povoliť opätovný vstup**. |
| Vstupenka bola refundovaná | nepustiť, peniaze sa vrátili                                               |
| Neplatná vstupenka         | nepustiť, kód nie je náš alebo je na iné podujatie                         |
| INÝ DEŇ!                   | vstupenka je na iný termín toho istého podujatia                           |

Skener ukazuje aj počty Predané, Použité a Zostáva.

## Organizátori a financie

Organizátorovi sa vypláca **čistá suma = (tržba − refundácie) − provízia − náklady − hotovosť z pokladne**. Provízia sa počíta z tržby, nie zo zisku po nákladoch. Celé sa to robí v skupine **eticketo.eu** v ľavom menu.

### Založenie organizátora

**Nový organizátor** má štyri časti:

1. **Konto**: e-mail a názov organizátora (povinné).
2. **Fakturácia a provízia**: IČO, DIČ, IČ DPH, fakturačná adresa, telefón, výplatný IBAN a provízia v %. Ak províziu nevyplníš, platí predvolená sadzba platformy.
3. **Vlastná adresa predaja**: ak chceš, organizátor dostane vlastnú subdoménu na .eticketo.eu. Over ju tlačidlom **Overiť adresu**.
4. **Pozvánka**: organizátor dostane e-mailom jednorazový odkaz na nastavenie hesla. Jeho heslo nikdy neuvidíš.

Organizátori, ktorí sa zaregistrujú sami cez web, čakajú v **Žiadosti organizátorov**. V okne **Posúdiť** skontroluješ údaje a klikneš **Schváliť**, **Zamietnuť** alebo neskôr **Pozastaviť**. Pri zamietnutí a pozastavení napíš dôvod, organizátor ho dostane e-mailom. Kým organizátora neschváliš, nezverejní žiadne podujatie.

V **Organizátori** sa nastavuje **predvolená provízia platformy**. Tlačidlom **Upraviť** pri organizátorovi zmeníš jeho údaje a vlastnú sadzbu. Odznak „chýba“ v stĺpci Výplatný účet znamená, že organizátor nemá IBAN a výplatu mu nepošleš.

### Náklady organizátora

**Náklady organizátorov → Pridať náklad** zapíše položky, ktoré sa organizátorovi stiahnu z výplaty: tlač vstupeniek, prenájom čítačiek, reklama, personál a podobne. Dátum nákladu určí, do ktorého obdobia patrí.

Nevyúčtovaný náklad sa odpočíta v najbližšom protokole. Náklad, ktorý je už v protokole (so zámkom), sa nedá zmeniť ani zmazať, lebo organizátor tie čísla odsúhlasil.

Organizátor vidí svoje protokoly a stav výplat (vyplatené, na úhradu, v príprave, tržba mimo protokolov) v portáli organizátora v **Predaj → Výplaty**. Upozorní ho aj na chýbajúci IBAN.

### Vyúčtovanie: protokol → faktúra → výplata

1. **Vyúčtovacie protokoly → Nový protokol**: vyber organizátora a obdobie Od a Do. Obdobie sa počíta v slovenskom čase.
2. Skontroluj náhľad: hrubá tržba, refundácie, provízia, náklady, hotovosť z pokladne a výsledok **Na výplatu**. Ak je výsledok záporný, ukáže sa **Organizátor doplatí**, typicky keď mal veľa hotovosti z pokladne.
3. **Vytvoriť protokol**: čísla sa zmrazia a protokol je v stave **Návrh**.
4. **Schváliť**: protokol prejde do stavu **Schválené (na úhradu)**.
5. **Zostavy / fakturovanie → Vystaviť**: vystaví faktúru za províziu so splatnosťou. Ak sa fakturuje mimo eTicketa, číslo faktúry zapíšeš ručne.
6. **Platby organizátorom → Podklad pre banku**: stiahne CSV s výplatami pre internet banking.
7. Po odoslaní peňazí klikni **Označiť ako uhradené** a zadaj referenciu platby. Protokol je **Vyplatený** a je konečný.

Pravidlá, ktoré systém stráži:

- Protokoly jedného organizátora sa nesmú prekrývať v čase.
- Vyplatený protokol sa nedá zmazať ani vrátiť späť. Zmazať sa dá len nevyplatený protokol a jeho náklady sa vtedy vrátia medzi nevyúčtované.
- Faktúru nevystavíš na návrh protokolu, na protokol s nulovou províziou ani druhýkrát.

### Kontrolné prehľady

| Stránka                    | Čo ukazuje                                                                                                                                             |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Bilancie                   | tržbu, sumu mimo protokolov (práca, ktorá čaká), sumu na úhradu a už vyplatené za každého organizátora                                                 |
| Vstupenky organizátorov    | vydané, naskenované a refundované vstupenky a tržbu podľa organizátora a obdobia                                                                       |
| Kontrola zostavy           | po kliknutí **Prepočítať** porovná zmrazené protokoly s dnešnými dátami. Rozdiel väčšinou znamená refund po vystavení protokolu, nie chybu.            |
| Účtovanie / kontroly       | hľadá nezhody v predaji, napríklad zaplatenú objednávku bez vstupeniek alebo refundovanú objednávku s platnou vstupenkou. Nič neopravuje, len ukazuje. |
| Financie → Štatistiky      | zaplatené, čakajúce a refundované sumy a tržby za 6 mesiacov                                                                                           |
| Reporty → Reporty predajov | čistá a hrubá tržba za obdobie po podujatiach, organizátoroch, kanáloch, kategóriách, dňoch alebo zdroji návštevy, s exportom do CSV                   |

### Banka a platby prevodom

**Účtovanie / výpisy z banky**:

1. Ak účet ešte neexistuje, klikni **Pridať účet**.
2. V časti **Nahrať výpis** vyber účet a formát: camt.053 XML (ČSOB, Tatra banka, SLSP) alebo Fio CSV. Nahraj súbor. Ten istý výpis sa nenahrá dvakrát.
3. **Spárovať automaticky** priradí platby k objednávkam podľa variabilného symbolu, ale len keď sedí aj suma.

Pohyby sa dajú sťahovať aj automaticky. V časti Automatické sťahovanie pohybov pridaj zdroj Fio banka alebo Faktero.

**Nespárované platby** sú platby, ktoré sa nedali priradiť: nedoplatok, preplatok, chýbajúci variabilný symbol, zrušená objednávka a podobne. Pri každej máš na výber:

- **Vydať vstupenky**: dokončí objednávku.
- **Priradiť**: priradí platbu bez vydania vstupeniek.
- **Zmeniť VS**: opraví variabilný symbol.
- **Náklad**: platbu vyradí zo zoznamu.

Pri Zmeniť VS a Náklad treba napísať dôvod. Každý zásah sa zapíše.

**Vrátenia prevodom** sú peniaze, ktoré nevracia brána: refund objednávky zaplatenej prevodom, preplatok alebo platba po lehote. Úloha prechádza stavmi **Na schválenie → Schválené → V príkaze → Odoslané → Potvrdené výpisom**.

1. **Schváliť** sa dá len s platným IBAN-om a menom majiteľa. Po schválení sa príjemca už nedá zmeniť.
2. **Príkaz SEPA**: zadaj dátum splatnosti a **Stiahnuť príkaz**. Súbor nahraj do internet bankingu. Vrátenia sa prepnú na „V príkaze“, aby neodišli dvakrát.
3. Po autorizácii v banke ich označ **Odoslané**.
4. Potvrdenie urobí samo párovanie ďalšieho výpisu. Ručne sa dá potvrdiť len s poznámkou, ako si platbu overil.

Ak príkaz SEPA nejde zostaviť, chýba IBAN platformy v Systém → Integrácie.

## Marketing a štatistiky

Odkiaľ nákupy prišli, meria eTicketo samo z objednávok. Výdavky na reklamu, zobrazenia a kliky zadáva človek ručne, pretože systém sa na Google, Meta ani TikTok nepripája.

### Dashboard

Prehľad (**/admin**) sa obnovuje každú minútu. Ukazuje dnešné tržby, aktívne podujatia, predaje za 7 dní, najpredávanejšie podujatia a posledné objednávky.

Blok **Predaj podujatí** ukazuje pri každom podujatí predané kusy oproti kapacite, tržbu, zobrazenia a konverziu. Odznak **Slabý predaj** dostane podujatie, ktorému zostáva do termínu málo dní a predalo menej ako 30 %. Blok sa dá stiahnuť do Excelu aj PDF.

### Zdroj nákupu

Pri každej webovej objednávke sa uloží, odkiaľ zákazník prišiel: Google, Facebook, Instagram, newsletter, reklama s UTM a podobne. Objednávky z pokladne a staršie objednávky zdroj nemajú. Prehľad podľa zdroja nájdeš v Reporty predajov (zoskupenie **Podľa zdroja návštevy**) a pri kampaniach.

### Reklamné kampane

Marketing → **Reklamné kampane → Nová kampaň**:

1. Vyber podujatie, platformu, názov, začiatok, koniec a rozpočet (denný alebo celkový).
2. Vlož odkazy na kampaň a príspevok a zadaj **Označenie UTM**.
3. Odkaz s UTM, ktorý ti systém vytvorí, použi v reklame. Podľa neho sa nákupy z reklamy priradia ku kampani.
4. Priebežne dopĺňaj výdavky, zobrazenia a kliky z reklamného účtu. Nákupy a tržbu dopočíta systém.

### Meta Ads

Marketing → **Meta Ads** ukazuje výsledky kampaní na Facebooku a Instagrame priamo z Meta Marketing API za 7, 30 alebo 90 dní: útratu, zobrazenia, kliky na odkaz, nákupy, ktoré Meta pripísala reklame, ich hodnotu a ROAS, útratu po dňoch a tabuľku kampaní. Je to len čítanie, kampane sa tu nemenia.

Nastavenie: v Business Manageri vytvor systémového používateľa, pridaj mu reklamný účet a vygeneruj token s oprávnením `ads_read`. Token a ID reklamného účtu zadaj v **Systém → Integrácie**, karta **Meta Ads — výsledky kampaní**.

Čísla nákupov z Mety sa nemusia zhodovať s objednávkami eTicketa — Meta počíta podľa vlastného okna pripísania. Skutočný predaj podľa zdroja návštevy je v Reportoch predajov.

### Marketing podujatí

Marketing → **Marketing podujatí**: vyber podujatie a v denníku zaznamenávaj príspevky, kampane, materiály, odkazy a plán (**Pridať záznam**). Súbory do 100 MB sa uložia k podujatiu. Pod denníkom vidíš nákupy podľa zdroja.

### Automatizácia

Marketing → **Automatizácia** má štyri pravidlá, všetky sú predvolene vypnuté:

| Pravidlo                   | Komu a kedy                                           |
| -------------------------- | ----------------------------------------------------- |
| Nedokončený nákup          | 1–48 hodín po tom, čo objednávka vypršala             |
| Po podujatí                | deň po termíne, s tromi tipmi na ďalšie podujatia     |
| Týždenný súhrn             | v pondelok od 9:00, nové podujatia týždňa             |
| Propagácia slabého predaja | podujatia so slabým predajom, ak to organizátor zapne |

E-maily idú len **potvrdeným odberateľom newslettera**. Jedna adresa dostane najviac 2 e-maily za 7 dní a medzi 20:00 a 8:00 nejde nič. Pred zapnutím pravidla si pošli ukážku tlačidlom **Poslať skúšobný e-mail mne**.

### Partneri predaja (vlastný affiliate program)

Marketing → **Partneri predaja → Nový partner**: názov, kód (objaví sa v odkaze), provízia v %, kontakt.

1. Pri partnerovi zadaj cestu (napríklad `/podujatia/…`, alebo nechaj prázdne pre hlavnú stránku) a skopíruj **odkaz**. Partner ho dá na svoj web, sociálne siete alebo do newslettera.
2. Objednávka sa partnerovi pripíše, ak bol jeho odkaz posledným nepriamym zdrojom pred nákupom.
3. Tabuľka ukazuje objednávky, vstupenky, tržbu po refundáciách a **províziu na výplatu** za zvolené obdobie (zaplatené od – do).

Provízia je evidencia, vypláca sa mimo systému. Kód partnera, cez ktorého sa už predávalo, sa nedá zmeniť a takého partnera nemožno zmazať — len vypnúť.

### Sledovanie organizátora

Na stránke organizátora je tlačidlo **Sledovať** (prihlásenie s potvrdením e-mailom). Pri každom novo zverejnenom podujatí dostanú sledujúci e-mail — posiela ho cron cez deň (nie 20:00–8:00), najviac 300 e-mailov za beh, s odhlásením jedným klikom. Podujatia spred spustenia funkcie sa neoznamovali.

### Newsletter

Prihlásenie do newslettera v pätke webu je dvojkrokové: človek musí potvrdiť e-mail. Políčko pri nákupe je predvolene nezaškrtnuté. Odberatelia sa prenášajú do Breva a odhlásenie z Breva sa vracia späť. Odhláseného odberateľa nemaž, záznam je dôkaz, že súhlas odvolal.

## Obsah webu a e-maily

Texty stránok ako O nás alebo Obchodné podmienky aj znenie e-mailov zákazníkom meníš priamo v admine, bez programátora.

### Obsahové stránky

Dáta → **Obsah / stránky → Pridať stránku**. Stránka bude na adrese eticketo.eu/p/…

- Vyplň Názov, Adresu, Text a Popis pre vyhľadávače.
- **Publikovať**: bez neho sa stránka navonok tvári, že neexistuje. Prázdnu stránku publikovať nejde.
- **V pätičke**: odkaz na stránku sa ukáže v pätke webu.

Text sa píše jednoducho, HTML sa nevkladá:

```
## Nadpis

Prázdny riadok začína nový odsek.

- odrážka
- ďalšia odrážka
```

Pripravené sú kostry stránok O nás, Obchodné podmienky, Ochrana osobných údajov a Reklamačný poriadok. **Texty právnych dokumentov treba dodať**, systém ich nevymýšľa.

### E-mailové šablóny

Systém → **Emailové šablóny** obsahuje e-maily, ktoré systém posiela zákazníkom: vstupenky po zaplatení, pripomienka deň pred podujatím, uvoľnené vstupenky pre čakáreň, potvrdenie refundácie, zrušenie podujatia, platba prevodom a ďalšie.

1. Otvor šablónu a uprav Predmet, Telo e-mailu a Čistý text.
2. Premenné píš v dvojitých zátvorkách, napríklad `{{meno}}`. Zoznam premenných je pri šablóne.
3. Pozri **Náhľad** a v časti Skúšobné odoslanie si pošli **test**.
4. Zapni **Používať túto úpravu** a klikni **Uložiť**.

Ak úpravu vypneš alebo klikneš **Obnoviť pôvodné**, posiela sa pôvodné znenie. E-maily teda odchádzajú vždy, aj keď šablónu nikto neupravil.

## Systém

V skupine Systém sú nastavenia, ktoré platia pre celú platformu: používatelia, integrácie (platobné brány, fakturácia, meranie a ďalšie prepojenia) a kontrola prevádzky. Zmeny tu ovplyvnia všetkých organizátorov naraz.

### Používatelia

- **Nový používateľ**: zadaj meno, e-mail, heslo (aspoň 8 znakov) a rolu a klikni **Vytvoriť účet**. E-mail je rovno potvrdený. Organizátora radšej zakladaj cez eticketo.eu → Nový organizátor, kde dostane pozvánku a heslo si nastaví sám.
- **Roly** pridáš alebo odoberieš prepínačmi **Organizátor** a **Admin**.
- **2FA zrušiť** pri inom adminovi zruší jeho dvojfázové overenie, keď stratil telefón. Pri sebe to urobiť nejde. Odznak „bez 2FA“ znamená admina, ktorý ešte overenie nenastavil.

### Integrácie

Stránka **Systém → Integrácie** (predtým „Platobné brány“) drží prístupy ku všetkým externým službám: platobné brány, fakturácia, register firiem, asistent na webe, pošta, meracie kódy, Meta Ads, Brevo a Travelpayouts. Kľúče sa ukladajú zašifrované a celé sa už nikdy nezobrazia.

**Platobné brány.** Predvolená brána je **ComGate** a je v ostrej prevádzke. Každá brána má kartu s odznakmi: V ponuke, Chýbajú prístupy, Vypnutá, Testovacia prevádzka, Predvolená.

- **Prístupy → Uložiť prístupy**: kľúče od brány. Uložia sa zašifrované a už nikdy sa nezobrazia celé, len koniec, napríklad „••••1234“.
- **Otestovať spojenie** overí, či prístupy fungujú.
- **Nastaviť ako predvolenú** a **Uložiť zapnutie a predvoľbu** určia, ktoré brány vidí zákazník.

**Pozor:** prepnutie brány z testovacej do ostrej prevádzky alebo zmena predvolenej brány hneď ovplyvní všetky nové platby. Rob to len po dohode.

Ďalšie časti na tej istej stránke:

- **Platba prevodom**: IBAN a majiteľ účtu platformy, po koľkých pracovných dňoch príde pripomienka a kedy sa nezaplatená objednávka zruší. Bez IBAN-u nefunguje ani príkaz SEPA na vrátenia.
- **Fakturácia**: predvolená sadzba DPH a fakturačný systém (SuperFaktúra alebo Faktero), tlačidlá **Používať tento** a **Otestovať spojenie**.
- Register firiem, Asistent na webe, Doručenie poštou a meracie kódy s newsletterom.

### Žiadosti o whitelabel

Organizácie, ktoré chcú predávať pod vlastnou značkou a doménou, posielajú žiadosť z verejnej stránky **eticketo.eu/whitelabel**. Každá nová žiadosť príde e-mailom všetkým adminom (alebo na adresy v premennej `WHITELABEL_EMAIL`) a nájdeš ju v **Zmluvy → Žiadosti o whitelabel**. Tlačidlom **Vybaviť** nastavíš stav (nová, kontaktovaná, v riešení, prijatá, zamietnutá) a internú poznámku, ktorú žiadateľ nevidí.

### Verejné API

Systém → **Verejné API**: kto z organizátorov má API kľúče a webhooky, kedy sa kľúč naposledy použil a ktoré webhooky hlásia chybu doručenia. Po výbere organizátora mu môžeš vytvoriť alebo zrušiť kľúč a pridať či zmazať webhook (napríklad keď mu napojenie nastavuješ). Nový kľúč aj tajomstvo webhooku sa zobrazia **len raz** — odovzdaj ich organizátorovi bezpečne, nie v otvorenom e-maile.

API vracia len podujatia daného organizátora a nikdy osobné údaje kupujúcich. Organizátor si kľúče spravuje sám v portáli v **API a webhooky**.

### Wallet a affiliate

- **Wallet nastavenia**: certifikáty Apple Wallet a servisný účet Google Wallet, aby si zákazník mohol vstupenku uložiť do mobilu. Mení sa to len pri výmene certifikátu.
- **Affiliate partneri**: prehľad partnerov pre stránky Zahraničie a Zážitky. Ukazuje, či je partner zapnutý, koľko záznamov má, kedy bol posledný sync a či sú chyby v nastavení. Nastavenie partnerov robí programátor.

### Prevádzka

Systém → **Prevádzka** pozri aspoň raz denne. Keď je všetko v poriadku, ukáže „Všetko sedí“. Inak vypíše problémy za posledné tri dni:

| Problém                                   | Čo urobiť                                                                                                    |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Platba, ktorú treba vrátiť                | zákazník zaplatil na zrušenú alebo vypršanú objednávku. Vráť mu peniaze.                                     |
| Zaplatené objednávky bez vstupeniek       | počkaj 10 minút, systém ich doplní sám. Ak nezmiznú, nahlás to programátorovi.                               |
| Platby čakajúce viac než šesť hodín       | over stav platby tlačidlom **Overiť** vo Financie → Online platby                                            |
| Neodoslané e-maily                        | zákazníkovi pošli vstupenky znova z Predaja                                                                  |
| Nevystavené faktúry                       | vystav faktúru tlačidlom **Faktúra** vo Financie → Online platby                                             |
| Vrátenia prevodom čakajú                  | spracuj ich vo Vrátenia prevodom                                                                             |
| Burza: predávajúcemu sa nevrátili peniaze | vstupenka sa predala cez burzu, ale refund pôvodnej objednávky zlyhal. Vráť peniaze ručne v Predaj → Storno. |
| Dopytovací sken nebežal                   | nahlás to programátorovi hneď, platby cez niektoré brány sa nedotiahnu                                       |

## Časté situácie

### Zákazníci a objednávky

| Situácia                                      | Riešenie                                                                                                                                                                                                                                             |
| --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Zákazníkovi neprišli vstupenky                | V Predaj → Predaj vyhľadaj jeho e-mail. Ak je objednávka Zaplatená, označ ju a použi **Znova poslať vstupenky**. Nech skontroluje aj spam.                                                                                                           |
| Zákazník zaplatil, ale objednávka stále čaká  | Vo Financie → Online platby klikni pri platbe **Overiť**. Pri platbe prevodom hľadaj v Nespárované platby, často je zle zadaný variabilný symbol.                                                                                                    |
| Zákazník chce vrátiť peniaze                  | **Refund** pri objednávke s dôvodom z číselníka. Pri platbe prevodom dokonči vrátenie vo Vrátenia prevodom a zákazníkovi napíš sám.                                                                                                                  |
| Zákazník chce vrátiť len časť vstupeniek      | Čiastočný refund vráti sumu, ale **vstupenky ostanú platné**. Ak majú byť neplatné, rob plný refund a zákazník si zvyšok kúpi znova.                                                                                                                 |
| Zákazník nemôže prísť a chce vstupenku predať | Nech ju ponúkne na **burze** vo svojom účte. Predáva sa len za pôvodnú cenu; po predaji dostane kupujúci novú vstupenku, pôvodná prestane platiť a predávajúcemu sa automaticky vrátia peniaze. Neplatí pre hotovosť a vstupenky zadarmo z pokladne. |

### Podujatia a vstup

| Situácia                                                   | Riešenie                                                                                                         |
| ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Podujatie sa presúva na iný dátum                          | V Termínoch zmeň dátum termínu. Vstupenky ostanú platné a zákazníkov treba informovať.                           |
| Podujatie sa ruší                                          | **Zrušiť** pri podujatí. Peniaze sa vrátia a zákazníci dostanú e-mail, pozri kapitolu Predaj.                    |
| Pri dverách nejde internet                                 | Skener funguje offline, ak si obsluha pred otvorením stiahla zoznam vstupeniek (**Stiahnuť** pri Offline).       |
| Vstupenka zo starého systému (MaxiTicket) nejde naskenovať | V eticketo.eu → Starý systém potvrď väzbu podujatia. Skener starú vstupenku prijme až po potvrdení.              |
| Organizátor nevidí svoje podujatie na webe                 | Over, že je **Publikované**, má budúci termín **V predaji** a organizátor je schválený v Žiadosti organizátorov. |

### Účty a peniaze

| Situácia                                      | Riešenie                                                                                                                                            |
| --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pokladník zabudol PIN                         | POS / Pokladňa → Pokladne → **Zmeniť PIN**.                                                                                                         |
| Admin stratil telefón s overovacou aplikáciou | Iný admin mu v Systém → Používatelia klikne **2FA zrušiť**.                                                                                         |
| Čísla v protokole nesedia s dneškom           | Najskôr je to refund po vystavení protokolu, over to v Kontrola zostavy. Vyplatený protokol sa neopravuje, rozdiel sa započíta do ďalšieho obdobia. |

**Keď nič z toho nepomôže:** pozri Systém → Prevádzka a napíš do Telegram skupiny eTicketa, čo, kde a kedy sa stalo. Pridaj aj snímku obrazovky, ale **bez QR kódov, hesiel a kľúčov**.

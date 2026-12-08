# Návrh doplnku zásad ochrany osobných údajov (na posúdenie prevádzkovateľom)

Audit 8. 12. 2026: zásady uvádzajú príjemcov len všeobecne a vôbec nespomínajú
meranie návštevnosti, reklamné platformy, newsletter ani prenosy mimo EÚ, hoci
ich systém používa. Nižšie je **faktický zoznam toho, čo systém naozaj robí** —
právne znenie a zaradenie (sprostredkovateľ / samostatný prevádzkovateľ,
právny základ, záruky prenosu) musí posúdiť prevádzkovateľ alebo právnik.
Na web sa to nedáva automaticky.

## Príjemcovia podľa kódu

| Príjemca | Načo | Aké údaje | Kedy |
| --- | --- | --- | --- |
| Supabase Inc. (hosting databázy, región EÚ – Írsko) | databáza, prihlásenie | všetky údaje objednávok a účtov | vždy |
| GoPay / Global Payments (GP webpay) / Tatra banka (tatrapay+) | platba | suma, e-mail, meno, číslo objednávky | podľa zvolenej brány |
| Resend Inc. (USA) | odoslanie vstupeniek a oznámení | e-mail, meno, obsah e-mailu s QR | vždy pri nákupe |
| SuperFaktúra / Faktero | faktúra | fakturačné údaje firmy | len firemný nákup |
| Google Ireland / Google LLC (GA4, Google Ads) | meranie a reklama | cookies, adresa stránky, nákup (suma, id objednávky) | len po súhlase s cookies |
| Meta Platforms Ireland (Pixel, Conversions API) | reklama | cookies; zo servera e-mail a telefón ako SHA-256 hash, suma, id objednávky | len po súhlase / so súhlasom s marketingom |
| TikTok Technology Ltd. (Pixel, Events API) | reklama | ako Meta | len po súhlase / so súhlasom s marketingom |
| Brevo (Sendinblue SAS, Francúzsko) | newsletter | e-mail, meno, segmenty (záujmy) | len prihlásení s potvrdeným súhlasom |
| OpenAI / Anthropic (podľa nastavenia) | AI chat podpory | text otázky zadaný návštevníkom | len keď návštevník píše do chatu |
| Organizátor podujatia | uskutočnenie podujatia | meno, e-mail, objednávka | vždy (samostatný prevádzkovateľ) |
| Meracie kódy organizátora (jeho GA4 / Pixel / TikTok) | jeho reklama | cookies, nákup na jeho podujatí | len po súhlase, len na stránke jeho podujatia |

## Prenosy mimo EÚ

Resend, Google LLC, Meta Platforms Inc., TikTok (a AI chat) môžu údaje
spracúvať v USA alebo iných tretích krajinách. Zásady by mali uviesť mechanizmus
(EU–US Data Privacy Framework, štandardné zmluvné doložky).

## Doby uchovávania, ktoré systém naozaj uplatňuje

- Logy platieb, e-mailov a konverzií: mazanie starých záznamov v nočnej údržbe (`retencia`).
- Návštevnosť podujatí: len anonymný súčet za deň, bez cookies a IP.
- Odhlásený z newslettera: riadok ostáva ako dôkaz odvolania súhlasu.

## Čo je už opravené v kóde (8. 12. 2026)

- Prístupový token objednávky sa odstráni z adresy stránky skôr, než sa načíta merací kód.
- QR kódy vstupeniek sa generujú lokálne (predtým api.qrserver.com).

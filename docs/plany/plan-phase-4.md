# Plán fáze 4: Služby a nastavení v aplikaci

Diagram: [plan-phase-4.html](plan-phase-4.html)

## Kde navázat (stav 2026-11-07)

- Fáze 3 uzavřena a pushnutá (`main` = `origin/main`). Plán fáze 4 napsán, čeká na odpovědi 36–40 a na druhý názor Codexu k T1–T9 (krok 1). Nic z kódu fáze 4 zatím nevzniklo.
- Otázky Tomášovi číslovat od 41.

## Cíl

Majitelka si v aplikaci sama spravuje služby (přidat, upravit, deaktivovat) a nastavuje rozvrh a pravidla rezervací. Každá změna se hned projeví v nabídce volných časů a zapíše se do auditního logu. Databáze odmítne neplatný rozvrh i mimo aplikaci (odložená kontrola z fáze 3). Bez blokací (fáze 6) a bez výběru místa a limitu na telefon (fáze 5).

## Požadavky fáze 4 (sloupec Fáze ve spec.md)

M-7 číselník služeb, M-8 rozvrh a nastavení (kap. 8), R-15 služba se nemaže, jen deaktivuje; kritéria R-02/AK5 (rozsah pauzy na přesun), R-03/AK3 (interval 15 min), R-05/AK5 (změna uzávěrky a nejzazšího termínu).

## Výchozí stav (ověřeno v kódu 2026-11-07)

- Modul `settings` má tabulky `weekly_schedule`, `booking_rules`, `blocks` a jen čtení (`getAvailabilitySettings`, `listBlocks`). Aplikační role `massage_runtime` smí tyto tabulky jen číst (`scripts/db/runtime-grants.sql`).
- Modul `services` má jen čtení aktivních služeb; role smí `services` jen číst.
- Kontrola `weekly_schedule_open_or_closed` zní „oba časy prázdné, nebo `opens_at < closes_at`“. Když je vyplněný jen jeden čas, porovnání s prázdnou hodnotou nedá ani ano, ani ne, a databáze takový řádek pustí (nález z review fáze 3, odloženo sem).
- Rezervace si název a cenu služby neukládá (sloupce v `bookings`: služba, začátek, konec, jméno, telefon, stav, místo). Přehled majitelky je bere ze služby. Snímek služby (R-13) je ve spec až ve fázi 5, viz otázka 37.
- Kontaktní telefon je zatím pevně v `src/texts/cs.ts` s komentářem „moves to the settings stored in the database in phase 4“, viz otázka 39.
- Auditní log zná jen `booking.created` a `booking.confirmed`.

## Otázky pro Tomáše

36. **Kritéria a rozsahy.** Souhlasíš s doplněním kritérií níže do spec.md, včetně rozsahů? Rozsahy spec zatím neurčuje (kromě pauzy 0–60). **Návrh:** ano.
    - Služba: název 1–80 znaků, popis 1–500 znaků, délka 15–240 min po 5 min, cena 0–20 000 Kč v celých korunách.
    - Rozvrh: každý den buď zavřeno, nebo od–do po 5 minutách v rozsahu 0:00–24:00, začátek před koncem.
    - Pauza na přesun i pauza u nás 0–60 min (kap. 8 uvádí rozsah u obou společně).
    - Interval začátků jen z nabídky 10, 15, 20, 30, 60 min (výběr ze seznamu, ne volné číslo).
    - Uzávěrka: celá hodina 0–23 (to už hlídá databáze). Pozor: 0 znamená „den předem do 0:00“, tedy prakticky dva dny předem.
    - Nejzazší termín 1–365 dní.
37. **Snímek služby v rezervaci (R-13) už ve fázi 4.** Od fáze 4 jde službu upravit. Bez snímku by přejmenování nebo zdražení služby přepsalo název a cenu i u starých rezervací v přehledu majitelky, a to až do fáze 5. **Návrh:** přesunout R-13 do fáze 4 (tři sloupce v rezervaci, migrace doplní stávajícím rezervacím hodnoty z jejich služby). Délka se neřeší, rezervace už má uložený konec.
38. **Znovu aktivovat službu.** M-7 říká „přidat, upravit, deaktivovat“. Když majitelka deaktivuje službu omylem, bez opětovné aktivace by ji musela založit znovu. **Návrh:** doplnit do M-7 „a znovu aktivovat“.
39. **Kontaktní telefon a limit na telefon.** Kapitola 8 je počítá mezi nastavení. Kontaktní telefon je teď pevný text v cs.ts (rozhodnutí 2026-11-06: texty upravují vývojáři). **Návrh:** kontaktní telefon přesunout do nastavení v databázi ve fázi 4 (je to údaj, ne text, a majitelka ho může chtít změnit); limit na telefon přidat až s pravidlem R-06 ve fázi 5, aby nevznikalo nastavení, které nic nedělá (spec, kap. 2: nic dopředu).
40. **Změna rozvrhu nebo služby přes existující rezervace.** Příklad: ve středu je rezervace 16:00–17:00 a Káťa zkrátí středu na 9:00–15:00. Podle R-13 rezervace zůstává beze změny. Má aplikace upozornit? **Návrh:** ve fázi 4 ne, rezervace zůstane a Káťa ji uvidí v přehledu. Upozornění se seznamem dotčených rezervací (obdoba R-14 u blokací) zapsat do spec jako návrh do fáze 6.

### Kritéria k doplnění do spec.md (otázka 36)

| ID | Kritérium | Fáze |
|---|---|---|
| M-7/AK1 | Majitelka přidá službu (název, popis, délka, cena); nová služba se hned nabízí klientům. | 4 |
| M-7/AK2 | Úprava služby se hned projeví v nabídce. Délka 15 a 240 min projde, 10, 245 a 17 min ne; cena 0 a 20 000 Kč projde, −1 a 20 001 ne; prázdný název ne. | 4 |
| M-7/AK3 | Úpravy služeb a nastavení smí jen přihlášená majitelka; bez přihlášení nebo s cizím Origin server vrátí chybu a nic nezmění. | 4 |
| R-15/AK1 | Deaktivovaná služba se klientům nenabídne a odeslání na ni neprojde ani ze starého formuláře; existující rezervace na ni zůstanou. | 4 |
| R-15/AK2 | Službu nejde smazat ani přímo v databázi pod účtem aplikace. | 4 |
| M-8/AK1 | Změna pracovní doby dne (např. středa 10:00–18:00) se hned projeví v nabídce; zavření dne nabídku toho dne vyprázdní. | 4 |
| M-8/AK2 | Den s vyplněným jen jedním časem nebo se začátkem, který není před koncem, se neuloží; databáze ho odmítne i mimo aplikaci. | 4 |
| M-8/AK3 | Pauza u nás 0 a 60 min projde, 61 a −1 ne; interval mimo nabídku neprojde; nejzazší termín 1 a 365 projde, 0 a 366 ne. | 4 |
| M-8/AK4 | (podle otázky 39) Změna kontaktního telefonu se projeví na obrazovce potvrzení rezervace; neplatný formát se neuloží. | 4 |
| L-1/AK4 | Změna služby, rozvrhu a pravidel zapíše auditní záznam se stavem před a po, jen se změněnými hodnotami, ve stejné transakci; uložení beze změny nezapíše nic. | 4 |
| R-13/AK1 | (podle otázky 37) Rezervace si při vzniku uloží název, délku a cenu služby; pozdější úprava služby je nezmění. | 4 |

Stávající kritéria fáze 4 zůstávají: R-02/AK5, R-03/AK3, R-05/AK5.

## Technická rozhodnutí (Claude; druhý názor Codexu v kroku 1)

- **T1 Služby (M-7, R-15):** v modulu `services` operace přidat, upravit, deaktivovat (a podle otázky 38 aktivovat). Kontrola vstupu Zod schématem v `contracts.ts`, kódy chyb (`SERVICE_INVALID`, `SERVICE_NOT_FOUND`). Smazání neexistuje v kódu ani v právech: role `massage_runtime` dostane k `services` jen `INSERT, UPDATE`, ne `DELETE` (R-15/AK2 ověří test pod rolí aplikace).
- **T2 Nastavení (M-8):** v modulu `settings` operace „uložit rozvrh“ (všech 7 dnů najednou) a „uložit pravidla“. Role dostane `UPDATE` na `weekly_schedule` a `booking_rules`, ne `INSERT` ani `DELETE` (počet řádků se nemění). Rozvrh se ukládá celý, aby nevznikl stav s půlkou změn.
- **T3 Dvě vrstvy kontroly:** rozsahy z otázky 36 hlídá Zod (srozumitelná chyba ve formuláři) i kontrola v databázi (pojistka mimo aplikaci, stejně jako překryv v R-01/AK6). Nová migrace 0006 zpřísní kontroly služeb a pravidel a nahradí kontrolu rozvrhu tvarem „oba časy prázdné, nebo oba vyplněné a začátek před koncem“ (odložená oprava z fáze 3).
- **T4 Data na Neonu před migrací 0006:** `npm run db:setup-deployed` nejdřív spočítá řádky, které by novým kontrolám nevyhověly, a při nálezu skončí bez změny (stejný postup jako kontrola překryvů ve fázi 3). Testovací databáze s porušujícím řádkem ověří, že migrace selže celá.
- **T5 Souběh se rezervací:** uložení služby, rozvrhu i pravidel si vezme stejný zámek `pg_advisory_xact_lock` jako vytvoření rezervace. Rezervace se tak nikdy nepotvrdí podle pravidel, která mezitím přestala platit (např. deaktivace služby ve stejnou chvíli jako odeslání). Jedna majitelka, málo změn, zámek nic nezpomalí.
- **T6 Audit (L-1/AK4):** nové druhy záznamu `service.created`, `service.updated`, `service.deactivated`, (`service.activated`), `schedule.updated` (jeden záznam na změněný den), `rules.updated`. Před a po jen změněné hodnoty jako kódy a čísla; český čitelný výpis je M-9 ve fázi 6. Zápis ve stejné transakci přes `recordAudit(tx, …)`.
- **T7 Obrazovky:** `/sprava/sluzby` (seznam všech služeb včetně neaktivních, formulář nové služby, úprava, deaktivace) a `/sprava/nastaveni` (7 řádků rozvrhu se zaškrtávátkem „zavřeno“, pravidla; interval jako výběr ze seznamu). Formuláře fungují bez JavaScriptu (serverové akce), každá akce ověří přihlášení na serveru (Z-2) a Origin (Z-3). Odkazy ze `/sprava`. Texty v cs.ts, vzhled až ve fázi 8.
- **T8 Snímek služby (podle otázky 37):** sloupce `service_name`, `service_duration_minutes`, `service_price_czk` v `bookings`, migrace doplní stávajícím rezervacím hodnoty z jejich služby, přehled majitelky a potvrzení čtou snímek. Žádná nová kolona navíc (spec, kap. 2).
- **T9 Kontaktní telefon (podle otázky 39):** sloupec `contact_phone` v tabulce `booking_rules` by míchal pravidla rezervací s kontaktem, proto nová jednořádková tabulka `contact` (vlastník `settings`, role jen `SELECT, UPDATE`). Formát stejný jako u telefonu klienta (R-08 je ve fázi 5; kontrola formátu se napíše teď a fáze 5 ji použije).
- **Testy, které mění společná nastavení:** rozvrh a pravidla jsou jeden řádek pro celou aplikaci. Testy, které je mění, budou v jednom souboru, poběží za sebou a po sobě vrátí výchozí hodnoty; ostatní testy dostanou výchozí hodnoty (dnes pravidla mění jen `availability.test.ts`, ten se k tomu připojí).

## Hotovo, když (kontroluje skript, ne dojem)

1. `npm run check` zelený lokálně i v CI, uzavřené fáze 1–3 dál procházejí.
2. `npm run check:requirements -- --phase 4` projde: každý požadavek a kritérium fáze 4 má procházející test.
3. Integrační testy pod rolí aplikace: smazání služby odmítnuto, neplatný rozvrh a pravidla mimo rozsah odmítnuty databází i mimo aplikaci.
4. Integrační testy změn nastavení přes nabídku i odeslání: R-02/AK5, R-03/AK3, R-05/AK5, M-8/AK1, R-15/AK1.
5. Playwright lokálně: majitelka přidá službu, změní pracovní dobu dne a deaktivuje službu; klientská stránka změnu hned ukáže.
6. Vložená chyba do každé nové kontroly (rozsah, audit, zámek, právo DELETE) nějaký test chytí; ověřím na vzorku a zapíšu.
7. Na veřejné adrese projdou testy jen pro čtení a Tomáš ručně ověří změnu nastavení v nabídce.

## Kroky

| # | Krok | Typ | Co se děje | Hotovo, když |
|---|---|---|---|---|
| 1 | Rozhodnutí a kritéria | čeká na Tomáše | Odpovědi 36–40, kritéria do spec.md, druhý názor Codexu k T1–T9. | Kritéria ve spec.md, rozhodnutí v tomto plánu |
| 2 | Dokumentace | ověřování | Context7: Next.js (serverové akce s formulářem, obnovení stránky po změně při `cacheComponents`), Drizzle (update, vlastní migrace), Zod (čísla, výčty, časy), PostgreSQL (změna kontroly, čas 24:00 v typu `time`). | Fakta v decisions.md |
| 3 | Oprava kontroly rozvrhu a migrace | práce | Migrace 0006 (rozvrh, rozsahy), kontrola starých dat v `db:setup-deployed`, test „selže celá“. | Test odmítnutí i mimo aplikaci, lokální commit |
| 4 | Služby | práce | Přidat, upravit, deaktivovat (aktivovat), práva bez DELETE, audit, zámek. | Integrační testy M-7, R-15, L-1/AK4; commit |
| 5 | Nastavení | práce | Uložit rozvrh a pravidla (kontaktní telefon), práva UPDATE, audit, zámek. | Integrační testy M-8, R-02/AK5, R-03/AK3, R-05/AK5; commit |
| 6 | Snímek služby | práce | Podle otázky 37: sloupce v rezervaci, migrace s doplněním, čtení ze snímku. | Test R-13/AK1; commit |
| 7 | Obrazovky správy | práce | `/sprava/sluzby`, `/sprava/nastaveni`, odkazy, texty v cs.ts. | Build projde; commit |
| 8 | Testy a kontrola | ověřování | Playwright lokálně, `--phase 4`, vložené chyby na vzorku. | Vše zelené, vložené chyby chycené |
| 9 | Databáze na internetu | čeká na Tomáše | `npm run db:setup-deployed` (kontrola dat, migrace 0006–0007, práva). | Skript skončí ✔ |
| 10 | Push a nasazení | čeká na Tomáše | Push na „push“, CI, Vercel. | CI zelené, Vercel nasadil |
| 11 | Ověření na internetu | čeká na Tomáše | Testy jen pro čtení; Tomáš změní pracovní dobu dne, ověří nabídku a vrátí ji. | Testy projdou, Tomáš potvrdí |
| 12 | Review Codexem | ověřování | Rozsahy a hranice, práva, audit, souběh, odchylky od spec, nadbytečný kód. | Žádný otevřený nález vysoké závažnosti |
| 13 | Schválení fáze | čeká na Tomáše | Shrnutí, důkazy, `--phase 4`. | Tomášovo OK, „Uzavřené fáze: 1, 2, 3, 4.“ |

## Commity

Lokální commit po každém kroku 3–7 se zelenou kontrolou. Push až po kroku 9 (kód potřebuje migrace 0006 a dál na Neonu).

## Rizika

- Testy mění společná nastavení: test, který zapomene vrátit výchozí hodnoty, rozbije jiné testy náhodně podle pořadí. Proto jeden soubor, běh za sebou, vrácení v `afterEach` a kontrola výchozích hodnot na začátku ostatních souborů.
- Migrace 0006 selže, pokud data na Neonu nevyhoví novým kontrolám (např. služba z fáze 2 s cenou mimo rozsah). Proto kontrola předem (T4).
- Majitelka si může nastavit pracovní dobu přes noční hodiny, takže poprvé půjde narazit na hodinu přechodu času (2:00–3:00). Ochrana z fáze 3 (R-16/AK4) to pokrývá, při rozvrhu přes noc ji ověří test.
- Úprava služby bez snímku (pokud otázka 37 dopadne „ne“) přepíše historii v přehledu majitelky až do fáze 5.

## Čas (jen pro nás)

| Krok | Začátek | Konec | Poznámka |
|---|---|---|---|
| | | | |

# Plán fáze 4: Služby a nastavení v aplikaci

Diagram: [plan-phase-4.html](plan-phase-4.html)

## Kde navázat (stav 2026-11-08)

- Fáze 3 uzavřena a pushnutá (`main` = `origin/main`). Plán fáze 4 napsán (commit `8ba1075`, jen lokálně).
- Tomáš odpověděl (2026-11-07): 36 souhlas, uzávěrka v hodině 0 musí být na obrazovce vysvětlená; 37 souhlas; 38 souhlas a navíc „aby šla i smazat“ (otázka 41); 39 souhlas; 40 souhlas s odkladem, pokud to později nebude předělávka („děláme úpravy, ne záplaty“).
- Druhý názor Codexu k plánu hotový (odpověď ve scratchpadu `codex-2026-11-07-phase4-plan`, mimo repozitář), nálezy ověřené v kódu a promítnuté níže.
- 41 souhlas (2026-11-07). Krok 1 hotový: kritéria, R-13 do fáze 4, nové znění R-15 a M-7, M-10 (upozornění, fáze 6) a rozhodnutí zapsány do spec.md; `check:requirements --phase 4` vypisuje 8 požadavků bez testu (seznam práce), bez `--phase 4` projde.
- Krok 2 hotový (fakta v decisions.md). Krok 3 hotový (`febf419`): migrace 0006, kontroly rozvrhu, pravidel a služeb v databázi, hláška `db:setup-deployed` při datech porušujících novou kontrolu. Krok 4 hotový (`c32cc65`): snímek služby (migrace 0007 s kontrolou délky), opakované odeslání nejdřív podle `formToken`, zámek `lockAvailabilityWrites` v `src/db`, testy se sdílenými daty `shared-*` běží až po ostatních. Krok 5 hotový (`38e1f97`): správa služeb včetně smazání nepoužité služby, práva, audit jen změněných hodnot. Krok 6 hotový (`c062435`): uložení rozvrhu, pravidel a kontaktu (migrace 0008, tabulka `contact`), práva UPDATE. `npm run check` 341 testů zelených. Vložené chyby chycené: délka služby do 245, vypnutý audit úpravy služby i rozvrhu, nabídka neaktivních služeb, stejný začátek a konec dne, pauza do 61, libovolný formát telefonu, opakované odeslání až po kontrole služby.
- Zámek u služeb a nastavení: test souběhu rozdíl neprokáže, protože výsledek bez zámku odpovídá pořadí „rezervace první“. Zámek zůstává jako levná jistota pořadí; zmínit v review (krok 12).
- Krok 7 hotový (`f958a9e`, 2026-11-08): stránky `/sprava/sluzby` a `/sprava/nastaveni`, navigace správy, serverové akce v `src/app/sprava/admin-actions.ts` (Origin, přihlášení, technický log), věta s příkladem u uzávěrky, kontaktní telefon na potvrzení z databáze. Časy rozvrhu jsou textová pole, protože pole typu čas v prohlížeči neumí 24:00.
- Krok 8 hotový (2026-11-08): `tests/e2e/owner-settings.spec.ts` (7 testů, jen lokálně s testovací databází). Nález v mém kódu opravený: klíč formuláře podle uložených hodnot po uložení formulář vytvořil znovu a smazal hlášku „Uloženo.“ (4 testy padaly). Playwright lokálně 19 prošlo, 1 přeskočený záměrně (jen proti Vercelu). `npm run check` 341 testů, `--phase 4` projde, `check:build-output` ok. Vložená chyba „bez kontroly Origin v akcích správy“ chycená.
- Kroky 9–10 hotové (2026-11-08): Tomáš spustil `npm run db:setup-deployed` (migrace 0006–0008 na Neonu bez nálezu v datech), push `4a5129d` na jeho „push“ (otázka 42), CI zelené (run 42453574578), Vercel nasadil (`/sprava/sluzby` odpovídá 200, `/api/health` app ok, database ok). Krok 11 částečně: Playwright jen pro čtení proti veřejné adrese 7/7.
- Krok 11 hotový (2026-11-08): Tomáš měnil pracovní dobu na veřejném webu, nabídka ji sleduje (veřejný web četl i Claude: středa 9:00–19:00, čtvrtek jen 9:00 = Tomášovy pokusné hodnoty). „Už to funguje.“
- **Nález (střední), otázka 44 (vyřešeno níže):** formuláře správy po chybě vrátí všechna pole na hodnoty z načtení stránky (React: po „úspěšné“ akci resetuje neřízená pole; naše akce chybu vrací jako výsledek). U rozvrhu: odškrtnutý zavřený den bez časů → obecná chyba nahoře a „Zavřeno“ se samo znovu zaškrtne; Tomáš kvůli tomu nepoznal, že v pátku chybí začátek. Ověřeno lokálním pokusem a dokumentací Reactu (react.dev, form, action). Návrh opravy: (1) při chybě ukázat odeslané hodnoty ve všech formulářích správy, (2) chyba rozvrhu u konkrétního dne („Pátek: vyplňte čas od a do, nebo zaškrtněte Zavřeno.“), (3) zavřený den si pamatuje poslední časy (změna databáze: sloupec zavřeno), (4) testy v prohlížeči pro tyto případy. Menší varianta: 1, 2, 4. Pak push, nasazení, kontrola Tomášem.
- **Otázka 44: Tomáš 2026-11-08 „b“ = celá oprava 1–4.** Hotovo lokálně (krok 11a): migrace 0009 (sloupec `closed`, stávající dny bez časů = zavřené), zavřený den si pamatuje časy (M-8/AK6), formuláře správy po chybě ukážou odeslané hodnoty (M-7/AK5, M-8/AK7), chyba rozvrhu u každého dne (`checkSchedule` v modulu `settings`, kódy `DAY_TIMES_MISSING`, `DAY_TIME_FORMAT`, `CLOSES_BEFORE_OPENS`). Nález při testu: `<select>` (interval, uzávěrka) po chybě React vrátil na uloženou hodnotu, oprava `key` (decisions.md). Vložené chyby chycené: formulář bez odeslaných hodnot („Zavřeno“ se znovu zaškrtne), zavřený den zapomene časy, výběr bez `key`. Nález (nízká) opravený: `runtime-role.test.ts` vkládal rezervaci na „zítra“ a kolidoval se zbytky testů v prohlížeči. `npm run check` 366 testů, `--phase 4` projde, Playwright lokálně 23 + 1 přeskočený, `check:build-output` ok.
- Na Neon a Vercel: Tomáš spustí `npm run db:setup-deployed` (migrace 0009) a hned push. Mezi migrací a nasazením stará verze neumí zavřít den (kontrola chce `closed`), Tomáš mezitím rozvrh nemění. Pak Tomáš ověří na webu svůj případ (den bez začátku → hláška u dne, „Zavřeno“ zůstane odškrtnuté).
- **Krok 12 hotový (2026-11-08, před pushem):** review Codexem nad celým kódem fáze 4 (zadání a odpověď ve scratchpadu `codex-2026-11-08-phase4-review`, mimo repozitář; 65 573 tokenů). Ověřeno a opraveno: (a) audit rozvrhu neviděl změnu časů zavřeného dne a (b) zapisoval i nezměněný konec, protože začátek a konec byly v jedné hodnotě `hours` → nově `closed`, `opensAt`, `closesAt` zvlášť, zapisují se jen změněné (L-1/AK4). Pozor pro M-9 (fáze 6): v auditu na Neonu jsou starší záznamy rozvrhu ve tvaru `hours`. (c) akce rozvrhu kontrolovala dny dřív než přihlášení → nejdřív `saveSchedule` (přihlášení), podrobnosti dnů až po jeho odmítnutí; test v prohlížeči s vypršelým přihlášením, vložená chyba chycená. Odmítnuto: „Zod počítá délku v UTF-16“ (ověřeno spuštěním: Zod 4.6.7 pustí 41 i 80 emoji, 81 ne, tedy znaky jako `char_length`); „test práv služeb nic neupraví“ (práva PostgreSQL kontroluje před provedením bez ohledu na počet řádků, test tedy práva prokazuje). Zámek: Codex souhlasí, že je obhajitelný. `npm run check` 366, Playwright 24 + 1 přeskočený.
- Nasazení opravy hotové (2026-11-08): Tomáš spustil `npm run db:setup-deployed` (migrace 0009 bez nálezu v datech), push `d7a8196` na jeho „push“ (otázka 45), Vercel nasadil (`/api/health` app ok, database ok). Tomáš na webu ověřil svůj případ: sobota bez začátku → hláška u soboty, „Zavřeno“ zůstalo odškrtnuté, „Do“ zůstalo vyplněné; pak sobotu zase zavřel. CI (run 42467427891) dvakrát spadlo před testy: stažení gitleaks z GitHub Releases vracelo 504 (i odjinud a u jiných projektů). Nález (nízká): CI závisí na dostupnosti GitHub Releases.
- Otázka 46: Tomáš „pokračuj“ = schválení fáze 4 s podmínkou zeleného CI. Otázka 47: „pokračuj“ = opakované stahování gitleaks v CI (`--retry 6 --retry-delay 20`, commit `9222910`, pushnuto na „push“, otázka 48). CI run 42471517439 přesto spadl: 7× 504 během 2 minut. Otázka 49: zatím čekat, gitleaks jinou cestou nestahovat.
- **Fáze 4 uzavřena (2026-11-08):** stažení gitleaks zase prošlo, CI run 42471517439 (pokus 2, `9222910`) zelené, „Uzavřené fáze: 1, 2, 3, 4.“ ve spec.md. Další: fáze 5 (nový plán). Otázky číslovat od 50.
- (Splněno) Další: až stažení gitleaks z GitHub Releases projde (`curl -sS -o NUL -w "%{http_code}" -L https://github.com/gitleaks/gitleaks/releases/download/v8.30.1/gitleaks_8.30.1_linux_x64.tar.gz` vrátí 200), `gh run rerun 42471517439`; při zeleném CI zapsat „Uzavřené fáze: 1, 2, 3, 4.“ do spec.md, commit, push na Tomášovo „push“. Otázky číslovat od 50.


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

41. **Smazání služby.** Spec R-15 dnes říká „Službu nelze smazat, jen deaktivovat“. Smazání služby, která už má rezervace, by rozbilo jejich historii. **Návrh:** smazat jde jen služba, na kterou neexistuje žádná rezervace v žádném stavu (ani zrušená), typicky omylem založená. Službu s rezervacemi jde jen deaktivovat. Hlídá to databáze (cizí klíč rezervace → služba odmítne smazání), aplikace odmítnutí převede na hlášku „Službu už někdo rezervoval, můžete ji jen vypnout“. Rezervace se nikdy nemažou (aplikace na to nemá právo), takže „žádná rezervace v databázi“ znamená „nikdy nebyla rezervovaná“. Změna R-15 ve spec.

### Odpovědi Tomáše (2026-11-07)

- 36 souhlas. Uzávěrka: na obrazovce nastavení bude u hodiny věta s příkladem spočítaným z právě zvolené hodnoty, např. „Rezervaci na středu lze poslat nejpozději v úterý do 18:00“, u hodiny 0 „…nejpozději v pondělí do 24:00“. Kritérium M-8/AK5.
- 37 souhlas: snímek služby (R-13) ve fázi 4; krok se přesouvá před úpravy služeb (nález Codexu, viz T8).
- 38 souhlas: znovu aktivovat. Smazání viz otázka 41.
- 39 souhlas.
- 40 odklad do fáze 6 bez předělávky: upozornění patří do modulu `bookings` (vlastní rezervace a už smí číst `settings`). Ve fázi 6 přibude jeho operace „které rezervace by navrhovaný rozvrh vyřadil“ a stránka nastavení ji zavolá před uložením. Uložení rozvrhu z fáze 4 (operace v `settings`) zůstane, jak je; `settings` nesmí volat `bookings` (kruh). Codex došel ke stejnému závěru. Zapsat do spec jako návrh do fáze 6.

### Kritéria k doplnění do spec.md (otázka 36)

| ID | Kritérium | Fáze |
|---|---|---|
| M-7/AK1 | Majitelka přidá službu (název, popis, délka, cena); nová služba se hned nabízí klientům. | 4 |
| M-7/AK2 | Úprava služby se hned projeví v nabídce. Délka 15 a 240 min projde, 10, 245 a 17 min ne; cena 0 a 20 000 Kč projde, −1 a 20 001 ne; prázdný název ne. | 4 |
| M-7/AK3 | Úpravy služeb a nastavení smí jen přihlášená majitelka; bez přihlášení nebo s cizím Origin server vrátí chybu a nic nezmění. | 4 |
| M-7/AK4 | Deaktivovanou službu jde znovu aktivovat; pak se zase nabízí. | 4 |
| R-15/AK1 | Deaktivovaná služba se klientům nenabídne a odeslání na ni neprojde ani ze stránky načtené před deaktivací; existující rezervace na ni zůstanou. | 4 |
| R-15/AK2 | (podle otázky 41) Službu s jakoukoli rezervací (i zrušenou) nejde smazat, ani přímo v databázi pod účtem aplikace; službu bez rezervací smazat jde. | 4 |
| R-15/AK3 | Opakované odeslání formuláře (F-6/AK3) vrátí původní rezervaci i poté, co majitelka službu mezitím deaktivovala nebo upravila. | 4 |
| M-8/AK1 | Změna pracovní doby dne (např. středa 10:00–18:00) se hned projeví v nabídce; zavření dne nabídku toho dne vyprázdní. | 4 |
| M-8/AK2 | Den s vyplněným jen jedním časem, se začátkem, který není před koncem, s časem mimo krok 5 minut nebo se sekundami se neuloží; databáze ho odmítne i mimo aplikaci. 0:00–24:00 projde. | 4 |
| M-8/AK3 | Pauza u nás 0 a 60 min projde, 61 a −1 ne; interval mimo nabídku neprojde; nejzazší termín 1 a 365 projde, 0 a 366 ne. Totéž odmítne i databáze. | 4 |
| M-8/AK4 | Změna kontaktního telefonu se projeví na obrazovce potvrzení rezervace; neplatný formát se neuloží. | 4 |
| M-8/AK5 | U uzávěrky obrazovka nastavení ukáže větu s příkladem pro zvolenou hodinu („Rezervaci na středu lze poslat nejpozději v úterý do 18:00“; u hodiny 0 „v pondělí do 24:00“). | 4 |
| L-1/AK4 | Změna služby (včetně aktivace, deaktivace a smazání), rozvrhu, pravidel a kontaktu zapíše auditní záznam se stavem před a po, jen se změněnými hodnotami, ve stejné transakci; uložení beze změny nezapíše nic; když selže zápis auditu, změna se neuloží. | 4 |
| R-13/AK1 | Rezervace si při vzniku uloží název, délku a cenu služby; pozdější úprava služby je nezmění v přehledu majitelky ani na potvrzení. | 4 |

Stávající kritéria fáze 4 zůstávají: R-02/AK5, R-03/AK3, R-05/AK5.

## Technická rozhodnutí (Claude; druhý názor Codexu v kroku 1)

- **T1 Služby (M-7, R-15):** v modulu `services` operace přidat, upravit, deaktivovat (a podle otázky 38 aktivovat). Kontrola vstupu Zod schématem v `contracts.ts`, kódy chyb (`SERVICE_INVALID`, `SERVICE_NOT_FOUND`). Role `massage_runtime` dostane k `services` `INSERT, UPDATE` a podle otázky 41 i `DELETE` (viz T10; R-15/AK2 ověří test pod rolí aplikace).
- **T2 Nastavení (M-8):** v modulu `settings` operace „uložit rozvrh“ (všech 7 dnů najednou) a „uložit pravidla“. Role dostane `UPDATE` na `weekly_schedule` a `booking_rules`, ne `INSERT` ani `DELETE` (počet řádků se nemění). Rozvrh se ukládá celý, aby nevznikl stav s půlkou změn.
- **T3 Dvě vrstvy kontroly:** rozsahy z otázky 36 hlídá Zod (srozumitelná chyba ve formuláři) i kontrola v databázi (pojistka mimo aplikaci, stejně jako překryv v R-01/AK6). Nová migrace 0006 zpřísní kontroly služeb a pravidel a nahradí kontrolu rozvrhu tvarem „oba časy prázdné, nebo oba vyplněné a začátek před koncem“ (odložená oprava z fáze 3).
- **T4 Data na Neonu před migrací 0006:** `npm run db:setup-deployed` nejdřív spočítá řádky, které by novým kontrolám nevyhověly, a při nálezu skončí bez změny (stejný postup jako kontrola překryvů ve fázi 3). Testovací databáze s porušujícím řádkem ověří, že migrace selže celá.
- **T5 Souběh se rezervací:** uložení služby, rozvrhu i pravidel si vezme stejný zámek `pg_advisory_xact_lock` jako vytvoření rezervace. Rezervace se tak nikdy nepotvrdí podle pravidel, která mezitím přestala platit (např. deaktivace služby ve stejnou chvíli jako odeslání). Jedna majitelka, málo změn, zámek nic nezpomalí.
- **T6 Audit (L-1/AK4):** nové druhy záznamu `service.created`, `service.updated`, `service.deactivated`, (`service.activated`), `schedule.updated` (jeden záznam na změněný den), `rules.updated`. Před a po jen změněné hodnoty jako kódy a čísla; český čitelný výpis je M-9 ve fázi 6. Zápis ve stejné transakci přes `recordAudit(tx, …)`.
- **T7 Obrazovky:** `/sprava/sluzby` (seznam všech služeb včetně neaktivních, formulář nové služby, úprava, deaktivace) a `/sprava/nastaveni` (7 řádků rozvrhu se zaškrtávátkem „zavřeno“, pravidla; interval jako výběr ze seznamu). Formuláře fungují bez JavaScriptu (serverové akce), každá akce ověří přihlášení na serveru (Z-2) a Origin (Z-3). Odkazy ze `/sprava`. Texty v cs.ts, vzhled až ve fázi 8.
- **T8 Snímek služby (podle otázky 37):** sloupce `service_name`, `service_duration_minutes`, `service_price_czk` v `bookings`, migrace doplní stávajícím rezervacím hodnoty z jejich služby, přehled majitelky a potvrzení čtou snímek. Žádná nová kolona navíc (spec, kap. 2).
- **T9 Kontaktní telefon (podle otázky 39):** sloupec `contact_phone` v tabulce `booking_rules` by míchal pravidla rezervací s kontaktem, proto nová jednořádková tabulka `contact` (vlastník `settings`, role jen `SELECT, UPDATE`). Formát stejný jako u telefonu klienta (R-08 je ve fázi 5; kontrola formátu se napíše teď a fáze 5 ji použije).
- **Testy, které mění společná nastavení:** rozvrh a pravidla jsou jeden řádek pro celou aplikaci.

### Doplněno po druhém názoru Codexu (2026-11-07, ověřeno v kódu)

- **T8 opraveno (vysoká):** v `createBooking` (`src/modules/bookings/api.ts:83–91`) se dnes nejdřív hledá aktivní služba a teprve potom již uložená rezervace podle `formToken`. Po deaktivaci služby by opakované odeslání vrátilo chybu místo uložené rezervace; po přejmenování by shrnutí ukázalo nový název. Oprava: pod zámkem nejdřív hledat rezervaci podle `formToken` a vrátit její snímek, aktivní službu ověřovat jen u nové rezervace. Kritérium R-15/AK3.
- **T8 pořadí (vysoká):** snímek musí vzniknout dřív, než jde službu upravit, jinak migrace doplní starým rezervacím už upravený název a cenu. Krok „Snímek služby“ je proto před krokem „Služby“. Migrace doplní snímek z dosavadní služby (zatím ji nikdo neupravoval, jen migrace) a sloupce budou povinné. Délku ve snímku migrace porovná s `konec − začátek` rezervace; rozdíl znamená, že něco nesedí, a migrace skončí chybou místo tichého doplnění.
- **Nasazení (vysoká):** po migraci na Neonu a před nasazením nového kódu by stará verze na Vercelu nevyplnila povinné sloupce snímku a rezervace by selhala. Pro ukázku přijímám krátké okno: `db:setup-deployed` a hned push, Tomáš během něj nerezervuje. Zapsáno do kroku 9.
- **T5 opraveno (střední):** zámek je dnes funkce `lockBookingWrites` v repository modulu `bookings`. Kdyby ji volaly `services` a `settings`, vznikl by kruh (bookings už na nich závisí, A-6). Zámek se přesune do `src/db/transaction.ts` jako infrastruktura (není to dotaz na tabulku) a každý modul ho zavolá ze svého `db/repository.ts`. Pořadí v každé operaci: zámek → načtení → kontrola → změna a audit → konec transakce, izolace READ COMMITTED. Úprava textu architecture.md (Data a transakce). Testy obou směrů: rezervace souběžně s deaktivací služby, se změnou délky a se změnou rozvrhu.
- **T3 zpřesněno (střední):** kontrola času v rozvrhu i ve formuláři: krok 5 minut, bez sekund; název bez okrajových mezer (prázdný po oříznutí neprojde); délka textu ve znacích stejně v Zod i v databázi (`char_length`). Jedna tabulka testovacích případů pro obě vrstvy (aplikace i přímé SQL). Kritérium M-8/AK2.
- **T6 doplněno (střední):** událost `contact.updated` a `service.deleted`; hodnoty před a po zůstávají jako text (čísla převedená na text, zavřený den jako `closed`), jak to dnes umí `AuditEntry`. Test i pro selhání zápisu auditu (L-1/AK4).
- **T10 Smazání služby (podle otázky 41):** operace v `services`, bez předběžného dotazu do `bookings`; rozhoduje cizí klíč (výchozí chování odmítne smazání, žádné kaskádové mazání). Chybu cizího klíče (kód 23503) převede `services` na `SERVICE_IN_USE`. Role dostane k `services` právo `DELETE`. Testy: služba bez rezervací, s čekající, potvrzenou a zrušenou rezervací, souběh s vytvořením rezervace (zámek T5).
- **T9 zpřesněno (nízká):** kontaktní telefon v českém formátu: nepovinné `+420`, pak 9 číslic, mezery povolené. Tabulka `contact` s jedním řádkem (kontrola `id = 1`, výchozí hodnota v migraci); chybějící řádek = rozbitá databáze, stejně jako u pravidel.
- **Testy a společná nastavení (střední, ověřeno):** Vitest pouští testovací soubory souběžně (v `vitest.config.mts` není `fileParallelism: false`), takže soubor, který mění pravidla, může rozhodit jiný soubor, který je zrovna čte. To platí už dnes pro `availability.test.ts`. Testy měnící nastavení poběží zvlášť, po ostatních (samostatný běh Vitestu, nebo vlastní testovací databáze). Volbu udělám v kroku 2 podle dokumentace Vitestu a ověřím ji pěti opakovanými běhy.
- **„Hned“ v nabídce (střední, částečně):** v `src/` dnes není `use cache` (ověřeno hledáním), klientská stránka se počítá při každém požadavku. „Hned“ znamená: další načtení stránky ukáže změnu a odeslání ze stránky načtené před změnou kontroluje server podle nových pravidel (R-15/AK1, M-8/AK1). Test dvou otevřených stránek je v Playwrightu.
- **Opraveno ve znění (nízká):** „vložená chyba do každé kontroly“ → vypíšu všechny provedené vložené chyby; riziko „rozvrh přes noc“ přeformulováno na rozvrh od 0:00 (např. 0:00–4:00 v den přechodu času).
- **Shoda:** T1, T2, dvě vrstvy kontrol (T3), společný zámek (T5) a samostatná tabulka kontaktu (T9) jsou přiměřené; upozornění z otázky 40 patří do `bookings` a fázi 4 neovlivní.
- **Odmítnuto:** „mazat zatím nepovolit“ (rozhoduje Tomáš, otázka 41; Codexovu výhradu „FK nepozná, že rezervace kdysi byla“ řeší to, že aplikace rezervace mazat nesmí, ověřeno v `scripts/db/runtime-grants.sql:10`).

## Hotovo, když (kontroluje skript, ne dojem)

1. `npm run check` zelený lokálně i v CI, uzavřené fáze 1–3 dál procházejí.
2. `npm run check:requirements -- --phase 4` projde: každý požadavek a kritérium fáze 4 má procházející test.
3. Integrační testy pod rolí aplikace: smazání služby s rezervacemi odmítnuto, neplatný rozvrh a pravidla mimo rozsah odmítnuty databází i mimo aplikaci.
4. Integrační testy změn nastavení přes nabídku i odeslání: R-02/AK5, R-03/AK3, R-05/AK5, M-8/AK1, R-15/AK1.
5. Playwright lokálně: majitelka přidá službu, změní pracovní dobu dne a deaktivuje službu; klientská stránka změnu hned ukáže.
6. Vložené chyby (rozsah o 1, audit vypnutý, zámek vypnutý, opakované odeslání až po kontrole služby, snímek čtený ze služby) nějaký test chytí; vypíšu všechny provedené a výsledek zapíšu.
7. Na veřejné adrese projdou testy jen pro čtení a Tomáš ručně ověří změnu nastavení v nabídce.

## Kroky

| # | Krok | Typ | Co se děje | Hotovo, když |
|---|---|---|---|---|
| 1 | Rozhodnutí a kritéria | čeká na Tomáše | Odpovědi 36–40, kritéria do spec.md, druhý názor Codexu k T1–T9. | Kritéria ve spec.md, rozhodnutí v tomto plánu |
| 2 | Dokumentace | ověřování | Context7: Next.js (serverové akce s formulářem, obnovení stránky po změně při `cacheComponents`), Drizzle (update, vlastní migrace), Zod (čísla, výčty, časy), PostgreSQL (změna kontroly, čas 24:00 v typu `time`). | Fakta v decisions.md |
| 3 | Oprava kontroly rozvrhu a migrace | práce | Migrace 0006 (rozvrh, rozsahy), kontrola starých dat v `db:setup-deployed`, test „selže celá“. | Test odmítnutí i mimo aplikaci, lokální commit |
| 4 | Snímek služby a zámek | práce | Sloupce snímku v rezervaci, migrace s doplněním a kontrolou délky, opakované odeslání nejdřív podle `formToken`, zámek přesunout do `src/db`. | Testy R-13/AK1, R-15/AK3 (část bez deaktivace); commit |
| 5 | Služby | práce | Přidat, upravit, deaktivovat, aktivovat, smazat nepoužitou (otázka 41), práva, audit, zámek. | Integrační testy M-7, R-15, L-1/AK4; commit |
| 6 | Nastavení | práce | Uložit rozvrh, pravidla a kontaktní telefon, práva UPDATE, audit, zámek, testy nastavení zvlášť. | Integrační testy M-8, R-02/AK5, R-03/AK3, R-05/AK5; commit |
| 7 | Obrazovky správy | práce | `/sprava/sluzby`, `/sprava/nastaveni`, odkazy, texty v cs.ts. | Build projde; commit |
| 8 | Testy a kontrola | ověřování | Playwright lokálně, `--phase 4`, vložené chyby na vzorku. | Vše zelené, vložené chyby chycené |
| 9 | Databáze na internetu | čeká na Tomáše | `npm run db:setup-deployed` (kontrola dat, migrace, práva) a hned potom push: do nasazení nového kódu rezervace na webu nefunguje (snímek služby), Tomáš mezitím nerezervuje. | Skript skončí ✔ |
| 10 | Push a nasazení | čeká na Tomáše | Push na „push“, CI, Vercel. | CI zelené, Vercel nasadil |
| 11 | Ověření na internetu | čeká na Tomáše | Testy jen pro čtení; Tomáš změní pracovní dobu dne, ověří nabídku a vrátí ji. | Testy projdou, Tomáš potvrdí |
| 12 | Review Codexem | ověřování | Rozsahy a hranice, práva, audit, souběh, odchylky od spec, nadbytečný kód. | Žádný otevřený nález vysoké závažnosti |
| 13 | Schválení fáze | čeká na Tomáše | Shrnutí, důkazy, `--phase 4`. | Tomášovo OK, „Uzavřené fáze: 1, 2, 3, 4.“ |

## Commity

Lokální commit po každém kroku 3–7 se zelenou kontrolou. Push až po kroku 9 (kód potřebuje migrace 0006 a dál na Neonu).

## Rizika

- Testy mění společná nastavení a Vitest pouští soubory souběžně: rozbijí jiné testy náhodně. Proto testy nastavení zvlášť (viz doplnění po Codexu) a vrácení výchozích hodnot po každém testu.
- Migrace 0006 selže, pokud data na Neonu nevyhoví novým kontrolám (např. služba z fáze 2 s cenou mimo rozsah). Proto kontrola předem (T4).
- Majitelka si může nastavit pracovní dobu přes noční hodiny, takže poprvé půjde narazit na hodinu přechodu času (2:00–3:00). Ochrana z fáze 3 (R-16/AK4) to pokrývá, ověří ji test s rozvrhem 0:00–4:00 v den přechodu.
- Krátký výpadek rezervací mezi migrací na Neonu a nasazením kódu (snímek služby). Přijato pro ukázku, krok 9.

## Čas (jen pro nás)

| Krok | Začátek | Konec | Poznámka |
|---|---|---|---|
| | | | |

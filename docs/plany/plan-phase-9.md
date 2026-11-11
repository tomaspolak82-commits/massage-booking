# Plán fáze 9: Úklid dat a spolehlivé testy

Diagram: [plan-phase-9.html](plan-phase-9.html)

## Kde navázat (stav 2026-11-11)

- Fáze 1–8 uzavřené a nasazené (push `ad40369`). Plán fáze 9 napsán na Tomášův pokyn, rozsah mimo dnešní spec.md schválil Tomáš 2026-11-11 („napiš plán fáze 9“).
- **Druhý názor Codexu hotový (2026-11-11):** scratchpad `codex-2026-11-11-faze9-plan` (mimo repozitář, Codex CLI 0.167.0, 27 tisíc tokenů). 9 nálezů (2 vysoké), všech 9 ověřeno proti plánu a kódu; jeden jen zčásti (změna čekání v testech uzavřených fází je dovolená, otázka 61; platí ale, že M-6/AK3 „smazat ho nejde“ se musí změnit). Promítnuto do otázek 112 a 114, kritérií M-12/AK3, AK4, M-6/AK8, K-x, T1–T4, T8, T9, kontrol 3 a 5 a rizik. 
- **Krok 10, CI (2026-11-11):** třetí pokus (`gh run rerun --failed`) spadl stejně (instalace Chromia zrušena limitem). Runner ve `check.yml` připnut na `ubuntu-24.04` (`7356ca5`), push na Tomášovo „dej push“ (otázka bez čísla, 2026-11-11). **Další:** ověřit CI zelené a Vercel na novém commitu; když CI spadne znovu, `BLOKOVÁNO` a probrat. Pak kroky 11 a 12.
- **Krok 10 (2026-11-11):** migrace 0019 na Neonu podle Tomáše hotová (výstup neviděn). Push `ad40369..21c1668` na „push“ (otázka 117). Vercel „success“, `/api/health` 200, testy jen pro čtení proti veřejné adrese 9/9. **CI červené 2× (run 43052854879, pokus 1 a 2):** kontroly a testy prošly (4–5 min), zasekla se instalace Chromia (`npx playwright install --with-deps chromium`): server GitHubu nenašel `archive.ubuntu.com` („Temporary failure resolving“), runner je už Ubuntu 26 „resolute“ (přechod `ubuntu-latest` od 2026-10-19), limit 15 min zrušil úlohu. Chyba prostředí, ne kódu. **Další:** spustit CI znovu (`gh run rerun 43052854879 --failed`); když selže znovu, navrhnout Tomášovi připnout runner `ubuntu-24.04` ve workflow. Pak krok 11 (Tomáš uklidí ukázku, testy jen pro čtení) a 12 (schválení). Otázky číslovat od 118.
- **Krok 8 hotový (2026-11-11):** review Codexem, 5 nálezů opraveno (decisions.md 2026-11-11). Kontrola po částech: statické 6/6; Vitest se 2 vlákny při vytíženém počítači 34 pádů na časové limity a přerušená spojení s databází (testy 16 s trvaly přes 120 s), spadlé soubory samostatně zelené (44, 93, 80), celý Vitest v 1 vlákně 666/666, požadavky fází 1–9 ok; Playwright kartotéka 6/6. Další: krok 9 (Tomáš: `npm run db:setup-deployed`), krok 10 push.
- **Krok 7 hotový (2026-11-11):** celý Playwright 69 prošlo, 1 přeskočen (jedno vlákno). Vložené chyby (každá jedna změna, cílené testy, vrácení, `cmp`/`git diff` čisté): B1 smazání dnů bez otázky → chyceno (3 testy); B2 smazání i čekajících a potvrzených → chyceno; **B3 den podle překryvu místo začátku → nejdřív nechyceno** (test neměl rezervaci přes půlnoc), doplněna rezervace 23:30–00:30 předchozího dne, pak chyceno; B4 hromadné smazání bez auditu → chyceno (2); B5 jméno v auditu → databáze odmítla (`audit_log_booking_values_known`), chyceno; B6 klient s rezervací „smazán“ → chyceno; B7 otisk bez poznámek → chyceno (2); B8 klient bez smazání poznámek → chyceno (2); B9 bez `client.deleted` → chyceno (2); dříve B10 `exists` bez zámku → technická chyba 23503, chyceno; B11 test bez `SUBMITTED` → chyceno. Pozor: první pokus o B4 přes `sed` převedl konce řádků CRLF a chybu nevložil (test prošel) — opakováno přes `perl`, který konce zachová. Další: krok 8 (review Codexem).
- **Krok 6 hotový (2026-11-11):** migrace 0019 (akce `client.deleted`, klíč `noteCount` jen číslice), `DELETE` na `clients` pro roli aplikace; `clients.deleteClient` (zámek karty i poznámek, otisk karty a poznámek, poznámky a karta v savepointu, 23503 → `CLIENT_HAS_BOOKINGS`, jeden `client.deleted` s počtem poznámek); `exists` drží kartu `FOR KEY SHARE` (souběh s potvrzením, ručním zápisem, přiřazením a poznámkou), komentáře „klient se nikdy nemaže“ opravené; `bookings.clientsWithBookings`; seznam klientů „bez rezervací“, na kartě bez rezervací formulář „Smazat klienta“, audit „smazaný klient“. Testy: `owner.test.ts` 4 nové (i souběh; vložené odebrání zámku → technická chyba 23503, chyceno), `runtime-role.test.ts` „may not delete a client“ přesunuto mezi povolené podle změněného M-6/AK3 + nový test cizího klíče; `booking-flow.spec.ts` M-6/AK8 M-6/AK9. **Nález (střední):** M-6/AK1 (`booking-flow`) spadl jednou po 43 s, dvakrát pak prošel za 7–10 s; trace smazal další běh (Playwright čistí `test-results`). `npm run check` zastaven kvůli nedostatku paměti; po částech zeleně (statické kontroly 6/6, Vitest se 2 vlákny 665, požadavky ok). Další: krok 7 (celý Playwright, vložené chyby).
- **Krok 5 hotový (2026-11-11):** `bookings.deleteRange` (jen zrušené rezervace začínající ve dnech, `listStartingIn`, otisk operace, dnů a verzí, `booking.deleted` ke každé v jedné transakci; nezrušené vrací zvlášť jako `notCancelled`). Stránka „Zrušit nebo smazat rezervace“: pod zrušením formulář „Smazat zrušené rezervace natrvalo“ se stále viditelným důvodem a varováním s nezrušenými (odkaz v menu dál „Zrušit dny“, ať se nemění testy fáze 6). Mezera mezi rámečky `div[role="alert"]`. Testy: `owner.test.ts` 3 nové (jen zrušené, hranice dne a změna času 2030-03-31, chybné dny, přihlášení, jiné dny, změněný seznam, výpadek auditu) + `deleteRange` v přehledu operací R-10/AK1; `booking-flow.spec.ts` M-12/AK3; axe správy zelený; `npm run check` 660. Další: krok 6 (smazání klienta).
- **Kroky 3 a 4 hotové (2026-11-11):** měření (decisions.md 2026-11-11): výpočet ALTCHA 0,6–3,3 s, server 22–111 ms; zpomalení CPU přes CDP na výpočet nepůsobí. První kontrola po odeslání formuláře čeká `SUBMITTED` (30 s) na 19 místech v 5 souborech (`accessibility`, `booking-flow`, `booking-form`, `owner-settings`; `booking-privacy` čeká na odpověď sám); jedno místo úprava minula, nový test `tests/architecture/e2e-submit-wait.test.ts` (N-6/AK1) ho našel, vložené odebrání `SUBMITTED` chytil. `trace: "retain-on-failure"` v `playwright.config.ts`. Soubory po jednom zelené (6, 13, 22, 14), `npm run check` 657. **Čeká na Tomáše:** doba „Ověřujeme…“ na telefonu; zátěžová zkouška 3× celý Playwright se souběžným `npm run check`, až Tomáš od počítače odejde. Další: krok 5 (hromadné smazání).
- **Krok 2 hotový (2026-11-11):** decisions.md (Ověřená fakta): zámky řádků a Read Committed v PostgreSQL 18, Drizzle `.for("key share")`, Playwright `trace: "retain-on-failure"`. architecture.md: pravidlo „Smazání klienta“. Další: krok 3 (měření ALTCHA).
- **Vysvětlení na stránce (Tomáš 2026-11-11):** u smazání stále viditelná věta, že z bezpečnostních důvodů jde smazat jen zrušené rezervace; při nezrušených rezervacích ve dnech varování s počtem, seznamem a stejným důvodem. Text, ne ikona „i“ (mobil, čtečky, otázka 102). Doplněno do M-12/AK3.
- **Odpovědi (Tomáš 2026-11-11):** 109 a 111: hromadně se mažou **jen zrušené** rezervace (Tomášův nápad: živá rezervace se musí nejdřív zrušit přes „Zrušit dny“, takže ji majitelka volí dvakrát), pojistka seznam a otázka. 110: stránka „Zrušit nebo smazat dny“. 112, 113: podle návrhu. 114: ano (měřit, pak podle příčiny). 115: testy fáze 9 píše Claude; Tomáš potom testuje celou aplikaci sám. Kritéria M-6/AK8, AK9, M-12/AK3, AK4 a N-6/AK1 ve spec.md, M-12, M-6/AK3 a kap. 15 bod 1 upravené, fáze 9 = úklid, závěrečné review = fáze 10, kap. 17 řádky 2026-11-11. Krok 1 hotový. Další: krok 2 (dokumentace). Otázky číslovat od 116.

## Cíl

Po testování jde ukázku uklidit: majitelka smaže najednou všechny rezervace vybraných dnů (i zrušené a minulé) a smaže klienta, který nemá žádnou rezervaci. Testy, které odesílají formulář rezervace, přestanou náhodně padat na čekání na ochranu proti robotům.

## Proč teď (Tomáš 2026-11-11)

- M-12 říká: „Hromadné smazání se nedělá, dokud se v provozu neukáže opakovaný problém s úklidem.“ Tomáš: při testování vznikají desítky rezervací a je potřeba je smazat, aby šlo zkoušet znovu. Podmínka je splněná.
- Smazání klienta (M-6/AK3 „smazat ho nejde“, otázka 88): Tomáš ho chce, ne naléhavě. Po hromadném smazání rezervací v kartotéce zůstanou prázdní testovací klienti, proto patří do stejné fáze.
- Náhodně padající testy (nález z fáze 8, střední): formulář ještě počítá ALTCHA („Ověřujeme…“) a test po 5 s skončí. Doložené případy: fáze 8 test M-1/AK1 a 2026-11-11 dva testy v jednom běhu (stránka ukazovala „Ověřujeme…“); 2026-11-11 navíc jednou M-5/AK1 s neznámou příčinou (výpis přepsal další běh). Vždy při vytíženém počítači, samostatně testy prošly.

## Výchozí stav (ověřeno v kódu 2026-11-11)

- `bookings.deleteBooking` (M-11): jedna rezervace v jakémkoli stavu, otázka a otisk (fingerprint) verze, `booking.deleted` v auditu s datem, časem, stavem, místem a názvem služby, vše v jedné transakci pod zámkem zápisů.
- `bookings.cancelRange` (M-12): den nebo rozmezí pražských dnů, náhled se seznamem, otisk dnů a verzí rezervací, všechno nebo nic, audit ke každé. Vybírá přes `listCovered` jen nezrušené rezervace (`status <> 'cancelled'`), minulé dny neodmítá.
- Práva `massage_runtime` (`scripts/db/runtime-grants.sql`): `DELETE` na `bookings` ano, na `clients` ne (fáze 7, T7), na `client_notes` ano.
- `bookings.client_id` → `clients.id` cizí klíč (fáze 7). Audit záznamů klienta (`client.*`, `note.*`) neobsahuje osobní údaje (L-1).
- Testy v prohlížeči čekají na výsledek odeslání výchozích 5 s (Playwright `expect`); ALTCHA se počítá v prohlížeči až po odeslání (`auto: "onsubmit"`), obtížnost `COST` v `protection/api.ts`.

## Otázky pro Tomáše

109. **Které rezervace hromadně mazat.** **Návrh:** všechny ve vybraných dnech, v jakémkoli stavu (čekající, potvrzené i zrušené), i v minulých dnech. Úklid po testování potřebuje právě zrušené a minulé. Alternativa: jen zrušené a minulé (bezpečnější, ale testovací potvrzené rezervace v budoucnu by zůstaly).
110. **Kde v aplikaci.** **Návrh:** na stránce „Zrušit dny“ (přejmenované na „Zrušit nebo smazat dny“) stejný výběr dnů a dvě tlačítka: „Zrušit rezervace“ (jako dnes) a „Smazat natrvalo“. Obě nejdřív ukážou seznam a zeptají se. Smazání má navíc červené varování, že nejde vrátit. Alternativa: samostatná stránka v menu (menu má už 8 tlačítek).
111. **Pojistka proti omylu.** Smazání nejde vrátit a v ukázce se týká i potvrzených rezervací skutečných zkoušejících. **Návrh:** stejná otázka jako u M-11 (seznam + „Smazat natrvalo“), bez psaní slova „SMAZAT“. Alternativa: majitelka musí opsat počet mazaných rezervací.
112. **Smazání klienta.** **Návrh:** na kartě klienta tlačítko „Smazat klienta“ jen tehdy, když klient nemá žádnou rezervaci (ani zrušenou). Otázka před smazáním ukáže počet poznámek, které zmizí s ním. Když se mezi otázkou a potvrzením změní karta nebo poznámky (přidaná, upravená, smazaná), nesmaže se nic a otázka se ukáže znovu (Codex 2026-11-11). V auditu zůstanou dosavadní záznamy karty a poznámek bez osobních údajů a přibude jeden `client.deleted` s počtem smazaných poznámek (bez jejich textu); ve výpisu auditu se místo jména ukáže „smazaný klient“. Klient s rezervací smazat nejde (spec kap. 15 bod 1 zůstává pro ostrý provoz). Věta „smazat ho nejde“ v M-6/AK3 se změní na „smazat jde jen klienta bez rezervací (M-6/AK8)“.
113. **Úklid po hromadném smazání.** Po smazání rezervací zůstanou klienti bez rezervací. **Návrh:** zatím nic automaticky; v seznamu klientů u každého, kdo nemá rezervaci, poznámka „bez rezervací“, ať je najdeš. Automatické mazání klientů ne (mohou mít poznámky).
114. **Náhodně padající testy.** Příčina zatím není prokázaná: čas od odeslání po výsledek tvoří výpočet ALTCHA v prohlížeči, síť, server i databáze (Codex 2026-11-11), a jeden pád (M-5/AK1) má neznámou příčinu. **Návrh:** (1) zapnout u testů záznam průběhu (Playwright trace) při pádu a v testech měřit zvlášť výpočet ALTCHA a odpověď serveru; (2) podle naměřené příčiny: když je pomalý jen výpočet ALTCHA při vytíženém počítači, testy budou na **konečný výsledek** (potvrzení nebo hlášku) čekat déle, nejvýš 30 s, očekávání se nemění; když je pomalý server nebo databáze, je to chyba aplikace a opraví se. Na telefonu změříš dobu „Ověřujeme…“ na ukázce; obtížnost ochrany se mění jen s tvým souhlasem a s čísly.
115. **Testy fáze 9 s tebou.** **Návrh:** testy smazání klienta (Playwright) napíšeš ty se mnou krok za krokem (nejdřív test, který spadne, pak kód); hromadné mazání otestuju já. Alternativa: všechno já, ty projdeš hotové testy s vysvětlením.

### Kritéria k doplnění do spec.md (podle odpovědí; návrh)

| ID | Kritérium | Fáze |
|---|---|---|
| M-12/AK3 | (Zapsáno ve spec.md, jen zrušené rezervace.) Hromadné smazání: majitelka vybere den nebo souvislé rozmezí dní (i minulé); aplikace ukáže počet a seznam rezervací, které v těch dnech začínají (pražský čas, od půlnoci do půlnoci, i v den přechodu času), v jakémkoli stavu, a zeptá se; po potvrzení jsou všechny smazané natrvalo, každá s vlastním záznamem `booking.deleted` bez osobních údajů (M-11/AK2), jejich časy se znovu nabízejí. Rezervace začínající o půlnoci dalšího dne se nesmaže. Prázdné rozmezí nic nemaže a řekne to. | 9 |
| M-12/AK4 | Potvrzení platí jen pro stejnou operaci, stejné rozmezí a stejný seznam rezervací v jejich verzích (Codex 2026-11-11). Když se seznam mezi zobrazením a potvrzením změnil (nová, upravená nebo jinak smazaná rezervace) nebo přišlo potvrzení k jinému rozmezí, nesmaže se nic a aplikace ukáže nový seznam. Když selže smazání nebo audit jedné rezervace, nesmaže se žádná. Druhé odeslání téhož potvrzení nic nesmaže ani nespadne. | 9 |
| M-6/AK8 | Klienta bez rezervací (ani zrušené) majitelka smaže po otázce, která ukáže počet jeho poznámek; smažou se i poznámky a zapíše se jeden `client.deleted` s počtem poznámek, bez osobních údajů a bez textu poznámek. Potvrzení platí jen pro kartu a poznámky ve stavu z otázky; po změně karty nebo poznámky se nesmaže nic a otázka se ukáže znovu (Codex 2026-11-11). Klienta s rezervací smazat nejde, ani přímo v databázi pod účtem aplikace (cizí klíč). Souběh smazání s přiřazením rezervace, potvrzením, ručním zápisem nebo přidáním poznámky skončí jedním vítězem a srozumitelnou hláškou u druhého, nikdy technickou chybou ani rezervací bez klienta. Když selže audit, karta i poznámky zůstanou. Jen pro přihlášenou majitelku (Z-2, Z-3). | 9 |
| M-6/AK9 | Seznam klientů označí klienty bez rezervací. Výpis auditu u záznamů smazaného klienta ukáže „smazaný klient“. | 9 |
| K-x | Testy, které odesílají formulář rezervace, čekají na konečný výsledek (potvrzení nebo hlášku) s limitem podle naměřené doby (otázka 114), ne pevných 5 s; při pádu se uloží záznam průběhu. Celý Playwright projde 3× za sebou bez selhání při souběžném `npm run check`. | 9 |

## Technická rozhodnutí (Claude; druhý názor Codexu před zápisem do spec)

- **T1 Hromadné smazání:** nová operace `bookings.deleteRange(token, {range, confirm})` podle vzoru `cancelRange`: stejné pražské dny (R-16), vlastní dotaz na rezervace **začínající** ve dnech, **jen zrušené** (otázka 109), otisk operace, dnů a seřazených verzí (Codex), zámek zápisů, smazání a `booking.deleted` ke každé v jedné transakci. `cancelRange` a `listCovered` se nemění (uzavřená fáze 6). Rozmezí je souvislé (od–do), ne výběr jednotlivých dnů.
- **T2 Rozdíl „ve dni“:** rezervace patří do dne podle začátku v pražském čase (jako přehled), ne podle překryvu (`cancelRange` bere překryv). Rezervace přes půlnoc neexistují (otevírací doba), pravidlo se přesto zapíše a otestuje na hranici.
- **T3 Smazání klienta a souběh:** `clients.deleteClient(token, {clientId, confirm})` zamkne řádek klienta (`FOR UPDATE`), spočítá poznámky, porovná otisk (verze karty + ID a verze poznámek) a v jedné transakci smaže poznámky, kartu a zapíše `client.deleted`. Modul `clients` rezervace číst nesmí (A-6), kontrolu „nemá rezervace“ dělá databáze: cizí klíč `bookings.client_id` bez `ON DELETE` smazání odmítne (23503 → `CLIENT_HAS_BOOKINGS`). Druhá strana souběhu (Codex, vysoká): dnešní `clientExists` a `addNote` nic nezamykají a komentáře v kódu spoléhají na to, že klient nikdy nezmizí. Nově je `clientExists` zamkne řádek klienta (`FOR KEY SHARE`) do konce transakce, stejně `addNote`, `updateNote`, `updateClient`; přiřazení, potvrzení i ruční zápis dostanou při smazaném klientovi `CLIENT_NOT_FOUND` s hláškou, ne pád. Chování zámků ověřit v dokumentaci PostgreSQL 18 (krok 2) a testem obou pořadí souběhu.
- **T4 Poznámky:** mažou se výslovně v téže transakci jako karta (ne `ON DELETE CASCADE`), audit jen jeden `client.deleted` s počtem poznámek. Jednotlivé `note.deleted` ne: nic by neřekly a zahltily výpis.
- **T5 Práva:** `massage_runtime` dostane `DELETE` na `clients` (nová řádka v `runtime-grants.sql`, migrace na Neonu = krok pro Tomáše).
- **T6 Audit:** nová akce `client.deleted` (výčet v `audit/contracts.ts`, kontrola v databázi `audit_log_action_known` a `audit_log_client_values_known` migrací). Výpis: jméno smazaného klienta už nejde dohledat → „smazaný klient“.
- **T7 Označení „bez rezervací“:** `app/` složí seznam klientů (`clients`) s počty rezervací (`bookings`, nová funkce s ID klientů), modul `clients` o rezervacích dál neví.
- **T8 Testy a ALTCHA:** nejdřív měření (krok 3): Playwright trace při pádu, časy výpočtu ALTCHA a odpovědi serveru zvlášť. Podle výsledku čekání na **konečný výsledek** (potvrzení nebo hláška) s limitem odvozeným z měření, ne na zmizení „Ověřujeme…“ (to může skončit dřív, než ověřování začne; Codex). Společný pomocník by byl nový soubor v `tests/`, který S-10 nepovoluje: buď pomocník v každém souboru (dnes 3 soubory), nebo rozšíření S-10 o `e2e/support.ts` s pravidlem v architecture.md (rozhodnu v kroku 2, menší změna vyhrává). Měnit se smí jen čekání, ne očekávání (CLAUDE.md, otázka 61).
- **T9 Testy uzavřených fází:** po kroku 6 projdou nezměněné testy fází 6 a 7 (přiřazení klienta, potvrzení, ruční zápis, poznámky), zámek `FOR KEY SHARE` nesmí změnit jejich výsledek. Testy práv role: audit dál jen `INSERT` a `SELECT` (M-11/AK2).

## Hotovo, když (kontroluje skript, ne dojem)

1. `npm run check` zelený lokálně i v CI, uzavřené fáze 1–8 dál procházejí beze změny očekávání.
2. `npm run check:requirements -- --phase 9` projde.
3. Integrační testy pod rolí aplikace: hromadné smazání všech stavů a hranice dne (půlnoc, přechod času, rezervace těsně mimo), prázdné rozmezí, potvrzení k jinému rozmezí, změněný seznam, opakované potvrzení, všechno-nebo-nic při selhání auditu; smazání klienta bez rezervací, odmítnutí s rezervací, zastaralé potvrzení po změně karty a poznámek, selhání auditu, souběh smazání s přiřazením, potvrzením, ručním zápisem a přidáním poznámky v obou pořadích; nepřihlášený uživatel a cizí Origin u obou nových akcí; audit dál jen `INSERT` a `SELECT`; žádný nový záznam auditu neobsahuje jméno, telefon, adresu ani text poznámky (ověřeno v databázi).
4. Playwright: hromadné smazání z obrazovky, smazání klienta z karty, „bez rezervací“ v seznamu, „smazaný klient“ v auditu. Celý Playwright 3× za sebou zelený při souběžném `npm run check`.
5. Vložené chyby: smazání bez otázky, smazání i čekajících nebo potvrzených, smazání podle překryvu místo začátku, smazání bez auditu, audit se jménem nebo telefonem, smazání klienta s rezervací (v kódu i v databázi), smazání klienta po změně poznámky, `clientExists` bez zámku, test čekající pevných 5 s. Nějaký test je chytí.
6. Na veřejné adrese projdou testy jen pro čtení; Tomáš na ukázce smaže svoje testovací rezervace a prázdné klienty.

## Kroky

| # | Krok | Typ | Co se děje | Hotovo, když |
|---|---|---|---|---|
| 1 | Druhý názor a rozhodnutí | čeká na Tomáše | Codex na plán, odpovědi 109–115, kritéria do spec.md. | Kritéria ve spec.md |
| 2 | Dokumentace | ověřování | PostgreSQL 18: zámky řádků a cizí klíč při souběhu, `ON DELETE`. Playwright: čekání na zmizení prvku. | Fakta v decisions.md, pravidla v architecture.md |
| 3 | Měření ALTCHA | ověřování | Čas v testech; Tomáš na telefonu. | Čísla v decisions.md |
| 4 | Testy bez náhodných pádů | práce | T8. | Playwright 3× zelený; commit |
| 5 | Hromadné smazání | práce | T1, T2, stránka. | Testy; commit |
| 6 | Smazání klienta | práce | T3–T7, migrace, práva. | Testy; commit |
| 7 | Testy a kontrola | ověřování | Playwright, `--phase 9`, vložené chyby. | Vše zelené, chyby chycené |
| 8 | Review Codexem | ověřování | Transakce, zámky, osobní údaje v auditu. | Žádný otevřený nález vysoké závažnosti |
| 9 | Databáze na internetu | čeká na Tomáše | `npm run db:setup-deployed` (migrace, práva). | Skript skončí ✔ |
| 10 | Push a nasazení | čeká na Tomáše | Push na „push“, CI, Vercel. | CI zelené, produkce na novém commitu |
| 11 | Ověření na internetu | čeká na Tomáše | Testy jen pro čtení; Tomáš uklidí ukázku. | Testy projdou, Tomáš potvrdí |
| 12 | Schválení fáze | čeká na Tomáše | Shrnutí, důkazy, `--phase 9`. | Tomášovo OK, „Uzavřené fáze: 1–9.“ |

## Commity

Lokální commit po každém kroku 4–7 se zelenou kontrolou. Push až po kroku 9 (migrace musí být na Neonu dřív než kód, který maže klienty).

## Rizika

- Hromadné smazání je nevratné a na ukázce se může týkat cizích zkušebních rezervací. Zmírnění: náhled se seznamem, otázka, audit ke každé.
- Smazání klienta a souběh: cizí klíč integritu udrží sám, ale bez zámku ve `clientExists` a `addNote` by druhá operace skončila technickou chybou (Codex, vysoká). Řeší T3 a testy souběhu v obou pořadích.
- Delší čekání v testech může skrýt skutečně pomalou aplikaci. Proto se nejdřív měří (krok 3) a čísla se zapíšou.
- Migrace na Neonu před nasazením: stará verze nové právo `DELETE` ani akci `client.deleted` nepoužije, nevadí jí. Migrace mění kontroly auditu (krátký zámek tabulky): nejdřív ji vyzkoušet na lokální kopii s daty, ověřit, že skript běží v transakci a jde spustit znovu po selhání (Codex). Smazaná data audit neobnoví; Neon Free drží historii 6 hodin (spec kap. 15 bod 4), takže před velkým úklidem ukázky to Tomáš ví.

## Čas (jen pro nás)

| Krok | Začátek | Konec | Poznámka |
|---|---|---|---|
| | | | |

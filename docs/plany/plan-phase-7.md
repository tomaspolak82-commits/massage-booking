# Plán fáze 7: Kartotéka a poznámky

Diagram: [plan-phase-7.html](plan-phase-7.html)

## Kde navázat (stav 2026-11-10)

- Plán napsán, čeká na odpovědi 84–89 (krok 1), pak kritéria do spec.md. Otázky číslovat od 90.
- **Odpovědi (Tomáš 2026-11-10):** 84 push (`0bf9330`), 85, 86, 87 a 89 souhlas. **88:** hledání a stránkování ne (seznam celý, abecedně); samostatné založení ani smazání klienta ne (jako návrh). M-6/AK3 upraveno. Další: druhý názor Codexu, pak kritéria do spec.md.
- **Druhý názor Codexu hotový (2026-11-10):** scratchpad `codex-2026-11-10-phase7-plan` (mimo repozitář). 8 nálezů, všech 8 ověřeno proti plánu a vloženým souborům jako mezery v návrhu. Promítnuto do T1, T3, T5, T6, nového T9, kritérií M-6/AK1, AK4, AK6, L-3/AK2 (značka „Codex 2026-11-10“). Nálezy 1 a 2 (vazba poznámky na rezervaci) mění odpověď 87 → otázka 90.
- **90 (Tomáš 2026-11-10): datum místo vazby.** Poznámka má vlastní datum masáže, s rezervací propojená není. M-6/AK5 upraveno.
- Push `0bf9330` (odpověď 84): CI zelené, Vercel „success“, `/api/health` 200.
- **Krok 1 hotový (2026-11-10):** 8 kritérií ve spec.md (M-6/AK1–AK7, L-3/AK2 přepsané), kap. 15 bod 1 (smazání klienta), kap. 17 řádek 2026-11-10. Další: krok 2 (dokumentace). Otázky číslovat od 91.
- **Krok 2 hotový (2026-11-10):** decisions.md: nedeterministická ICU kolace `und-u-ks-level1` (bez rozšíření, ověřeno na lokální 18.6), česká abeceda `"cs-x-icu"`, ICU na Neonu podle dokumentace (spuštěním ověří krok 9). architecture.md: kartotéka (vlastnictví, směr `bookings → clients`, skládání v `app/`); nové A- ani S-pravidlo není potřeba (směr hlídá A-6, tvar modulu S-3). Další: krok 3 (modul a migrace). Otázky od 91.
- **Krok 3 hotový (2026-11-10):** migrace 0017 (tabulky `clients` a `client_notes` s kontrolami jako rezervace, `bookings.client_id` s cizím klíčem a indexem, kolace `clients_name_match`, nové akce auditu a kontrola `audit_log_client_values_known`: záznamy `client.*` a `note.*` smí mít jen `noteId`, `noteDate` a `changed` s názvy polí; `booking.*` navíc `clientId`). Práva: `clients` SELECT, INSERT, UPDATE (bez DELETE), `client_notes` i DELETE. Texty nových akcí v `cs.ts` (typová kontrola M-9/AK1 je vyžadovala). Modul zatím jen `db/schema.ts`, operace přijdou s krokem 4 (jinak nepoužívané exporty, K-1). Testy: `clients.test.ts` (kontroly v databázi M-6/AK4, M-6/AK5 včetně auditu), `runtime-role.test.ts` 3 nové. `npm run check` zelený (583 testů). **Před nasazením:** `db:setup-deployed` (migrace 0017 s `CREATE COLLATION`, práva). Další: krok 4 (potvrzení s klientem).
- **Krok 4 hotový (2026-11-10):** modul `clients` (`clientChoices` s návrhy podle telefonu a jména přes kolaci `clients_name_match` a všemi klienty v české abecedě, `createClient`, `clientExists`, `matchingClients`). `bookings.confirmBooking(token, id, version?, client?)`: s volbou založí nebo ověří klienta pod zámkem před zápisem a uloží ho s potvrzením; audit `booking.confirmed` má `after: {status, clientId}`. **Odchylka od T3/T5:** bez volby se potvrdí bez klienta (ne „nový klient“) a přiřazení nemá vlastní záznam `booking.client_assigned`; obojí kvůli testům uzavřených fází (potvrzení zapisuje jediný záznam se `{status: confirmed}`, verze +1). Formuláře volbu posílají vždy. Ruční zápis: `client` a `clientChecked` (nový klient při shodě nejdřív vrátí `needs_client` s návrhy). Nová operace `assignClient` (jen potvrzená rezervace, verze, zámek, audit `booking.client_assigned` před → po). Stránky: výběr klienta v liště, týdnu, detailu a ručním zápisu (`app/sprava/client-select.tsx`, volby přes atribut `label`, aby jména klientů nebyla v textu řádků), klient v detailu, formulář „Uložit klienta“. Testy: `owner.test.ts` 11 nových (M-6/AK1, AK2, AK6, AK7), `assignClient` v seznamu operací R-10/AK1; Playwright 2 nové (M-6/AK1, M-6/AK6), úklid karet „E2E Klient …“ v `booking-flow`. Nálezy: (střední, můj kód) pole JS v dotazu Drizzle → opraveno; (střední) seznam klientů v textu řádků rozbil hledání řádku podle jména → `label`; (nízká) `select` nepřevzal novou výchozí hodnotu → `key`; (prostředí) souběžný Playwright jiného projektu způsoboval časové limity i na HEAD. `booking-flow` 18/18. Další: krok 5 (seznam a karta klienta).
- **Krok 5 hotový (2026-11-10):** `clients.clientList`, `clientCard`, `updateClient`, `addNote`, `updateNote`, `deleteNote`; `bookings.clientBookings` (v seznamu operací R-10/AK1); stránky `/sprava/klienti` a `/sprava/klienti/[id]`, odkaz v menu a z detailu rezervace. Testy: `owner.test.ts` 7 nových (M-6/AK3, AK4 ×3, AK5 ×2, AK7), Playwright 1 nový (M-6/AK3–AK5); úklid testů maže nejdřív poznámky (cizí klíč bez kaskády). `npm run check` zelený (602 testů), Playwright 48/48. Nálezy: (nízká) nadpis „Poznámka z středa …“ → „Poznámka: …“; (střední, můj kód) odkaz „Karta klienta“ uvnitř `booking-client` rozbil dva testy kroku 4 → odkaz mimo prvek, testy beze změny; (nízká, neobjasněno) M-8/AK4 v `owner-settings` jednou spadl při běhu celé sady, samostatně i v dalším celém běhu prošel. Další: krok 6 (filtr auditu podle klienta, L-3/AK2). Otázky od 91.
- **Krok 6 hotový (2026-11-10):** `audit.listAudit` má obecný filtr `entityIds` (seznam UUID, prázdný = nic, chybný = `INVALID_INPUT`); audit o klientech nic neví. Stránka auditu (`?klient=<id>`) skládá seznam z klienta a jeho současných rezervací (`bookings.clientBookings`, T6). Filtr se otevírá z karty („Historie klienta v auditu“), stránka auditu jména klientů sama nevypisuje. Výpis: u `client.*` a `note.*` jméno karty s odkazem, pole `clientId` jménem karty, `noteDate` jako den, `changed` jako „Změněno (hodnoty se neukládají): …“, `noteId` se nezobrazuje. Testy: `owner.test.ts` 3 nové (L-3/AK2: karta, smazaná poznámka, rezervace teď přiřazené, přeřazení, smazaná rezervace; stránky po 50; prázdný a chybný seznam), Playwright: test karty prodloužen o audit. `npm run check` zelený (605), Playwright 48/48, `--phase 7` ok. **Nález (střední, můj kód):** první verze ukazovala u záznamů smazané rezervace jméno karty („klient: …“) a ve filtru seznam všech klientů; test fáze 6 (M-11/AK1) to chytil → u smazané rezervace se klient nejmenuje, výběr nahrazen odkazem z karty; test fáze 6 beze změny. Další: krok 7 (vložené chyby).
- **Krok 7 hotový (2026-11-10):** Playwright 48/48 (1 přeskočen), `--phase 7` ok. **Vložené chyby** (skript mimo repozitář, `perl` nahradí text a ověří počet náhrad, dotčené testy, soubor vrácen přes `git checkout`): B01 potvrzení bez volby přiřadí kartu se stejným telefonem → chyceno (M-6/AK2); B02 potvrzení „nový klient“ kartu nepřiřadí → chyceno (M-6/AK1 2×, M-6/AK4); B03 text poznámky v auditu → chyceno (databáze záznam odmítne; M-6/AK5, L-3/AK2); B04 karta bez přihlášení → chyceno (M-6/AK7); B05 filtr klienta bez jeho rezervací → **nechyceno** (integrační test skládá seznam ID sám, rezervace v testu karty neměla záznam auditu) → test karty v Playwrightu dostal záznam potvrzení rezervace, pak chyceno; B06 úprava karty ze zastaralého formuláře → chyceno (M-6/AK4); B07 historie s rezervacemi jiných klientů → chyceno (M-6/AK4, L-3/AK2); B08 historie od nejstarší → chyceno (M-6/AK4); B09 adresa karty bez kontroly délky → chyceno (M-6/AK4); B10 jméno karty u záznamů smazané rezervace → chyceno (M-9/AK1, M-11/AK1, Playwright); B11 smazání poznámky ze zastaralého formuláře → chyceno (M-6/AK5); B12 seznam klientů bez české abecedy → chyceno (M-6/AK1, M-6/AK3); B13 historie rezervací bez přihlášení → chyceno (M-6/AK7); B14 změna klienta čekající rezervace → chyceno (M-6/AK6). Bod plánu „poznámka navázaná na cizí rezervaci“ odpadl (otázka 90, vazba neexistuje). Nálezy: (střední) B05, viz výše; (nízká, skript) víceřádkové vzory po `git checkout` nesedí kvůli CRLF a kontrola přes `grep` to nepoznala, B04, B11 a B13 se v prvním kole nevložily a vyšly jako „nechyceno“ → opakováno se sjednocením konců řádků a kontrolou náhrady v `perl`, všechny tři chyceno. `npm run check` zelený (605). Další: krok 8 (review Codexem).
- **Krok 9 proveden předem (Tomáš 2026-11-10):** `npm run db:setup-deployed` na Neonu skončil ✔ (migrace včetně 0017 s `CREATE COLLATION`, práva `massage_runtime`; role a heslo majitelky beze změny). Tím je ověřená ICU kolace na Neonu (krok 2). Produkce na staré verzi dál odpovídá: `/api/health` 200, `/` 200. Když kroky 6–8 přidají migraci, skript spustit znovu.

## Cíl

Majitelka má seznam klientů a kartu klienta s kontakty, historií rezervací a soukromými poznámkami k masážím. Při potvrzení rezervace ji přiřadí k existujícímu klientovi, nebo založí nového. Auditní log jde filtrovat podle klienta. Bez vzhledu (fáze 8).

## Požadavky fáze 7 (sloupec Fáze ve spec.md)

M-6 kartotéka, L-3/AK2 filtr auditu podle klienta. Ani jeden zatím nemá kritérium (kromě samotného L-3/AK2). Související pravidla, která už platí: L-1 (audit zaznamenává i klienty, obsah soukromých poznámek nekopíruje), kap. 4 Pojmy (klient se nepozná podle telefonu, rezervaci přiřazuje majitelka), kap. 15 bod 2 (zdravotní údaje v poznámkách řeší ostrý provoz).

## Výchozí stav (ověřeno v kódu 2026-11-10)

- Modul `clients` je v seznamu modulů (architecture.md, S-2), ale složka `src/modules/clients` neexistuje.
- Rezervace nese vlastní jméno, telefon (`777 123 456`), adresu a poznámku klienta (`bookings/db/schema.ts`). Vazba na klienta chybí.
- Potvrzení: `bookings.confirmBooking(token, id, version?)` z lišty (bez verze) i z detailu (s verzí). Test M-1/AK1 (`booking-flow.spec.ts:137`, `owner.test.ts:305`) klikne v liště na Potvrdit a nic dalšího nevybírá.
- Ruční zápis (`createManualBooking`) ukládá rezervaci rovnou jako potvrzenou, potvrzení tedy neprochází.
- Audit: uzavřený výčet akcí (`audit/contracts.ts`), kontrola v databázi `audit_log_action_known` a `audit_log_booking_values_known` (migrace 0015, 0016). Výpis filtruje podle období, typu a ID rezervace.

## Otázky pro Tomáše

84. **Push opravy z fáze 6** (`ca36923`, „celý den“ u celodenní blokace). Push na `main` = nasazení, migrace ani proměnné se nemění. **Návrh:** push teď, ať fáze 7 začíná na nasazeném stavu.
85. **Potvrzení z lišty a přiřazení klienta.** M-6 chce přiřazení při potvrzení, M-1 chce Potvrdit přímo v liště. **Návrh:** u každé čekající rezervace v liště (i v detailu) bude výběr klienta: „Nový klient: <jméno z rezervace>“ a pod ním návrhy existujících klientů se stejným telefonem nebo jménem. Když žádný návrh není, je předvybraný nový klient a Potvrdit funguje jedním kliknutím jako dnes (test M-1/AK1 platí beze změny). Když návrh existuje, nic předvybrané není a majitelka musí zvolit (jinak by vznikaly zdvojené karty). Aplikace nikdy nepřiřadí sama podle telefonu (kap. 4).
86. **Ruční zápis a dřívější rezervace.** Ruční zápis je hned potvrzený (otázka 70), potvrzení neprochází. Rezervace potvrzené před fází 7 klienta nemají. **Návrh:** (a) formulář ručního zápisu má stejný výběr klienta jako potvrzení; (b) v detailu potvrzené rezervace jde klienta přiřadit nebo změnit (oprava omylu), se zápisem do auditu. Čekající ani zrušená rezervace se přiřadit nedá (přiřazuje se při potvrzení). Rezervace si dál drží vlastní jméno a telefon; úprava karty klienta je nemění.
87. **Podoba soukromých poznámek.** **Návrh:** na kartě klienta seznam poznámek, každá s datem a textem (1–2 000 znaků), volitelně navázaná na jednu jeho rezervaci („masáž 12. 11.: záda, pozor na levé rameno“). Poznámku jde upravit a smazat. Audit zapíše jen „poznámka přidána / změněna / smazána“ bez obsahu (L-1). Alternativa: jedna poznámka u každé rezervace (nedá se zapsat nic obecného, např. alergie).
88. **Rozsah nad rámec spec.** Spec nemluví o hledání, ručním založení ani smazání klienta. **Návrh:** (a) hledání v seznamu podle jména nebo telefonu a stránkování po 50 ano, bez toho je seznam po čase nepoužitelný; (b) založení klienta jen přes potvrzení a ruční zápis, ne samostatně; (c) smazání klienta ne, patří k uchování údajů (kap. 15 bod 1), doplním tam větu. Slučování zdvojených karet také ne.
89. **Druhý názor Codexu** na T1–T8 a kritéria před zápisem do spec. **Návrh:** ano, jako ve fázi 6. Nejvíc mě zajímá hranice modulů (T1) a audit klientů (T5).
90. **Poznámka a rezervace (Codex 2026-11-10, navazuje na 87).** Vazba poznámky na rezervaci má dva problémy. (1) Ověřit, že rezervace patří témuž klientovi, umí jen `bookings`; `clients` ho volat nesmí (kruh, A-6), takže by poznámky musel zapisovat modul rezervací. (2) Smazání rezervace (M-11) by muselo vazbu u poznámky odstranit, jinak smazání skončí chybou nebo poznámka zmizí s ní. K tomu přeřazení rezervace jinému klientovi (86 b) nechá poznámky u původního. **Návrh:** poznámka bez vazby na rezervaci, místo toho s vlastním „datem masáže“ (předvyplněné dnešní, jde změnit). Na kartě jsou poznámky i historie rezervací pod sebou seřazené podle data, takže „masáž 12. 11.: záda“ se dá spárovat okem. Alternativa: vazbu zachovat a zápis poznámek dát do `bookings` (víc kódu, poznámky klienta by vlastnily dva moduly).

### Kritéria k doplnění do spec.md (podle odpovědí; návrh)

| ID | Kritérium | Fáze |
|---|---|---|
| M-6/AK1 | Potvrzení čekající rezervace v liště i v detailu nabídne „Nový klient“, nahoře klienty se stejným telefonem nebo jménem a pod nimi všechny ostatní klienty abecedně (Codex 2026-11-10: jinak by klienta s novým číslem a jinak napsaným jménem nešlo vybrat); bez návrhu je nový klient předvybraný, s návrhem musí majitelka zvolit. Potvrzení, založení klienta, přiřazení a audit jsou v jedné transakci. Opakované nebo souběžné potvrzení téže rezervace (i s jinou volbou) nezaloží druhého klienta a přiřazení nezmění. | 7 |
| M-6/AK2 | Klient se nikdy nepřiřadí sám: ani shoda telefonu nepřiřadí rezervaci bez volby majitelky. | 7 |
| M-6/AK3 | Seznam všech klientů abecedně podle jména (s telefonem), každý s odkazem na kartu; bez hledání a stránkování (Tomáš 2026-11-10, otázka 88). | 7 |
| M-6/AK4 | Karta klienta: kontakty (jméno, telefon, adresa) jde upravit; jméno a telefon se stejnými kontrolami jako v rezervaci (R-08, R-09), adresa nepovinná, když je vyplněná, pak 5–200 znaků bez mezer na okrajích, a jde ji vymazat (Codex 2026-11-10: karta nemá místo, podle kterého R-09 adresu vyžaduje). Úprava karty rezervace nemění; ze zastaralého formuláře neprojde. Historie ukáže všechny jeho rezervace všech stavů, nejnovější první, s odkazem na detail. | 7 |
| M-6/AK5 | Poznámka: přidat, upravit, smazat; text 1–2 000 znaků a datum masáže (předvyplněné dnešní), bez vazby na rezervaci (Tomáš 2026-11-10, otázka 90). Na kartě nejnovější první. Audit bez obsahu poznámky a bez kontaktů klienta (L-1), ověřeno v databázi. | 7 |
| M-6/AK6 | Ruční zápis přiřadí klienta stejně jako potvrzení; v detailu potvrzené rezervace jde klienta změnit, se zápisem do auditu. Změna ze zastaralého formuláře (verze rezervace, M-3/AK8) neprojde; ze dvou současných změn platí právě jedna (Codex 2026-11-10). | 7 |
| M-6/AK7 | Kartotéka a všechny její operace jen pro přihlášenou majitelku (Z-2, Z-3); klient cizí kartu ani poznámku nikdy nedostane (R-12). | 7 |
| L-3/AK2 | Filtr auditu podle klienta ukáže záznamy karty, poznámek (i smazaných) a rezervací, které jsou ke klientovi přiřazené teď, ve stejném pořadí a po 50 jako L-3/AK1. Po přeřazení rezervace patří celá její historie novému klientovi; záznamy smazané rezervace filtr nenajde, protože vazbu smazání zrušilo (Codex 2026-11-10). | 7 |

## Technická rozhodnutí (Claude; druhý názor Codexu v kroku 1)

- **T1 Hranice modulů:** nový modul `clients` (tabulky `clients`, `client_notes`). Rezervace dostane sloupec `client_id` (nepovinný, cizí klíč ve vlastní migraci, A-3). Potvrzení a ruční zápis jsou operace `bookings`, takže klienta zakládá `bookings` přes `clients.createClient(tx, …)` ve své transakci; směr závislosti `bookings → clients`. `clients` rezervace nikdy nečte (A-6). Historii rezervací na kartě skládá `app/` (`clients.clientCard` + `bookings.clientBookings`), stejně jako jména ve výpisu auditu (architecture.md, otázka 82).
- **T2 Návrhy klientů:** `clients.suggestClients(token, [{phone, name}])` jedním dotazem pro celou lištu; shoda telefonu přesná (uložený tvar), shoda jména bez ohledu na velikost písmen a diakritiku jen tehdy, jestli to PostgreSQL 18 umí bez rozšíření (ověřím v kroku 2, jinak jen velikost písmen).
- **T3 Potvrzení:** `confirmBooking` dostane nepovinnou volbu klienta (`new` / ID); bez ní platí `new`, takže dnešní volání v testech fází 2 a 6 fungují beze změny (Codex 2026-11-10: náhodný telefon nestačí, návrh vzniká i podle jména). Povinnou volbu při návrhu vynucuje formulář (nic předvybrané), ne server; obejít ji může jen přihlášená majitelka sama sobě, stejně jako T3 fáze 6. Zvolený klient musí existovat (jinak `CLIENT_NOT_FOUND`). Pod zámkem dostupnosti se nejdřív načte stav: už potvrzená rezervace = nic se nezmění, žádný nový klient, žádný audit (M-3/AK4); teprve pak se zakládá klient. Přeřazení v detailu (`assignClient`) bere stejný zámek, kontroluje a zvyšuje `version` (T11 fáze 6).
- **T4 Telefon a jméno klienta:** stejné kontroly jako rezervace (R-08, R-09, uložený tvar `777 123 456`), v Zod i v databázi. Telefon není unikátní (dva lidé se sdíleným číslem, kap. 4).
- **T5 Audit klientů:** nové akce `client.created`, `client.updated`, `note.created`, `note.updated`, `note.deleted`, `booking.client_assigned`. Žádný záznam nenese jméno, telefon, adresu ani text poznámky, jen ID a názvy změněných polí (jako otázka 82); kontrola v databázi se rozšíří na `client.*` a `note.*`. Výpis doplní jméno z karty. `entity_id` záznamů `client.*` i `note.*` je ID klienta, ID poznámky jde do `after`/`before` jako `noteId`; filtr podle klienta pak najde i smazanou poznámku (Codex 2026-11-10). `booking.client_assigned` nese `clientId` před a po (ID, ne osobní údaj).
- **T6 Filtr podle klienta:** `app/` získá ID rezervací klienta přes `bookings` a zavolá `audit.listAudit` s ID klienta a seznamem ID rezervací (`entity_id = any(…)`, index z migrace 0015). Platí současné přiřazení, ne přiřazení v okamžiku záznamu (L-3/AK2). Rezervace smazané před filtrem už k klientovi vazbu nemají; jejich záznamy filtr nenajde (přijatelné, M-11 je smazala záměrně).
- **T9 Testy uzavřených fází (Codex 2026-11-10):** po kroku 4 projdou nezměněné testy fází 2 a 6 dvakrát za sebou (druhý běh má v databázi klienty z prvního), počty auditních záznamů v nich ověřím, ať nové akce `client.created` nezmění očekávání.
- **T7 Práva:** role `massage_runtime` dostane `SELECT, INSERT, UPDATE` na `clients` a `SELECT, INSERT, UPDATE, DELETE` na `client_notes`; na `clients` bez `DELETE` (otázka 88 c).
- **T8 Stránky:** `/sprava/klienti` (seznam), `/sprava/klienti/[id]` (karta, kontakty, historie, poznámky), odkaz „Klienti“ v menu, výběr klienta v liště, detailu a ručním zápisu, filtr „Klient“ v auditu. Texty v `cs.ts`.

## Hotovo, když (kontroluje skript, ne dojem)

1. `npm run check` zelený lokálně i v CI, uzavřené fáze 1–6 dál procházejí (test M-1/AK1 beze změny očekávání).
2. `npm run check:requirements -- --phase 7` projde.
3. Integrační testy pod rolí aplikace: potvrzení s novým i existujícím klientem v jedné transakci, souběh dvou potvrzení, audit bez osobních údajů a obsahu poznámek (ověřeno v databázi), filtr auditu podle klienta.
4. Playwright lokálně: potvrzení s výběrem klienta, karta, úprava kontaktů, poznámky, filtr auditu.
5. Vložené chyby (doplním v kroku 7): automatické přiřazení podle telefonu, potvrzení bez založení klienta, text poznámky v auditu, karta bez přihlášení, filtr klienta bez jeho rezervací, poznámka navázaná na cizí rezervaci. Nějaký test je chytí.
6. Na veřejné adrese projdou testy jen pro čtení a Tomáš ručně ověří kartotéku.

## Kroky

| # | Krok | Typ | Co se děje | Hotovo, když |
|---|---|---|---|---|
| 1 | Rozhodnutí a kritéria | čeká na Tomáše | Odpovědi 84–89, druhý názor Codexu, kritéria do spec.md. | Kritéria ve spec.md |
| 2 | Dokumentace | ověřování | PostgreSQL 18: porovnání bez diakritiky, `any(array)`. Modul `clients` do architecture.md. | Fakta v decisions.md, pravidla v architecture.md |
| 3 | Modul a migrace | práce | `clients`, `client_notes`, `bookings.client_id`, práva, akce auditu. | Testy; commit |
| 4 | Potvrzení s klientem | práce | T2, T3, lišta, detail, ruční zápis, změna přiřazení. | Testy; commit |
| 5 | Seznam a karta | práce | Seznam, kontakty, historie, poznámky. | Testy; commit |
| 6 | Filtr auditu | práce | L-3/AK2, texty nových akcí. | Testy; commit |
| 7 | Testy a kontrola | ověřování | Playwright, `--phase 7`, vložené chyby. | Vše zelené, chyby chycené |
| 8 | Review Codexem | ověřování | Hranice modulů, osobní údaje v auditu, odchylky od spec. | Žádný otevřený nález vysoké závažnosti |
| 9 | Databáze na internetu | čeká na Tomáše | `npm run db:setup-deployed` (migrace, práva). | Skript skončí ✔ |
| 10 | Push a nasazení | čeká na Tomáše | Push na „push“, CI, Vercel. | CI zelené, produkce na novém commitu |
| 11 | Ověření na internetu | čeká na Tomáše | Testy jen pro čtení; Tomáš potvrdí rezervaci s klientem, projde kartu a poznámky. | Testy projdou, Tomáš potvrdí |
| 12 | Schválení fáze | čeká na Tomáše | Shrnutí, důkazy, `--phase 7`. | Tomášovo OK, „Uzavřené fáze: 1–7.“ |

## Commity

Lokální commit po každém kroku 3–6 se zelenou kontrolou. Push až po kroku 9.

## Rizika

- Změna potvrzení sahá na uzavřené fáze 2 a 6 (M-3/AK1, AK4, M-1/AK1). Jejich očekávání se nemění; testy, které potvrzují s návrhem klienta, by musely volit, proto testovací rezervace mají náhodný telefon.
- Zdravotní údaje v poznámkách (kap. 15 bod 2): ukázka má jen vymyšlená data, ostrý provoz je musí vyřešit.
- Mezi migrací na Neonu a nasazením stará verze nezná `client_id`; sloupec je nepovinný, takže jí nevadí.

## Čas (jen pro nás)

| Krok | Začátek | Konec | Poznámka |
|---|---|---|---|
| | | | |

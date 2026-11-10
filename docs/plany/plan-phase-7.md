# Plán fáze 7: Kartotéka a poznámky

Diagram: [plan-phase-7.html](plan-phase-7.html)

## Kde navázat (stav 2026-11-10)

- Plán napsán, čeká na odpovědi 84–89 (krok 1), pak kritéria do spec.md. Otázky číslovat od 90.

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

### Kritéria k doplnění do spec.md (podle odpovědí; návrh)

| ID | Kritérium | Fáze |
|---|---|---|
| M-6/AK1 | Potvrzení čekající rezervace v liště i v detailu nabídne „Nový klient“ a klienty se stejným telefonem nebo jménem; bez návrhu je nový klient předvybraný, s návrhem musí majitelka zvolit. Potvrzení, založení klienta, přiřazení a audit jsou v jedné transakci. | 7 |
| M-6/AK2 | Klient se nikdy nepřiřadí sám: ani shoda telefonu nepřiřadí rezervaci bez volby majitelky. | 7 |
| M-6/AK3 | Seznam klientů abecedně, po 50, hledání podle části jména nebo telefonu (v jakémkoli zápisu čísla). | 7 |
| M-6/AK4 | Karta klienta: kontakty (jméno, telefon, adresa) jde upravit se stejnými kontrolami jako v rezervaci (R-08, R-09); úprava rezervace nemění. Historie ukáže všechny jeho rezervace všech stavů, nejnovější první, s odkazem na detail. | 7 |
| M-6/AK5 | Poznámka: přidat, upravit, smazat; 1–2 000 znaků, volitelně navázaná jen na rezervaci téhož klienta. Audit bez obsahu poznámky a bez kontaktů klienta (L-1). Ověřeno v databázi. | 7 |
| M-6/AK6 | Ruční zápis přiřadí klienta stejně jako potvrzení; v detailu potvrzené rezervace jde klienta změnit, se zápisem do auditu. | 7 |
| M-6/AK7 | Kartotéka a všechny její operace jen pro přihlášenou majitelku (Z-2, Z-3); klient cizí kartu ani poznámku nikdy nedostane (R-12). | 7 |
| L-3/AK2 | Filtr auditu podle klienta ukáže záznamy karty, poznámek a všech jeho rezervací, ve stejném pořadí a po 50 jako L-3/AK1. | 7 |

## Technická rozhodnutí (Claude; druhý názor Codexu v kroku 1)

- **T1 Hranice modulů:** nový modul `clients` (tabulky `clients`, `client_notes`). Rezervace dostane sloupec `client_id` (nepovinný, cizí klíč ve vlastní migraci, A-3). Potvrzení a ruční zápis jsou operace `bookings`, takže klienta zakládá `bookings` přes `clients.createClient(tx, …)` ve své transakci; směr závislosti `bookings → clients`. `clients` rezervace nikdy nečte (A-6). Historii rezervací na kartě skládá `app/` (`clients.clientCard` + `bookings.clientBookings`), stejně jako jména ve výpisu auditu (architecture.md, otázka 82).
- **T2 Návrhy klientů:** `clients.suggestClients(token, [{phone, name}])` jedním dotazem pro celou lištu; shoda telefonu přesná (uložený tvar), shoda jména bez ohledu na velikost písmen a diakritiku jen tehdy, jestli to PostgreSQL 18 umí bez rozšíření (ověřím v kroku 2, jinak jen velikost písmen).
- **T3 Potvrzení:** `confirmBooking` dostane volbu klienta (`new` / ID). Zvolený klient musí existovat (jinak `CLIENT_NOT_FOUND`); nový klient vznikne z údajů rezervace. Opakované potvrzení (M-3/AK4) klienta nezaloží podruhé.
- **T4 Telefon a jméno klienta:** stejné kontroly jako rezervace (R-08, R-09, uložený tvar `777 123 456`), v Zod i v databázi. Telefon není unikátní (dva lidé se sdíleným číslem, kap. 4).
- **T5 Audit klientů:** nové akce `client.created`, `client.updated`, `note.created`, `note.updated`, `note.deleted`, `booking.client_assigned`. Žádný záznam nenese jméno, telefon, adresu ani text poznámky, jen ID a názvy změněných polí (jako otázka 82); kontrola v databázi se rozšíří na `client.*` a `note.*`. Výpis doplní jméno z karty.
- **T6 Filtr podle klienta:** `app/` získá ID rezervací klienta přes `bookings` a zavolá `audit.listAudit` s ID klienta a seznamem ID rezervací (`entity_id = any(…)`, index z migrace 0015). Rezervace smazané před filtrem už k klientovi vazbu nemají; jejich záznamy filtr nenajde (přijatelné, M-11 je smazala záměrně).
- **T7 Práva:** role `massage_runtime` dostane `SELECT, INSERT, UPDATE` na `clients` a `SELECT, INSERT, UPDATE, DELETE` na `client_notes`; na `clients` bez `DELETE` (otázka 88 c).
- **T8 Stránky:** `/sprava/klienti` (seznam, hledání v adrese `?q=`), `/sprava/klienti/[id]` (karta, kontakty, historie, poznámky), odkaz „Klienti“ v menu, výběr klienta v liště, detailu a ručním zápisu, filtr „Klient“ v auditu. Texty v `cs.ts`.

## Hotovo, když (kontroluje skript, ne dojem)

1. `npm run check` zelený lokálně i v CI, uzavřené fáze 1–6 dál procházejí (test M-1/AK1 beze změny očekávání).
2. `npm run check:requirements -- --phase 7` projde.
3. Integrační testy pod rolí aplikace: potvrzení s novým i existujícím klientem v jedné transakci, souběh dvou potvrzení, audit bez osobních údajů a obsahu poznámek (ověřeno v databázi), filtr auditu podle klienta.
4. Playwright lokálně: potvrzení s výběrem klienta, karta, úprava kontaktů, poznámky, hledání, filtr auditu.
5. Vložené chyby (doplním v kroku 7): automatické přiřazení podle telefonu, potvrzení bez založení klienta, text poznámky v auditu, karta bez přihlášení, filtr klienta bez jeho rezervací, poznámka navázaná na cizí rezervaci. Nějaký test je chytí.
6. Na veřejné adrese projdou testy jen pro čtení a Tomáš ručně ověří kartotéku.

## Kroky

| # | Krok | Typ | Co se děje | Hotovo, když |
|---|---|---|---|---|
| 1 | Rozhodnutí a kritéria | čeká na Tomáše | Odpovědi 84–89, druhý názor Codexu, kritéria do spec.md. | Kritéria ve spec.md |
| 2 | Dokumentace | ověřování | PostgreSQL 18: porovnání bez diakritiky, `any(array)`. Modul `clients` do architecture.md. | Fakta v decisions.md, pravidla v architecture.md |
| 3 | Modul a migrace | práce | `clients`, `client_notes`, `bookings.client_id`, práva, akce auditu. | Testy; commit |
| 4 | Potvrzení s klientem | práce | T2, T3, lišta, detail, ruční zápis, změna přiřazení. | Testy; commit |
| 5 | Seznam a karta | práce | Hledání, kontakty, historie, poznámky. | Testy; commit |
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

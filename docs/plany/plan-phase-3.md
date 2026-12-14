# Plán fáze 3: Dostupnost a rozvrh

Diagram: [plan-phase-3.html](plan-phase-3.html)

## Kde navázat (stav 2026-11-07)

- Fáze 2 uzavřena 2026-11-07. Plán fáze 3 napsán. Tomáš odpověděl (2026-11-07): 32 uzávěrka v neděli večer je v pořádku (kalendářní den); 33 pauza kolem blokace se neřeší. Druhý názor Codexu na T1–T8 hotový a zapsaný níže. 34 ano: kritéria zapsána do spec.md. Kroky 1–3 hotové (fakta z dokumentace v decisions.md; modul `settings` s tabulkami `weekly_schedule`, `booking_rules`, `blocks`, migrace 0004 s výchozími hodnotami, role smí jen číst). Krok 4 hotový: `bookings/domain/availability.ts` (volné začátky a kontrola jednoho začátku), 25 doménových testů; vložené chyby 10/10 chycené (hranice překryvu `<` → `<=`, uzávěrka `>=` → `>`, uzávěrka v UTC, nejzazší den +1, dnešek povolen, pauza na přesun jen jedním směrem, konec služby po zavírací době, mřížka 15 místo intervalu, bez ochrany dvojznačného času, blokace ignorovány). R-16/AK1–2 v `prague-time.test.ts`. Kroky 5–7 hotové (jeden commit, API a obrazovka se měnily spolu): kolona `location`, pojistka `bookings_no_overlap` (migrace 0005), zámek `pg_advisory_xact_lock`, „teď“ až po zámku, opakovaný formulář před kontrolou času, nové kódy chyb; obrazovka: služba a den metodou GET (`?sluzba=&den=`), volné časy jako přepínače (radio) ve skupině „Čas“ (velká tlačítka z nich udělá vzhled ve fázi 8), dočasná mřížka z fáze 2 smazána. Ověřeno: migrace na datech s překryvem selže celá (testovací DB s 13 281 překrývajícími se dvojicemi: kolona `location` nevznikla, v historii zůstalo 5 migrací); `db:setup-deployed` proto nejdřív spočítá překryvy a při nálezu skončí bez změny. Bez zámku selhal test R-01/AK8 v 5 z 5 běhů. Testy každého souboru mají vlastní dny a čistí je; pravidla mění jen `tests/integration/availability.test.ts`. Nález v testu (ne v aplikaci): `getByRole("radio").count()` hned po načtení vrátil 0, i když HTML mělo 15 přepínačů; test teď čeká na časy nebo na větu „V tento den není volný termín“. `npm run check` 188 testů, `--phase 3` ok, Playwright 12/12, kontrola buildu ok. `db:setup-deployed` přijímá adresu z Neonu tak, jak ji Neon nabízí, a sám ji upraví (Tomáš: „co jde přes script, vše přes script“). Kroky 8–9 hotové (2026-11-07): Tomáš spustil `npm run db:setup-deployed` (migrace 0004–0005 na Neonu), push `504652f`, CI zelené (run 42397673074), Vercel nasadil; veřejný web nabízí v pondělí 9. 11. časy 9:00–16:00 po 30 min a v sobotu „V tento den není volný termín.“; Playwright jen ke čtení proti veřejné adrese 7/7. Krok 10 hotový (2026-11-07): Tomáš udělal rezervaci na veřejném webu, „časy z nabídky ubývají“. Krok 11 hotový (2026-11-07): Codex posoudil kód fáze 3 (odpověď ve scratchpadu `codex-2026-11-07-phase3-review`, mimo repozitář). Opraveno, u každého bodu test, který před opravou padal nebo chytil vloženou chybu: (a) pauza se vyžadovala i k masáži jiného dne (R-02 „před první a po poslední masáži dne se nevyžaduje“) – pauza jen mezi masážemi téhož pražského dne; (b) služba končící ve 24:00 neprošla – konec služby se porovnává jako okamžik; (c) 29. 3. se nenabízel začátek 1:30, který existuje jednou (konec ve 3:00 je pořád v pracovní době) – stejná oprava; (d) blokace v databázi neměla test přes nabídku a odeslání – nový test chytil vloženou chybu „blokace se ignorují“; (e) test zpětného vrácení zapisoval do skutečného zítřka a čekal libovolnou chybu – teď pevný den souboru a kód 23514 auditu. Odloženo do fáze 4 (s obrazovkou rozvrhu): kontrola v databázi připustí den s vyplněným jen jedním časem (`opens_at` bez `closes_at`), oprava potřebuje novou migraci. Odmítnuto: „test souběhu nemusí zámek odhalit“ (bez zámku selhal 5 z 5 běhů; plná jistota by chtěla zásah do kódu jen kvůli testu); „časy nejsou tlačítka“ (přepínače rozhodnuty v kroku 6, vzhled ve fázi 8). `npm run check` 192 testů, `--phase 3` ok, Playwright 12/12. Krok 12 hotový (2026-11-07): Tomáš fázi 3 schválil (otázka 35, „souhlas“); „Uzavřené fáze: 1, 2, 3.“ ve spec.md. Fáze 3 uzavřena. Další: push (čeká na Tomášovo „push“), pak plán fáze 4 (služby a nastavení v aplikaci; vzít s sebou odloženou kontrolu rozvrhu). Otázky Tomášovi číslovat od 36.
- Push hotový (2026-11-07). Plán fáze 4: [plan-phase-4.md](plan-phase-4.md).
- Ověřeno před plánem (2026-11-07): Neon podporuje `btree_gist` (dokumentace Neonu, seznam rozšíření, přes Context7), ale není potřeba: vyloučení překryvu nad `tstzrange` s podmínkou `status <> 'cancelled'` funguje bez něj (lokální PostgreSQL, pokus v transakci vrácené zpět: sousední rezervace 9–10 a 10–11 projdou, zrušená nepřekáží, překryv o minutu skončí chybou 23P01).
- Otázky Tomášovi číslovat od 35.

## Cíl

Klient uvidí jen časy, které jsou opravdu volné, a nic jiného neodešle: rozvrh, blokace, mezery mezi masážemi, interval začátků, uzávěrka a nejzazší termín. Dvě současná odeslání nikdy neuloží dvě kolidující rezervace. Bez obrazovek pro nastavení (fáze 4) a pro blokace (fáze 6): rozvrh, pravidla a blokace jsou ve fázi 3 jen data v databázi.

## Požadavky fáze 3 (sloupec Fáze ve spec.md)

R-01 obsazený čas a překryv, R-02 mezery, R-03 interval začátků, R-04 pracovní doba, R-05 uzávěrka a nejzazší termín (bez AK5, ta je ve fázi 4), R-16 čas v UTC a Europe/Prague, F-3 výběr dne a volné časy jako tlačítka.

## Kritéria

Všechna ve spec.md (schváleno Tomášem 2026-11-07, otázka 34): R-01/AK1–9, R-02/AK1–4 a AK6–7, R-03/AK1–2 a AK4, R-04/AK1–4, R-05/AK1–4 a AK6–8, R-16/AK1–4, F-3/AK1. Nová kritéria dostala čísla za kritérii fáze 4, která už ve spec byla (R-02/AK5, R-03/AK3, R-05/AK5).

Rozsahy nastavení (pauza u nás, interval) patří k obrazovce nastavení ve fázi 4, ne sem.

## Otázky pro Tomáše

32. **Uzávěrka přes víkend.** Spec říká „nejpozději den předem do 18:00“. Rezervaci na pondělí tedy klient pošle nejpozději v neděli v 18:00, i když masérka v neděli nepracuje a uvidí ji až v pondělí ráno. Rezervace čeká na potvrzení, takže se nic nestane, když ji masérka potvrdí telefonicky až v pondělí. **Návrh:** ano, kalendářní den, jak je ve spec. Druhá možnost: „poslední pracovní den předem do 18:00“ (na pondělí do pátku 18:00) je přísnější pro klienty a složitější.
33. **Pauza kolem blokace.** Příklad: masérka má v 12:00 lékaře (blokace 12:00–13:00) a v 11:00–12:00 masáž u klienta. Má aplikace mezi nimi vynutit pauzu na přesun 30 min? **Návrh:** ne. Pravidlo R-02 mluví o mezeře mezi dvěma masážemi a blokaci si masérka zakládá sama, takže si ji může nastavit s rezervou (třeba 11:30–13:00).
34. **Kritéria výše.** Souhlasíš s doplněním kritérií F-3/AK1, R-01/AK9, R-02/AK5–6, R-03/AK3, R-04/AK4, R-05/AK7–8 a R-16/AK4 do spec.md (podle odpovědí na 32 a 33)? **Návrh:** ano.

## Technická rozhodnutí (Claude; druhý názor Codexu v kroku 1)

- **T1 Modul `settings`** (je v seznamu modulů architektury, zatím prázdný): tabulky `weekly_schedule` (den v týdnu, začátek a konec, nebo zavřeno), `booking_rules` (jediný řádek: pauza na přesun 30, pauza u nás 0, interval 30, uzávěrka 18:00, nejdál 90 dní) a `blocks` (od, do). Výchozí hodnoty vloží migrace. Ukázkový rozvrh Po–Pá 9:00–17:00, So–Ne zavřeno (vymyšlená data, kritéria R-04 počítají s 9:00–17:00). Bez obrazovek.
- **T2 Místo masáže:** kolona `location` v rezervacích (`at_home` / `at_client`, výchozí `at_home`), protože ji potřebuje pravidlo R-02 už teď. Klientský formulář dál ukládá jen „u nás“; výběr místa (F-2) je ve fázi 5. Pauza na přesun se proto ve fázi 3 testuje v doméně, ne přes obrazovku.
- **T3 Výpočet volných časů** jako čistá funkce v `bookings/domain` (bez databáze, A-4): vstup den, pravidla, rozvrh dne, služba, obsazené úseky (rezervace s místem, blokace), „teď“; výstup seznam volných začátků. Stejná funkce rozhoduje o nabídce i o kontrole při odeslání, aby se nemohly rozejít.
- **T4 Pojistka v databázi (R-01/AK6):** vyloučení překryvu `EXCLUDE USING gist (tstzrange(starts_at, ends_at, '[)') WITH &&) WHERE (status <> 'cancelled')` ve vlastní migraci. Ověřeno lokálně, `btree_gist` se nezapíná; zápis z decisions.md (2026-11-06, „btree_gist ve fázi 3“) se tím ruší.
- **T5 Souběh (R-01/AK7–8):** transakce vytvoření rezervace si nejdřív vezme zámek `pg_advisory_xact_lock` s pevným klíčem (jedna masérka, malý provoz), pak znovu spočítá volné časy a teprve potom zapíše. Dvě současná odeslání tak proběhnou za sebou. Alternativa (úroveň izolace SERIALIZABLE a opakování) je složitější; posoudí Codex.
- **T6 Obrazovka F-3:** výběr dne odkazem s datem v adrese (`?den=2026-11-12`, funguje i bez JavaScriptu), volné časy jako tlačítka odeslání formuláře. Dočasná mřížka z fáze 2 (`requested-time.ts`) se smaže, ne obalí. Vzhled až ve fázi 8.
- **T7 Čas:** stávající převod Praha ↔ UTC (`prague-time.ts`) zůstává, přibudou testy R-16 včetně dnů přechodu 2026-03-29 a 2026-10-25.
- **Doplněno po druhém názoru Codexu (2026-11-07, odpověď ve scratchpadu `codex-2026-11-07-phase3-decisions`):**
  - T5: po získání zámku nejdřív hledat již uložený `formToken` (opakované odeslání vrátí původní rezervaci, ne „obsazeno“), teprve potom kontrolovat dostupnost. „Teď“ pro uzávěrku se bere až po získání zámku, ne před transakcí (jinak by čekání přes 18:00 nebo přes půlnoc propustilo pozdní rezervaci). Čtení obsazenosti až po zámku, úroveň izolace READ COMMITTED.
  - T6: nabídka časů patří ke zvolené službě (volnost závisí na délce). Služba i den se vybírají jedním formulářem metodou GET (`?sluzba=…&den=…`), takže změna služby nabídku přepočítá i bez JavaScriptu.
  - T7: čas, který v Praze neexistuje (jarní přechod 2:00–3:00) nebo se opakuje (podzimní 2:00–3:00), se nenabízí: doména ověří, že převod tam a zpět vrátí stejný čas. S rozvrhem 9–17 se to neprojeví, ochrana je pro rozvrh nastavitelný ve fázi 4.
  - Odmítnuto: „ukázkový rozvrh není skutečný rozvrh masérky“ (spec: data jsou jen vymyšlená); „kontrola T8 neověří pauzy starých rezervací“ (R-02 platí pro nové rezervace, staré jsou testovací data).
  - Shoda: zámek v transakci je pro jednu masérku jednodušší než SERIALIZABLE s opakováním; T4 odpovídá R-01; `btree_gist` není potřeba.
- **T8 Data na Neonu:** před migrací s pojistkou T4 se ověří, že Tomášovy testovací rezervace na Neonu se nepřekrývají (jinak migrace selže). Kontrolu udělá skript v rámci `npm run db:setup-deployed`, ne ruční dotaz.

## Hotovo, když (kontroluje skript, ne dojem)

1. `npm run check` zelený lokálně i v CI, s uzavřenými fázemi 1 a 2.
2. `npm run check:requirements -- --phase 3` projde: každý požadavek a kritérium fáze 3 má procházející test.
3. Pravidla R-01 až R-05 a R-16 mají testy v doméně (bez databáze) a každá hranice z kritérií má vlastní případ.
4. Integrační test ukáže, že databáze odmítne překryv i mimo aplikaci (R-01/AK6) a že ze dvou současných odeslání se uloží právě jedno (R-01/AK7–8).
5. Playwright: klient vybere den, vidí jen volné časy, obsazený čas po rezervaci zmizí (F-3, R-01/AK1).
6. Vložená chyba do každého pravidla (např. `<` místo `<=` na hranici) nějaký test chytí; ověřím ručně na vzorku a zapíšu.
7. Na veřejné adrese projdou testy jen pro čtení a Tomáš ručně ověří, že obsazený čas se znovu nenabídne.

## Kroky

| # | Krok | Typ | Co se děje | Hotovo, když |
|---|---|---|---|---|
| 1 | Rozhodnutí a kritéria | hotovo | Odpovědi 32–34, kritéria do spec.md, Codex k T1–T8. | Kritéria ve spec.md, rozhodnutí v tomto plánu |
| 2 | Dokumentace | hotovo | Context7: Drizzle (vlastní migrace, tabulky), PostgreSQL (vyloučení překryvu, zámky `pg_advisory_xact_lock`), Next.js (`searchParams` s `cacheComponents`). | Fakta v decisions.md |
| 3 | Modul nastavení | hotovo | Tabulky rozvrhu, pravidel a blokací, migrace s výchozími hodnotami, čtení přes `api.ts` s předanou transakcí, práva role `massage_runtime`. | Integrační test čtení, test práv |
| 4 | Pravidla dostupnosti | hotovo | Čistá funkce volných časů (R-01 až R-05, R-16), testy hranic v doméně. | Doménové testy všech kritérií |
| 5 | Rezervace s pravidly | hotovo | Kolona místa, pojistka překryvu, zámek, kontrola při odeslání, nové kódy chyb (např. `SLOT_TAKEN`). | Integrační testy R-01/AK1–9 |
| 6 | Obrazovka výběru | hotovo | Výběr dne, volné časy jako tlačítka, smazání dočasné mřížky, texty v cs.ts. | Build projde |
| 7 | Testy a kontrola | hotovo | Playwright F-3, `--phase 3`, vložené chyby na vzorku pravidel. | Vše zelené, vložené chyby chycené |
| 8 | Databáze na internetu | hotovo | `npm run db:setup-deployed` (kontrola překryvu starých rezervací, migrace, práva). | Skript skončí ✔ |
| 9 | Push a nasazení | hotovo | Push na „push“, CI, Vercel. | CI zelené, Vercel nasadil |
| 10 | Ověření na internetu | hotovo | Testy jen pro čtení, Tomáš zkusí rezervaci a ověří, že čas zmizel. | Testy projdou, Tomáš potvrdí |
| 11 | Review Codexem | hotovo | Pravidla a hranice, souběh, odchylky od spec, nadbytečný kód. | Žádný otevřený nález vysoké závažnosti |
| 12 | Schválení fáze | hotovo | Shrnutí, důkazy, `--phase 3`. | Tomášovo OK, „Uzavřené fáze: 1, 2, 3.“ |

## Commity

Lokální commit po každém kroku 3–7 se zelenou kontrolou. Push až po kroku 8 (kód potřebuje nové tabulky na Neonu).

## Rizika

- Pravidla dostupnosti jsou jádro aplikace a mají hodně hranic. Proto čistá funkce bez databáze a test ke každé hranici.
- Souběh se špatně testuje: test musí odeslání opravdu pustit najednou (dvě spojení do databáze), jinak projde i bez zámku. Ověřím vložením chyby (zámek vypnout, test musí spadnout).
- Migrace s pojistkou selže, pokud se na Neonu některé rezervace překrývají. Proto kontrola předem (T8).
- Neon Free uspává databázi; testy proti veřejné adrese počítají s delší první odpovědí.

## Čas (jen pro nás)

| Krok | Začátek | Konec | Poznámka |
|---|---|---|---|
| | | | |

# Plán fáze 2: Chodící kostra

Stav: rozhodnutí uzavřena 2026-11-07 (Tomáš je svěřil Claude + Codex) · 2026-11-07 · Diagram: [plan-phase-2.html](plan-phase-2.html) · Specifikace: [../spec.md](../spec.md), kapitola 14

## Kde navázat (stav 2026-11-07)

- Fáze 1 uzavřena (Tomáš 2026-11-07, „Uzavřené fáze: 1.“).
- Rozhodnutí 25–34 uzavřena 2026-11-07: Tomáš je svěřil Claudovi a Codexu („dojděte k nejlepšímu závěru“), dvě kola druhého názoru, shoda. Kritéria zapsána ve spec.md. Kroky 2–6 bez obrazovek hotové (2026-11-07): `src/shared` (Result, technický log), předání transakce (`Tx`, pravidla A-18, A-19), moduly služeb, auditu a rezervací (vytvoření rezervace), migrace se službou. Krok 7 hotový (2026-11-07): modul přihlášení (scrypt, session v DB, limit pokusů), skript `npm run owner:set-password`, seznam a potvrzení rezervace; testy v `tests/integration/owner.test.ts` (jeden soubor, protože sdílí účet a počítadlo pokusů). Kroky 8–9 hotové (2026-11-07): obrazovky (objednávka, potvrzení, správa s přihlášením, potvrzením a odhlášením), vlastní kontrola Origin, Playwright s Chromiem lokálně i v CI; `--phase 2` prochází. Nález v testu (ne v aplikaci): `route.continue` hlavičku Origin nezměnil, test proto používá `route.fetch`; vypnutí vlastní kontroly Origin test chytí. Omezená role `massage_runtime` hotová (2026-11-07): práva v `scripts/db/runtime-grants.sql` (nastaví je `npm run db:migrate`), test práv 17 případů (přidané právo přepisovat audit test chytil), Playwright lokálně i v CI s aplikací pod touto rolí. Lokální role založena Tomášem (`scripts/db/runtime-role-test.sql`). Obrazovky (`d7a71f2`) se pushnou až po migraci Neonu. Krok 10 hotový (2026-11-07): Tomáš spustil `npm run db:setup-deployed` (migrace, role `massage_runtime` s vygenerovaným heslem, práva, heslo majitelky) a přepsal `DATABASE_URL` ve Vercelu; push, CI zelené (run 42381615493, poprvé s Chromiem a rolí), veřejný web ukazuje službu z databáze, Playwright jen ke čtení proti veřejné adrese 4/4. Krok 11 hotový (2026-11-07): Tomáš ručně vytvořil rezervaci a potvrdil ji na `/sprava`; audit v Neonu má `booking.created` (client) a `booking.confirmed` (owner); `pg_stat_activity` ukazuje připojení webu jako `massage_runtime`. Krok 12 hotový (2026-11-07): Codex posoudil přihlášení a kontrolu Origin (odpověď ve scratchpadu `codex-2026-11-07-phase2-review`, mimo repozitář). Opraveno a ověřeno testem, který před opravou padal: (a) přihlášení běžící souběžně se změnou hesla změnu přežilo (Z-1/AK6) – session si pamatuje verzi hesla (`sessions.password_set_at` = `owner.updated_at`), migrace `0003`; (b) délka hesla se v přihlášení počítala v jednotkách UTF-16, ve skriptu ve znacích – 129 emoji šlo nastavit, ale ne se přihlásit; formulář `maxLength` 512; (c) Origin test byl jen u rezervace – přidán pro přihlášení, potvrzení a odhlášení, vypnutou kontrolu chytí všechny tři. Odmítnuto: shoda jen hostitele bez schématu (http vs https) – Vercel http přesměruje na https a cookie je `__Host-` Secure. Otázka 29 uzavřena: Z-1/AK3 přepsáno na klouzavé okno 15 minut (`8783e4d`). Tomáš spustil `npm run db:setup-deployed` (migrace 0003 na Neonu, podle Tomáše „hotovo“), push `8783e4d`, CI zelené (run 42385787978), Vercel nasadil, Playwright jen ke čtení proti veřejné adrese 7/7. Tomáš se na veřejném `/sprava` přihlásil a odhlásil (2026-11-07): migrace 0003 na Neonu i ruční odhlášení ověřeny. Před uzavřením fáze (otázka 31): prošlá přihlášení se mažou při každém přihlášení (test před opravou padal); `x-forwarded-host` podle dokumentace Vercelu (Request headers, přes Context7 2026-11-07) „is identical to the host header“ – že hodnotu od návštěvníka přepíše, výslovně neříká a reálně to neověřujeme (šlo by jen zápisem na ostrý web); pro ochranu formulářů to nevadí, prohlížeč oběti tuto hlavičku na cizí web bez souhlasu serveru nepošle. Zůstává na později: zablokování přihlášení cizími neúspěšnými pokusy (řešit podle reálného provozu). Krok 13 hotový (2026-11-07): Tomáš fázi 2 schválil (otázka 30, „ano, uzavři fázi 2“); „Uzavřené fáze: 1, 2.“ ve spec.md. Fáze 2 uzavřena. Otázka 28 (heslo správce Neonu) zůstává volitelná. Otázky Tomášovi číslovat od 30.

## Cíl

Tenká, ale celá cesta: klient vybere jedinou službu a čas, rezervace se uloží, majitelka se přihlásí, uvidí seznam a rezervaci potvrdí, obě změny jsou v auditním logu, všechno běží na internetu. Bez pravidel dostupnosti (fáze 3), bez kontroly obsazenosti a bez vzhledu (fáze 8). Smysl: první modul ověří tvar architektury (Result, transakce přes moduly, audit) dřív, než přijdou složitá pravidla.

## Požadavky fáze 2 (sloupec Fáze ve spec.md)

R-19 patička, F-1 výběr služby, F-6 potvrzení na obrazovce, M-2/AK1 seznam rezervací, M-3/AK1 potvrzení, L-1 auditní log, L-2 technický log, Z-1 přihlášení, Z-2 ověření přihlášení na serveru, Z-3 ochrana formulářů, N-4 jen čeština.

## Kritéria

Jsou ve spec.md (řádky `…/AKn` s fází 2): F-1/AK1, F-6/AK1–3, M-2/AK1, M-3/AK1 a AK4, L-1/AK1–3, L-2/AK1, Z-1/AK1–6, Z-2/AK1, Z-3/AK1. Další kritéria L-1 (služby, rozvrh, blokace, klienti, poznámky) přibudou ve fázích, kdy tyto funkce vzniknou.

## Rozhodnutí (2026-11-07, Claude + Codex ve dvou kolech)

Tomáš: „těmto tématům nerozumím, proto dojděte k nejlepšímu závěru s Codexem“. Odpovědi Codexu: scratchpad `codex-2026-11-07-phase2-decisions` a `…-r2` (mimo repozitář).

1. **Otisk hesla:** scrypt z `node:crypto`, N=2^17, r=8, p=1 (minimum OWASP, ověřeno v Password Storage Cheat Sheet), `maxmem` 192 MiB (bez něj Node 24 hlásí `ERR_CRYPTO_INVALID_SCRYPT_PARAMS`, ověřeno), sůl 16 B, výstup 32 B, uloženo i s parametry, porovnání `timingSafeEqual`, asynchronně. Jeden výpočet ~320 ms (notebook). Heslo 12–256 znaků, nic se neořezává.
2. **Přihlášení:** vlastní v databázi. Token 32 náhodných bajtů, v DB jen SHA-256. Cookie `__Host-session` (Secure, HttpOnly, SameSite=Lax, Path=/). Platnost 12 h bez prodlužování (Codex souhlasí, 8 h byl jen návrh). Odhlášení maže session, změna hesla maže všechny.
3. **Limit pokusů** v PostgreSQL: 5 neúspěchů / 15 min z jedné IP, 20 / 15 min na účet. Pokus se **zapíše dřív**, než se počítá scrypt, a započítává se i rozpracovaný (jinak souběžné pokusy limit obejdou – Codex 2. kolo, vysoká). Transakce nedrží během scryptu. IP: `x-forwarded-for` od Vercelu (Vercel hlavičku přepisuje a nepřeposílá cizí IP, ověřeno v dokumentaci Vercelu přes Context7). Lokálně a v CI pevný testovací identifikátor. Záznamy starší 15 min se mažou.
4. **Ochrana formulářů:** vestavěná kontrola Next.js + vlastní ve všech akcích, které mění data: Origin musí existovat a jeho host se musí shodovat s adresou webu; `null` nebo chybějící Origin se odmítne. Adresa webu: shoda s hlavičkou Host (stejné porovnání jako Next.js), bez nové proměnné prostředí, takže P-3 zůstává beze změny. Codex doporučil spíš pevně zapsaný původ; zvolil jsem Host, protože lokální testy běží na jiné adrese a podvrhnout Host v prohlížeči oběti nejde. Ověří to test Z-3/AK1 a review v kroku 12.
5. **Výběr času:** zítra až +14 dní, 9:00–16:30 po 30 min, bez kontroly obsazenosti, text „požadovaný termín, potvrdíme telefonicky“. Ukládá se okamžik v UTC z času Europe/Prague. Dvojí odeslání: skryté jednorázové ID formuláře s unikátním omezením.
6. **Služba:** jedna, datovou migrací se stabilním ID; cena a délka vždy z databáze.
7. **Omezený účet `massage_app`:** bez práv měnit schéma; services SELECT, bookings SELECT/INSERT/UPDATE, audit SELECT/INSERT, tabulky přihlášení podle potřeby. Práva v samostatném verzovaném SQL skriptu, ne v migracích (role vzniká v každém prostředí jinak); nová tabulka = práva ve stejném commitu. **CI:** po migracích založí omezenou roli tímto skriptem, integrační testy běží pod ní a test ověří, že změna schématu, změna služby a přepis auditu selžou. Nový tajný údaj (heslo role na Neonu): uložen jen ve Vercelu (Secret) a v Neonu; při úniku čtení a změny rezervací, ne schématu; náprava: nové heslo v Neonu a přepsání proměnné. Než ho Tomáš vytvoří, znovu to vysvětlím.
8. **Migrace na Neon:** ručně z Tomášova počítače, přímé spojení, hlavní účet jen pro ten příkaz.
9. **Heslo majitelky:** `npm run owner:set-password` lokálně, skryté dvojí zadání, otisk lokálně, v DB omezení „jen jedna majitelka“, změna v transakci zruší přihlášení.
10. **Testy obrazovek:** Playwright s Chromiem. Zapisující testy jen lokálně a v CI proti testovací DB, jeden po druhém; pojistka před nimi odmítne veřejnou adresu aplikace i databázi bez `_test` (jako R-20 ve Vitestu). Proti internetu jen GET bez přihlášení.
11. **Technický log:** `console.error` přes malý obal s povolenými poli (kód události, operace, náhodné ID); text chyb databáze se do logu nepředává.

## Hotovo, když (kontroluje skript, ne dojem)

1. `npm run check` zelený lokálně i v CI, včetně matice s uzavřenou fází 1.
2. `npm run check:requirements -- --phase 2` projde: každý požadavek a kritérium fáze 2 má procházející test.
3. Playwright projde celou cestu (klient → uložení → přihlášení → potvrzení → audit) proti lokálnímu serveru v CI.
4. Na veřejné adrese projdou testy jen pro čtení (služba, patička, správa bez přihlášení nic neukáže) a Tomáš ručně udělá jednu rezervaci a potvrdí ji.
5. Aplikace na Vercelu se připojuje omezeným účtem (ověří SQL dotaz na práva účtu); v CI běží integrační testy pod stejně omezenou rolí a test ověří, co role nesmí.
6. Nová pravidla architektury (Result, předání transakce, technický log) jsou v architecture.md a v trvalém testu.
7. Codex review bez otevřeného nálezu vysoké závažnosti.
8. Tomášovo OK.

## Kroky

| # | Krok | Typ | Co se děje | Hotovo, když |
|---|---|---|---|---|
| 1 | Rozhodnutí a kritéria | hotovo | Claude + Codex (2 kola), kritéria ve spec.md. | Zapsáno ve spec.md a v tomto plánu |
| 2 | Dokumentace | ověření | Context7: serverové akce, cookies, Drizzle transakce a migrace; OWASP parametry scrypt; nejnovější verze, pokud přibude knihovna. | Fakta v decisions.md |
| 3 | Společné základy | moje práce | Typ `Result`, předání transakce mezi moduly, technický log bez osobních údajů. Doplnit architecture.md, pravidla a trvalý test. | Trvalý test chytí porušení |
| 4 | Modul služeb | moje práce | Tabulka, migrace s jednou službou, `listActive`. | Test F-1/AK1 |
| 5 | Modul auditu | moje práce | Tabulka (datum, typ, kdo, co, před, po), zápis v cizí transakci. | Testy L-1/AK1–3 |
| 6 | Modul rezervací | moje práce | Vytvoření (jméno, telefon, služba, čas z pevné mřížky), potvrzení, seznam. Zod na vstupu. | Testy F-6/AK1, M-2/AK1, M-3/AK1 (bez obrazovky) |
| 7 | Modul přihlášení | moje práce | Otisk hesla, session v databázi, limit pokusů, odhlášení, skript pro heslo majitelky. | Testy Z-1/AK1–5, Z-2/AK1 |
| 8 | Obrazovky | moje práce | Klient: služba → čas → jméno a telefon → potvrzení. Správa: přihlášení, seznam, Potvrdit. Patička, texty v cs.ts, `lang="cs"`. Bez vzhledu. | Build projde |
| 9 | Testy obrazovek | ověření | Playwright s Chromiem: celá cesta lokálně a v CI; Z-3/AK1; veřejné testy jen čtou. | `--phase 2` projde |
| 10 | Databáze na internetu | čeká na Tomáše | Migrace na Neon, omezený účet, přepsání `DATABASE_URL`, heslo majitelky. Číslované kroky, hesla nikdy do chatu. | `/api/health` ok s novým účtem |
| 11 | Ověření na internetu | ověření | Playwright jen pro čtení proti veřejné adrese; Tomáš zkusí rezervaci a potvrzení. | Test projde, Tomáš potvrdí |
| 12 | Review Codexem | hotovo | Nadbytečný kód, odchylky od specifikace, bezpečnost přihlášení. | Žádný otevřený nález vysoké závažnosti |
| 13 | Schválení fáze | hotovo | Shrnutí, důkazy, `--phase 2`. | Tomášovo OK, „Uzavřené fáze: 1, 2.“ |

## Commity

Lokální commit po každém kroku 3–9 se zelenou kontrolou. Push na Tomášovo „push“ po krocích 3–7 (bez obrazovek) a po krocích 8–9; krok 10 až po pushi, který nese migrace.

## Rizika

- Přihlášení je vlastní kód: chyba tady je bezpečnostní. Proto kritéria Z-1 jako hranice a Codex review zaměřené na přihlášení.
- Předání transakce mezi moduly může narušit pravidlo „modul jen přes api.ts“. Rozhodnu ho v kroku 3 a zapíšu do architecture.md dřív, než ho použije druhý modul.
- Neon Free uspává databázi po 5 minutách: první požadavek po pauze je pomalejší, testy proti veřejné adrese s tím musí počítat (limit čekání).
- Mřížka času ve fázi 2 je dočasná; fáze 3 ji nahradí, ne obalí.

## Čas (jen pro nás)

| Krok | Začátek | Konec | Poznámka |
|---|---|---|---|
| | | | |

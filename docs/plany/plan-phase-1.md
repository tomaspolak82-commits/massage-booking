# Plán fáze 1: Příprava

Stav: schváleno Tomášem 2026-11-07 (fáze uzavřena) · 2026-11-06 · Diagram: [plan-phase-1.html](plan-phase-1.html) · Specifikace: [../spec.md](../spec.md), kapitola 14

## Kde navázat (stav 2026-11-07)

- Hotovo: kroky 1–9. Commity 7dd0e66, 1f42b34, ff16d9b; CI běh 42236937838 zelený (včetně PostgreSQL 18 a Playwright API testu bez prohlížečů).
- Další v pořadí:
  1. ~~Trvalý test pravidel architektury~~ hotovo 2026-11-06: `tests/architecture/` (46 případů: pravidlo + soubor, jen chyby, ~75 s). Po nezávislé recenzi subagentem doplněno S-10 (struktura `tests/`), S-11 (zákaz `eslint-disable` v modulech) a A-17 (test v `domain/` bez databáze); 7 záměrných oslabení pravidel test chytil.
  2. Ochrana proti úniku tajných údajů (Tomáš: „ať nic citlivého není zvenku snadno dostupné“) – commit 5cc4ac7 (před ním lokálně zelené `npm run check` 64 testů, build, `check:build-output`, Playwright 2 prošly + 1 přeskočen do nasazení), **čeká na push a zelené CI**: pravidla P-1 až P-5 (`scripts/check-public-config.mjs`, `scripts/check-build-output.mjs`, `tests/e2e/public-exposure.spec.ts`, nový krok v CI), `vercel.json` (fra1), `poweredByHeader: false`, log `/api/health` bez textu chyby. Dvě nezávislé recenze subagentem, nálezy opraveny a ověřeny (trvalý test 61 případů). Pushnuto, CI zelené (ověřeno 2026-11-07, běh 42294647265).
  3. Krok 10 (rozhodnuto 2026-11-06, viz decisions.md): Neon a Vercel propojit ručně; `DATABASE_URL` jen Production, typ Secret, s `sslmode=verify-full`; ve fázi 1 hlavní účet databáze; 2FA ne (Tomáš). Postup: Neon účet → projekt PG 18 Frankfurt → Vercel účet přes GitHub, GitHub aplikace jen pro repo massage-booking → první nasazení bez proměnné (health 503 je správně) → přidat proměnnou → nové nasazení. Heslo nikdy nevkládat do chatu. Ověřit předponu hesla Neonu (`npg_`?) bez prozrazení hesla a případně doplnit vzor do P-4. Doplněno 2026-11-06 (commit b56aebc): řetězec **přes pooler** (Connect → Connection pooling), `sslmode=require` → `verify-full`, smazat `&channel_binding=require`; pool `max: 2`, limit čekání 10 s, posluchač chyb, `attachDatabasePool`. Stav 2026-11-06 večer: Neon projekt `massage-booking` (Frankfurt, PG 18, Free) a Vercel projekt (Hobby) založeny; GitHub aplikace Vercel jen pro massage-booking (ověřeno v nastavení GitHubu). První nasazení commitu 59663b0: https://massage-booking-psi.vercel.app, `/api/health` 503 s `database: DATABASE_UNAVAILABLE` (správně, bez proměnné), funkce ve `fra1` (hlavička X-Vercel-Id), adresy jednotlivých nasazení chráněné přihlášením Vercelu (302), `public-exposure.spec.ts` proti veřejné adrese 2/2 prošly. **Krok 10 hotový** (2026-11-06 22:05): `DATABASE_URL` vložil Tomáš (Secret, jen Production, ověřeno v seznamu proměnných), nové nasazení, `/api/health` → 200 `{"app":"ok","database":"ok"}`, fra1. **Krok 11 hotový**: `BASE_URL=https://massage-booking-psi.vercel.app npx playwright test` 3/3 prošly; `gitleaks git .` 14 commitů bez nálezu. Neověřeno: že řetězec na Vercelu je přes pooler a s `verify-full` (hodnota je Secret, nejde zobrazit). Tomáš: „dával jsem to tam, mělo by to být“ (tvrzení, ne ověření; Codex to také posoudit nemohl). **Vyřešeno 2026-11-07:** Neon Monitoring ukázal „Pooler server connections“ 1 (graf jen při adrese s `-pooler`); Tomáš pak hodnotu přepsal podle postupu (Connect → Connection pooling, `-pooler.` v adrese, `sslmode=verify-full`, bez `channel_binding`) a znovu nasadil; `/api/health` 200 ok z fra1, Playwright proti veřejné adrese 3/3. Ověřeno postupem při vkládání, hodnotu zpětně zobrazit nejde (Secret je jen pro zápis).
  4. **Krok 12 hotový** (2026-11-07): Codex review 35 souborů (bez lockfile, favicon, HTML, docs/evidence), **žádný nález vysoké závažnosti**. Ověřené nálezy opraveny (Tomáš OK): P-3 chytí i `globalThis`/`global` a je označené jako heuristika (nový případ v trvalém testu); P-4 v architecture.md popisuje skutečný rozsah (CI heslo, ne produkční; jen vybrané adresy); Playwright kontroluje status 200 u skriptů, `retries: 0` všude, v CI testuje už sestavenou aplikaci; pojistka `_test` (R-20) je ve `vitest.config.mts` před spuštěním testů (ověřeno: s databází bez `_test` Vitest skončí chybou); CI `permissions: contents: read`; pravidlo „test se kvůli chybě v aplikaci nemění“ v CLAUDE.md. Ponecháno: limit doby dotazu u `/api/health` (fáze 2), akce na tagu místo SHA. `.env.example` nevzniká, vzor proměnných je v README. Ověřeno lokálně: `npm run check` 69 testů, build, `check:build-output`, Playwright 2 prošly + 1 přeskočen (jen Vercel).
  5. Matice požadavků (Tomáš 2026-11-07, diagram [plan-requirements-matrix.html](plan-requirements-matrix.html)). Push oprav z kroku 12 hotový, CI 42349920915 zelené (E2E bez druhého buildu). **Hotovo:** spec.md očíslovaná (R-, F-, M-, L-, Z-, N-, sloupec Fáze, kritéria `R-xx/AKn` pro R-01 až R-05 a R-16, řádek „Uzavřené fáze“ v kap. 14; obsah ověřen skriptem a nezávislou kontrolou subagentem, text beze změny); `scripts/check-requirements.mjs` v `npm run check` (čte JSON z běhu Vitestu v `.reports/` a seznam testů Playwrightu; kritérium se kontroluje ve fázi svého řádku); trvalý test `tests/architecture/requirements-matrix.test.ts` 13 případů, 3 záměrná oslabení skriptu chytil. **Rozhodnuto 2026-11-07 (Tomáš):** blokace smí ležet přes rezervaci, databáze hlídá jen překryv dvou rezervací (R-01, R-14); interval od začátku pracovní doby (R-03/AK2); M-2/AK1 a M-3/AK1 ve fázi 2, „jeden test“ → test ke každému požadavku fáze 2; Z-4 hlídá gitleaks 8.30.1 v testu `tests/architecture/no-secrets.test.ts` (v CI stažený s ověřeným kontrolním součtem, celá historie). `--phase 1` prochází. Hranice fáze 3 z kontroly subagentem se doplní na začátku fáze 3: nenulová pauza u nás, pauza mezi masáží a blokací, rozsah pauzy u nás, rozsah intervalu a začátek po rezervaci mimo mřížku, zrušení vs. mezera R-02, celodenní blokace / služba delší než pracovní doba, zavřený 90. den, uzávěrka v neděli. Pushnuto (commity 04e6c25, b7379e3), CI 42362483195 zelené: gitleaks nainstalován s ověřeným součtem, 83 testů včetně Z-4, matice ok, E2E 2 prošly + 1 přeskočen. Krok 13 hotový: Tomáš schválil fázi 1 (2026-11-07), v spec.md „Uzavřené fáze: 1.“ Další: plán fáze 2 (chodící kostra).
- Lokálně: PostgreSQL služba `postgresql-x64-18` (ruční start), `.env.local` s `DATABASE_URL` a `TEST_DATABASE_URL` vytvořil Tomáš.

## Cíl

Prázdná, ale kompletní cesta od kódu po internet: kostra Next.js, připojená databáze, kontrola architektury, testovací nástroje, CI a nasazení. Žádná funkce aplikace (ty začínají ve fázi 2, chodící kostra). Smysl: všechny technické potíže (databáze na serveru, hosting, CI) vyřešit dřív, než začneme stavět funkce.

## Hotovo, když (kontroluje skript, ne dojem)

1. `npm run check` lokálně skončí bez chyby: typy, lint, unit testy, kontrola architektury, kontrola nepoužívaného kódu.
2. Stejná kontrola je zelená v GitHub Actions, včetně testu proti skutečnému PostgreSQL.
3. Kontrola architektury prokazatelně spadne na úmyslném porušení (zkouška v kroku 6).
4. Veřejná adresa `/api/health` vrací stav aplikace i databáze „ok“; ověří to Playwright test spuštěný proti veřejné adrese.
5. V repozitáři nejsou žádná hesla ani klíče (`.env` jen lokálně a v nastavení hostingu).
6. Codex review bez otevřeného nálezu vysoké závažnosti.
7. Tomášovo OK.

## Kroky

| # | Krok | Typ | Co se děje | Hotovo, když |
|---|---|---|---|---|
| 1 | Ověření nástrojů a verzí | ověření | Node 24.16.0 a npm 11.13.0 jsou nainstalované (ověřeno 2026-11-06); ověřit, že je Next.js podporuje. Nejnovější stabilní verze všech knihoven (`npm view`), aktuální dokumentace přes Context7. | Tabulka verzí v `docs/decisions.md` |
| 2 | Rozhodnutí: hosting a lokální databáze | čeká na Tomáše | Rozhodovací tabulka hostingů pro aplikaci a PostgreSQL (cena, limity, Evropa, zálohy). Lokální databáze: Docker (není nainstalovaný) nebo přímá instalace PostgreSQL. Před založením účtů a klíčů vysvětlím co, proč, kde a riziko. | Tomáš vybral, zapsáno v `docs/decisions.md` |
| 3 | Ruční instalace | čeká na Tomáše | PostgreSQL 18 přímo ve Windows (winget, bez pgAdmin a Stack Builder), služba na ruční start. Ověřit btree_gist, ICU a `listen_addresses`. Účty u hostingu až v kroku 10 (rozhodnuto 2026-11-06). | Lokální PostgreSQL odpoví na dotaz |
| 4 | Kostra Next.js | moje práce | Generátor Next.js: TypeScript strict, Tailwind, App Router. Ponechat jen to, co je potřeba. | Aplikace běží lokálně, `npm run build` projde |
| 5 | Pravidla architektury | moje práce | `docs/architecture.md`: moduly, zásady ze specifikace, struktura složek. Nástroj na kontrolu závislostí s pravidly (stránky nesahají do databáze, modul jen přes veřejné rozhraní, pravidla bez Next.js a databáze). Moduly se zakládají až ve fázi 2. | Kontrola běží a projde |
| 6 | Zkouška kontroly architektury | ověření | Úmyslně porušit pravidlo, kontrola musí spadnout, pak vrátit. Stejně u kontroly nepoužívaného kódu. | Výstup pádu uložen jako důkaz |
| 7 | Databáze a Drizzle | moje práce | Připojení k PostgreSQL, nastavení migrací, `/api/health` ověří spojení s databází. Údaje k připojení jen v `.env`, vzor v `.env.example`. | `/api/health` lokálně vrací databáze „ok“ |
| 8 | Testovací nástroje | moje práce | Vitest a Playwright, po jednom testu (health). | Oba testy projdou lokálně |
| 9 | Jeden kontrolní příkaz a CI | moje práce | `npm run check` sdruží všechny kontroly; GitHub Actions ho spustí při každém pushi, s PostgreSQL. | CI zelená |
| 10 | Nasazení na internet | čeká na Tomáše + moje práce | Tomáš založí účty Vercel a Neon (předem vysvětlím přístupové údaje a rizika), Neon projekt s PostgreSQL 18 ve Frankfurtu, aplikace na Vercelu ve Frankfurtu, tajné údaje jen v nastavení hostingu. | Veřejná adresa odpovídá |
| 11 | Ověření na internetu | ověření | Playwright test proti veřejné adrese, kontrola, že v repozitáři nejsou tajné údaje. | Test projde |
| 12 | Review Codexem | ověření | Nadbytečný kód, odchylky od specifikace, bezpečnost nastavení. Nálezy ověřím. | Žádný otevřený nález vysoké závažnosti |
| 13 | Schválení fáze | čeká na Tomáše | Shrnutí, důkazy, skutečný čas. | Tomášovo OK |

## Commity

OK na commit a push si vyžádám po blocích: po krocích 4–6, po krocích 7–9 a po krocích 10–12. Před každým řeknu, co a proč jde ven.

## Rizika

- Hosting: bezplatné nabídky se mění, ceny a limity ověřím těsně před rozhodnutím.
- Databáze na serveru vs. lokálně: odlišná verze PostgreSQL může skrýt chyby. Cíl: stejná hlavní verze lokálně, v CI i na hostingu.
- Docker na Windows potřebuje WSL2 (podsystém Linuxu); instalace může vyžadovat restart. Ověřím v dokumentaci Dockeru.

## Čas (jen pro nás)

| Krok | Začátek | Konec | Poznámka |
|---|---|---|---|
| | | | |

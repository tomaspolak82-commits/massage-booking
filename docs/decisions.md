# Technická rozhodnutí a ověřená fakta

## Verze (ověřeno `npm view`, 2026-11-06)

| Balíček | Nejnovější stabilní | Poznámka |
|---|---|---|
| next | 16.4.5 | `engines.node >=20.9.0`; lokálně Node 24.16.0, npm 11.13.0 |
| react | 19.3.1 | |
| typescript | 7.0.2 | nová hlavní verze; použijeme verzi, kterou nainstaluje create-next-app, kompatibilitu s Next.js ověřit |
| tailwindcss | 4.3.4 | téma v CSS přes `@theme` (Context7, tailwindcss.com/docs/theme) |
| drizzle-orm / drizzle-kit | 0.45.4 / 0.31.11 | |
| pg / postgres | 8.23.1 / 4.1.0 | ovladač vybrat v kroku 7 |
| zod | 4.6.7 | |
| vitest | 5.1.0 | |
| @playwright/test | 1.65.0 | |
| dependency-cruiser | 18.7.2 | `engines.node ^22‖^24‖>=26` |
| eslint-plugin-boundaries | 7.4.2 | alternativa ke kontrole architektury |
| knip | 6.44.1 | plugin pro Next.js podle knip.dev |
| altcha | 3.5.0 | až ve fázi 5 |
| @vercel/functions | 3.11.0 | jen `attachDatabasePool` (import `@vercel/functions/db-connections`); vydáno 2026-11-05, přidáno 2026-11-06; táhne s sebou 17 nepřímých balíčků (`@vercel/oidc`, `execa` aj.), žádný s hlášenou zranitelností (`npm audit`) |

## Ověřená fakta

- `create-next-app@16.4.5 --help`: volby `--ts`, `--tailwind`, `--eslint`, `--app`, `--src-dir`, `--import-alias`, `--use-npm`, `--yes`, `--disable-git`, `--empty`; `--agents-md` je výchozí (2026-11-06).
- Drizzle neumí EXCLUDE constraint ve schématu: issue drizzle-team/drizzle-orm#2813 „Exclusion constraints“ je OPEN (2026-11-06). Řešení: vlastní SQL migrace.
- Neon podporuje rozšíření btree_gist na PG14–18 (neon.com/docs/extensions/pg-extensions, aktualizováno 2026-11-04).
- Vyloučení překryvu nad jedním rozsahem nepotřebuje btree_gist: `EXCLUDE USING GIST (during WITH &&)` funguje s vestavěnou třídou pro rozsahy; btree_gist je potřeba až pro kombinaci s rovností běžného sloupce (`room WITH =`) (PostgreSQL 18 docs, Range Types; přes Context7 2026-11-07). Ověřeno i lokálně: `tstzrange(starts_at, ends_at, '[)')` s `WHERE (status <> 'cancelled')` pustí navazující 9–10 a 10–11, ignoruje zrušené, překryv odmítne kódem 23P01 (`exclusion_violation`) (2026-11-07). Podmínka WHERE vytvoří částečný index (PostgreSQL 18 docs, CREATE TABLE).
- `pg_advisory_xact_lock(bigint)`: výhradní zámek na úrovni transakce, čeká, dokud se neuvolní, uvolní se sám na konci transakce, nemá ruční odemčení (PostgreSQL 18 docs, Advisory Locks a Advisory Lock Functions; přes Context7 2026-11-07).
- Next.js 16 s `cacheComponents`: `searchParams` je údaj z požadavku; komponenta, která ho čte, musí být uvnitř `<Suspense>`; cachované funkce ho nesmí číst přímo, jen jako argument (Next.js v16.2.9 docs, Caching a use cache; přes Context7 2026-11-07; projekt má 16.4.5).
- `drizzle-kit generate --custom --name <název>` připraví prázdnou migraci pro vlastní SQL (`npx drizzle-kit generate --help`, drizzle-kit 0.31, 2026-11-07).
- Vitest 5: soubory s `fileParallelism: false` ve vlastním projektu (`test.projects`) běží jeden po druhém; `sequence.groupOrder` spustí skupinu projektů až po doběhnutí skupiny s nižším číslem, bez něj běží projekty souběžně. Vložené projekty dědí kořenovou konfiguraci (od Vitestu 5 výchozí `extends: true`) a pole jako `include` se **slučují**, nepřepisují (Vitest v5.0.3 docs, Parallel and Sequential Test Files, Projects; přes Context7 2026-11-07; projekt má 5.1.0).
- Next.js 16: po změně v serverové akci `revalidatePath` před `redirect`; `redirect` vyhazuje řídicí výjimku, proto mimo `try`. Chyby formuláře přes `useActionState` v klientské komponentě (Next.js v16.2.9 docs, Forms a Mutating Data; přes Context7 2026-11-07).
- PostgreSQL 18: typ `time` má rozsah 00:00:00–24:00:00 s rozlišením 1 mikrosekunda, takže sekundy a zlomky musí odmítnout kontrola (PostgreSQL 18 docs, Date/Time Types; přes Context7 2026-11-07).
- Zod 4.6.7: `.min`/`.max` u textu počítají znaky (Unicode code points), `.trim()` ořízne okraje, `z.literal([…])` povolí jen hodnoty ze seznamu (Zod docs v4.6.7, přes Context7 2026-11-07). PostgreSQL `char_length` v UTF-8 počítá také znaky, obě vrstvy tedy měří stejně (ověří test s diakritikou).
- Vercel Hobby: „restricts users to non-commercial, personal use only“; runtime logy 1 hodina (vercel.com/docs/plans/hobby, aktualizováno 2026-09-14).
- Neon Free: 100 CU-hodin na projekt, 1 GB na projekt, uspání po 5 min nejde vypnout, historie 6 hodin (neon.com/pricing, aktualizováno 2026-10-31).
- Render Free Postgres: zaniká 30 dní po vytvoření, bez záloh (render.com/docs/free).
- Lokální PostgreSQL (instalace 2026-11-06, `winget PostgreSQL.PostgreSQL.18` 18.6-5): „PostgreSQL 18.6 on x86_64-windows“, služba `postgresql-x64-18` s ručním startem, rozšíření `btree_gist` k dispozici, 883 ICU collations (české řazení přes ICU možné). Instalátor nastavil `listen_addresses = '*'`; změněno přes `ALTER SYSTEM` na `localhost`, ověřeno `netstat`: port 5432 poslouchá jen na 127.0.0.1 a ::1.
- Počítač: Windows 11 Pro, build 26200, RAM 15,8 GB. Hypervisor je aktivní (`systeminfo`: „A hypervisor has been detected“, Virtualization-based security běží), virtualizace je tedy zapnutá; údaj `VirtualizationFirmwareEnabled = False` byl zavádějící. Stav WSL nezjištěn (vyžaduje admin), Docker není nainstalovaný (2026-11-06).
- React 19.3: akce formuláře po dokončení vrátí neřízená pole na výchozí hodnoty; odeslané hodnoty se udrží, když je akce při chybě vrátí a pole je použijí jako `defaultValue` (react.dev, useActionState, „Displaying validation errors and preserving form values“, přes Context7 2026-11-08). Ověřeno testem v prohlížeči: funguje u textových polí a zaškrtávátek, **ne u `<select>`**: ten bere výchozí hodnotu jen při vytvoření (pole zůstalo na uložené hodnotě), řízený `<select>` se po resetu vrátil na uloženou hodinu. Řešení: `key` podle odeslané hodnoty, výběr se vytvoří znovu (`tests/e2e/owner-settings.spec.ts`, 2026-11-08).

## Rozhodnutí

| Datum | Rozhodnutí | Důvod |
|---|---|---|
| 2026-11-06 | Hosting: Vercel Hobby + Neon Free (Frankfurt), web označen jako ukázkový projekt | zdarma, nejběžnější kombinace pro Next.js; projekt je nekomerční ukázka (Codex souhlasí) |
| 2026-11-06 | Lokální databáze: PostgreSQL přímo ve Windows, ruční start, jedna instance se dvěma databázemi (vývoj, testy); záloha: Neon pro vývoj | výkon notebooku: i7-10510U, 15,8 GB RAM, volno 3,5 GB, systém už komprimuje paměť; Docker Desktop zamítnut kvůli paměti (Codex souhlasí) |
| 2026-11-06 | `@types/node` ^20 → ^24.19.2 (souhlas Tomáše) | odpovídá Node 24; Vitest 5.1.0 vyžaduje @types/node ^22 nebo >=24 (`npm view vitest@5.1.0 peerDependencies`) |
| 2026-11-06 | Zapnutí `btree_gist` přesunuto z kroku 7 do fáze 3 | drizzle-kit odmítá vytvořit migraci bez schématu („No schema files found“); rozšíření je potřeba až s tabulkou rezervací |
| 2026-11-07 | `btree_gist` se nezapíná (ruší předchozí řádek) | pro jednu masérku stačí vyloučení překryvu nad samotným rozsahem, viz Ověřená fakta; méně rozšíření = méně závislostí na Neonu (plán fáze 3, T4) |
| 2026-11-06 | Testy: `tests/integration` (Vitest, testovací databáze), `tests/e2e` (Playwright, jen čtení proti nasazené ukázce); prohlížeče Playwrightu až s prvním testem obrazovky | R-20, šetření disku |
| 2026-11-06 | CI: GitHub Actions s `postgres:18`, akce checkout@v7 a setup-node@v7 (ověřeno `gh api …/releases/latest`) | stejná hlavní verze databáze jako lokálně a na Neonu |
| 2026-11-06 | Vercel a Neon propojeny ručně (bez integrace) | integrace zakládá kopii databáze pro každou zkušební verzi (Free: max. 10 větví, u varianty přes Vercel mazání až za měsíce) a ukládá heslo i pro vývoj, kde ho nejde nastavit jako Secret (vercel.com/docs/environment-variables/sensitive-environment-variables, neon.com/docs/guides/vercel-overview, ověřeno 2026-11-06) |
| 2026-11-06 | `DATABASE_URL` jen pro ostrý web (Production), typ Secret; zkušební kopie bez databáze | heslo na co nejméně místech; nedodělaná verze nesáhne do jediné databáze (Tomáš) |
| 2026-11-06 | Ve fázi 1 hlavní účet databáze; **ve fázi 2 povinně** omezený účet pro aplikaci (založený přes SQL, jen práva k vlastním tabulkám) | účty z konzole Neonu mají práva správce `neon_superuser` (neon.com/docs/manage/roles); tabulky vzniknou až ve fázi 2 |
| 2026-11-06 | Funkce Vercelu ve Frankfurtu (`vercel.json`, `fra1`) | výchozí region je `iad1` v USA (vercel.com/docs/functions/configuring-functions/region); databáze je ve Frankfurtu |
| 2026-11-06 | `DATABASE_URL` na Vercelu s `sslmode=verify-full` | `pg` 2.14.1 dnes bere `require` jako plné ověření serveru, ale sám hlásí, že v příští hlavní verzi se `require` oslabí (výstup `pg-connection-string` 2026-11-06) |
| 2026-11-06 | Na Vercelu připojovací řetězec Neonu **přes pooler** (`-pooler`), bez `channel_binding=require` | podle Neonu doporučeno pro funkce na serveru (neon.com/docs/connect/choose-connection); limit na kopii aplikace celkový počet spojení neomezí, počet kopií řídí Vercel. Zvažováno přímé spojení s malým limitem (Tomáš: stejné prostředí jako lokálně a v CI); zamítnuto, rozdíl proti lokálu pokryje test proti veřejné adrese (krok 11, ve fázi 2 souběžné rezervace). `pg` parametr `channel_binding` z řetězce nečte (`pg/lib/client.js`, jen volba `enableChannelBinding`). Codex souhlasí |
| 2026-11-06 | Pool: `max: 2` na kopii, `connectionTimeoutMillis: 10_000`, posluchač `error` (log jen druh a kód chyby), `attachDatabasePool` | bez posluchače by výpadek nečinného spojení (uspání Neonu) shodil proces (`pg-pool/index.js:62`); bez limitu čekání požadavek visí; `attachDatabasePool` na Vercelu podrží funkci, než `pg` zavře nečinná spojení (10 s), mimo Vercel nic nedělá (`@vercel/functions/db-connections/index.js`). Nálezy z druhého názoru Codexu, ověřeno ve zdrojích; testy `tests/integration/db-pool.test.ts` |
| 2026-11-06 | **Fáze 2:** migrace (Drizzle Kit) přímým spojením, ne přes pooler | Neon: PgBouncer v transaction mode nepodporuje vše, co migrace potřebují (neon.com/docs/connect/choose-connection); `drizzle.config.ts` dnes bere stejnou `DATABASE_URL` jako aplikace |
| 2026-11-06 | Ochrana proti úniku ve dvou vrstvách: zdrojový kód (P-1 až P-3, P-5) a výsledek sestavení + pohled zvenku (P-4) | nezávislá recenze subagentem obešla první verzi kontrol (jiný zápis `process`, stránka mimo `/`, `next.config.mjs`, zdrojové mapy s jiným názvem); každá díra má teď případ v trvalém testu |
| 2026-11-06 | Dvoufázové přihlášení k Vercelu a Neonu teď nezapínat | rozhodnutí Tomáše: priorita je, aby zvenku nic citlivého nebylo vidět (pravidla P-1 až P-4); 2FA lze zapnout kdykoli. Riziko: převzetí účtu je nejběžnější cesta k tajným údajům |
| 2026-11-06 | Zálohy: pro ukázku se vymyšlená data nezálohují | zvažováno; při skutečných datech pravidelný automatický export databáze (spec.md, kap. 15) |
| 2026-11-07 | Zod 4.6.7 nainstalován (fáze 2, první vstup od klienta) | `npm view zod version` = 4.6.7; `z.uuid()`, `z.iso.date()` podle dokumentace Zod (Context7) |
| 2026-11-07 | Migrace: `drizzle-kit generate` vytváří SQL v `migrations/`, spouští je `scripts/db/migrate.mjs` (migrátor `drizzle-orm/node-postgres/migrator`); testovací databáze se migruje před každým `npm run test:unit` | jeden postup pro vývoj, testy, CI i Neon; skript tiskne jen název databáze, nikdy adresu; proměnné z příkazové řádky mají přednost před `.env.local` (`process.loadEnvFile` je nepřepisuje, ověřeno v Node 24) |
| 2026-11-07 | Cizí klíč rezervace → služba a jediná služba fáze 2 ve vlastní migraci `0001_…` | schéma modulu nesmí načíst cizí tabulku (A-3); `drizzle-kit generate --custom` (ověřeno `--help`) |
| 2026-11-07 | `npm audit`: 12 středních zranitelností, jen ve vývojových nástrojích (esbuild uvnitř drizzle-kit, GHSA-67mh-4wv8-2f99; minimatch uvnitř eslint-config-next, GHSA-g3hv-75wg-m249). **Neopravovat** | `npm audit fix` bez `--force` nic nemění, s `--force` by vrátil drizzle-kit na 0.18 a eslint-config-next na 15 (staré hlavní verze). Do aplikace se nedostanou: esbuild v drizzle-kit jen načítá konfiguraci, vývojový server esbuild se nespouští; minimatch zpracovává jen naše vlastní vzory souborů. Znovu ověřit s další verzí drizzle-kit a eslint-config-next (Tomáš OK k pokusu o opravu, 2026-11-07) |
| 2026-11-07 | Vitest `testTimeout` 30 s místo 5 s | při `npm run check` běží vedle sebe test architektury (mnoho procesů) a ověřování hesel (scrypt ~0,3 s, pod zátěží ~1 s); 3 testy přetekly 5 s, samostatně procházejí. Celá kontrola trvá lokálně ~4,5 min |
| 2026-11-07 | Testy, které mění data sdílená celou aplikací (služby, rozvrh, pravidla), se jmenují `tests/integration/shared-*.test.ts` a běží až po všech ostatních souborech, jeden po druhém (Vitest `projects` s `sequence.groupOrder` a `fileParallelism: false`) | Vitest pouští soubory souběžně; soubor, který mění pravidla, by rozhodil jiný, který je zrovna čte (Codex k plánu fáze 4). Ověřeno `vitest list`: 14 souborů v projektu `parallel`, `shared-*` v projektu `shared-data` |
| 2026-11-07 | Aplikace běží pod rolí `massage_runtime` (bez práv měnit schéma, audit jen přidat a číst); práva v `scripts/db/runtime-grants.sql`, nastavuje je `scripts/db/migrate.mjs` po každé migraci, když role existuje | rozhodnutí 7 plánu fáze 2 (Codex 2 kola). Ověřeno testem `tests/integration/runtime-role.test.ts` (SET ROLE v transakci, která se vždy vrátí) a Playwrightem s aplikací pod touto rolí; lokálně i v CI pevné heslo jen pro testovací databázi na localhostu |
| 2026-11-08 | Zavřený den v rozvrhu je sloupec `closed` (migrace 0009), časy zavřeného dne zůstávají, když tvoří platnou pracovní dobu; jiné časy u zavřeného dne se zahodí bez chyby | Tomáš, otázka 44 (celá oprava). Zaškrtnuté „Zavřeno“ dál vyhrává nad čímkoli v polích času (jako dosud), takže se zavřený den kvůli rozepsaným časům neodmítne; zahozené časy se v nabídce nikdy neprojeví. Audit dál zapisuje jen to, co vidí klient (`closed` nebo časy) |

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

## Ověřená fakta

- `create-next-app@16.4.5 --help`: volby `--ts`, `--tailwind`, `--eslint`, `--app`, `--src-dir`, `--import-alias`, `--use-npm`, `--yes`, `--disable-git`, `--empty`; `--agents-md` je výchozí (2026-11-06).
- Drizzle neumí EXCLUDE constraint ve schématu: issue drizzle-team/drizzle-orm#2813 „Exclusion constraints“ je OPEN (2026-11-06). Řešení: vlastní SQL migrace.
- Neon podporuje rozšíření btree_gist na PG14–18 (neon.com/docs/extensions/pg-extensions, aktualizováno 2026-11-04).
- Vercel Hobby: „restricts users to non-commercial, personal use only“; runtime logy 1 hodina (vercel.com/docs/plans/hobby, aktualizováno 2026-09-14).
- Neon Free: 100 CU-hodin na projekt, 1 GB na projekt, uspání po 5 min nejde vypnout, historie 6 hodin (neon.com/pricing, aktualizováno 2026-10-31).
- Render Free Postgres: zaniká 30 dní po vytvoření, bez záloh (render.com/docs/free).
- Lokální PostgreSQL (instalace 2026-11-06, `winget PostgreSQL.PostgreSQL.18` 18.6-5): „PostgreSQL 18.6 on x86_64-windows“, služba `postgresql-x64-18` s ručním startem, rozšíření `btree_gist` k dispozici, 883 ICU collations (české řazení přes ICU možné). Instalátor nastavil `listen_addresses = '*'`; změněno přes `ALTER SYSTEM` na `localhost`, ověřeno `netstat`: port 5432 poslouchá jen na 127.0.0.1 a ::1.
- Počítač: Windows 11 Pro, build 26200, RAM 15,8 GB. Hypervisor je aktivní (`systeminfo`: „A hypervisor has been detected“, Virtualization-based security běží), virtualizace je tedy zapnutá; údaj `VirtualizationFirmwareEnabled = False` byl zavádějící. Stav WSL nezjištěn (vyžaduje admin), Docker není nainstalovaný (2026-11-06).

## Rozhodnutí

| Datum | Rozhodnutí | Důvod |
|---|---|---|
| 2026-11-06 | Hosting: Vercel Hobby + Neon Free (Frankfurt), web označen jako ukázkový projekt | zdarma, nejběžnější kombinace pro Next.js; projekt je nekomerční ukázka (Codex souhlasí) |
| 2026-11-06 | Lokální databáze: PostgreSQL přímo ve Windows, ruční start, jedna instance se dvěma databázemi (vývoj, testy); záloha: Neon pro vývoj | výkon notebooku: i7-10510U, 15,8 GB RAM, volno 3,5 GB, systém už komprimuje paměť; Docker Desktop zamítnut kvůli paměti (Codex souhlasí) |
| 2026-11-06 | `@types/node` ^20 → ^24.19.2 (souhlas Tomáše) | odpovídá Node 24; Vitest 5.1.0 vyžaduje @types/node ^22 nebo >=24 (`npm view vitest@5.1.0 peerDependencies`) |
| 2026-11-06 | Zapnutí `btree_gist` přesunuto z kroku 7 do fáze 3 | drizzle-kit odmítá vytvořit migraci bez schématu („No schema files found“); rozšíření je potřeba až s tabulkou rezervací |
| 2026-11-06 | Testy: `tests/integration` (Vitest, testovací databáze), `tests/e2e` (Playwright, jen čtení proti nasazené ukázce); prohlížeče Playwrightu až s prvním testem obrazovky | R-20, šetření disku |
| 2026-11-06 | CI: GitHub Actions s `postgres:18`, akce checkout@v7 a setup-node@v7 (ověřeno `gh api …/releases/latest`) | stejná hlavní verze databáze jako lokálně a na Neonu |
| 2026-11-06 | Zálohy: pro ukázku se vymyšlená data nezálohují | zvažováno; při skutečných datech pravidelný automatický export databáze (spec.md, kap. 15) |

# massage-booking

Rezervační systém pro jednu masérku (služby hlavně pro seniory). Cvičný projekt: architektura aplikace stavěné s AI, nasazení na internet a testování včetně experimentu s vloženými chybami.

Data jsou jen vymyšlená.

## Navázat

- Stav (2026-11-10): fáze 1–6 uzavřené; fáze 6 (správa majitelky: přehled, detail, úprava, ruční zápis, blokace, rozvrh, smazání, zrušení dnů, auditní log; vložené chyby 15/15, review Codexem, ruční kontrola v produkci). Nasazeno: migrace 0013–0016 na Neonu, `f4a8dd5` v produkci na https://massage-booking-psi.vercel.app (CI zelené, testy jen pro čtení 7/7). Push na `main` = produkční nasazení (decisions.md 2026-11-09).
- Fáze 7: plán a kritéria hotové (otázky 84–90, druhý názor Codexu). Push `0bf9330` (oprava „celý den“) nasazený, CI zelené.
- Fáze 7 kroky 1–8 hotové (lokální commity, nepushnuto); Neon má migraci 0017, **0018 ještě ne** (před pushem znovu `npm run db:setup-deployed`).
- Další krok: Tomáš `npm run db:setup-deployed` (migrace 0018), pak push (kroky 9–10) podle `docs/plany/plan-phase-7.md`. Otázky číslovat od 91. Lokální PostgreSQL se spouští ručně jako správce.
- Spustit z: `C:\git\massage-booking`

## Spuštění (Windows, PowerShell)

Požadavky: Node.js 24, PostgreSQL 18 (lokálně, služba `postgresql-x64-18`), gitleaks 8.30.1 (`winget install Gitleaks.Gitleaks`; test Z-4 bez něj spadne).

```powershell
npm ci            # install dependencies from package-lock.json
npm run dev       # development server on http://localhost:3000
npm run typecheck # TypeScript check
npm run lint      # ESLint
npm run build     # production build
npm run check:architecture # import rules A-* (docs/architecture.md)
npm run check:structure    # folder and module shape S-1..S-3 (docs/architecture.md)
npm run check:unused       # unused files, exports and dependencies (knip)
npm run check              # everything above + tests + requirements matrix (also in CI)
npm run db:migrate         # apply migrations to DATABASE_URL (local development database)
npm run db:migrate:test    # apply migrations to TEST_DATABASE_URL (runs before every npm run test:unit)
npm run owner:set-password # set the owner password in DATABASE_URL (hidden input, signs out all sessions)
npm run db:setup-deployed  # deployed (Neon) database: migrations, role massage_runtime, privileges, owner password (hidden input)
$env:BASE_URL = "https://massage-booking-psi.vercel.app"; npx playwright test tests/e2e/health.spec.ts tests/e2e/pages.spec.ts tests/e2e/public-exposure.spec.ts  # read-only tests against the deployed demo (R-20)
```

## Proměnné prostředí

Vytvoř soubor `.env.local` (Git ho ignoruje, nikdy ho necommituj):

```text
DATABASE_URL=postgres://massage_app:<heslo>@localhost:5432/massage_booking_dev
TEST_DATABASE_URL=postgres://massage_app:<heslo>@localhost:5432/massage_booking_test
```

Databáze a uživatel aplikace se zakládají skriptem `scripts/db/setup-local.sql` (návod je v jeho hlavičce).

Omezená role aplikace pro testy (jednou, jako uživatel postgres; psql se zeptá na heslo):

```powershell
& "C:\Program Files\PostgreSQL\18\bin\psql.exe" -U postgres -d massage_booking_test -f scripts/db/runtime-role-test.sql
npm run db:migrate:test   # sets the privileges of massage_runtime
```

## Hesla – co je kde

Hodnoty hesel sem nikdy nepatří, jen kde jsou.

- PostgreSQL na mém PC (uživatel `postgres`) a heslo majitelky (přihlášení na `/sprava`): ve správci hesel.
- Správce databáze v Neonu: v Neonu (Connect) a ve správci hesel (celá adresa, jak ji Neon ukáže). `npm run db:setup-deployed` ji přijme beze změn a sám ji přepne na přímé spojení se `sslmode=verify-full`. Po novém hesle správce v Neonu adresu ve správci hesel přepsat.
- Heslo aplikace `massage_runtime`: jen ve Vercelu (`DATABASE_URL`, Production), nikdo ho nezná. Výměna (ztráta, únik): `npm run db:setup-deployed -- --new-runtime-password` a novou adresu vložit do Vercelu.
- Nové heslo majitelky: `npm run db:setup-deployed -- --owner-password` (odhlásí všechna přihlášení).

## Dokumentace

- [Specifikace](docs/spec.md)
- [Architektura](docs/architecture.md)
- [Technická rozhodnutí a ověřená fakta](docs/decisions.md)
- [Plán fáze 1](docs/plany/plan-phase-1.md) · [diagram](docs/plany/plan-phase-1.html)
- [Plán fáze 2](docs/plany/plan-phase-2.md) · [diagram](docs/plany/plan-phase-2.html)

# massage-booking

Rezervační systém pro jednu masérku (služby hlavně pro seniory). Cvičný projekt: architektura aplikace stavěné s AI, nasazení na internet a testování včetně experimentu s vloženými chybami.

Data jsou jen vymyšlená.

## Navázat

- Stav (2026-11-09): fáze 1–4 uzavřené; fáze 5 kroky 1–8 hotové (formulář s ALTCHA, R-10 až R-12, testy v prohlížeči, vložené chyby; `--phase 5` zelené; jen lokálně), úklid testovacích pomocníků podle odpovědí 60–61 hotový (`tests/integration/support.ts`, A-21) (kritéria a rozhodnutí 50–59 ve spec; krok 2 dokumentace; krok 3 migrace 0010 s místy, adresou, poznámkou a jednotným telefonem; krok 4 limit rezervací na telefon, migrace 0011; krok 5 modul protection s ALTCHA a limitem na IP, migrace 0012). Na GitHubu je i úklid (`421563f`), ale produkce na https://massage-booking-psi.vercel.app je vrácená na `04c049b` (Vercel nasazuje `main` sám; vrácení zrušit až v kroku 10, decisions.md 2026-11-09). Migrace 0010–0012 na Neon pustit až s nasazením (krok 9–10).
- Další krok: fáze 5, krok 9 (čeká na Tomáše: klíč `ALTCHA_HMAC_KEY` do Vercelu, `npm run db:setup-deployed`), pak krok 10 (push + zrušit vrácení produkce). Otázky číslovat od 65. Podrobnosti v `docs/plany/plan-phase-5.md`, část „Kde navázat“.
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

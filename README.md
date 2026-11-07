# massage-booking

Rezervační systém pro jednu masérku (služby hlavně pro seniory). Cvičný projekt: architektura aplikace stavěné s AI, nasazení na internet a testování včetně experimentu s vloženými chybami.

Data jsou jen vymyšlená.

## Stav

2026-11-06: fáze 1 (příprava) rozpracovaná – kostra Next.js hotová, funkce aplikace zatím žádné.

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
```

## Proměnné prostředí

Vytvoř soubor `.env.local` (Git ho ignoruje, nikdy ho necommituj):

```text
DATABASE_URL=postgres://massage_app:<heslo>@localhost:5432/massage_booking_dev
TEST_DATABASE_URL=postgres://massage_app:<heslo>@localhost:5432/massage_booking_test
```

Databáze a uživatel aplikace se zakládají skriptem `scripts/db/setup-local.sql` (návod je v jeho hlavičce).

## Dokumentace

- [Specifikace](docs/spec.md)
- [Architektura](docs/architecture.md)
- [Technická rozhodnutí a ověřená fakta](docs/decisions.md)
- [Plán fáze 1](docs/plany/plan-phase-1.md) · [diagram](docs/plany/plan-phase-1.html)

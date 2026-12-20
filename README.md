# massage-booking

Cvičný rezervační systém pro masérství: klient vybere termín a majitelka spravuje rezervace. Slouží jako cvičná aplikace pro testování, prověřuje ho nezávislá testovací sada [booking-qa-suite](https://github.com/tomaspolak82-commits/booking-qa-suite) a měření [booking-qa-evaluator](https://github.com/tomaspolak82-commits/booking-qa-evaluator).

[Otevřít nasazenou ukázku](https://massage-booking-psi.vercel.app). Data jsou vymyšlená, rezervace nejsou skutečné.

## Jeden projekt ve třech repozitářích

| Část | Co to je | Vyzkoušet |
|---|---|---|
| **massage-booking** (tady jste) | rezervační systém postavený s AI, aplikace pod testem | [nasazená ukázka](https://massage-booking-psi.vercel.app) |
| [booking-qa-suite](https://github.com/tomaspolak82-commits/booking-qa-suite) | 861 automatických E2E testů v Playwrightu, které píšou AI agenti pod pevnými pravidly | [přehled výsledků testů](https://tomaspolak82-commits.github.io/booking-qa-suite/) |
| [booking-qa-evaluator](https://github.com/tomaspolak82-commits/booking-qa-evaluator) | slepé měření, jestli testy najdou chybu, o které předem nevědí: zatím chytily 8 z 10 | [výsledky měření](https://tomaspolak82-commits.github.io/booking-qa-evaluator/) |

## Co aplikace umí

| Pohled | Funkce podle specifikace |
| --- | --- |
| Klient | Výběr služby, místa, dne a volného času. Rezervace bez registrace. Automatické ověření ALTCHA proti robotům. Shrnutí rezervace čekající na potvrzení. |
| Majitelka | Potvrzení, rušení, úprava a ruční zápis rezervací. Denní a týdenní přehled. Blokace časů. Správa služeb a rozvrhu. Kartotéka klientů s poznámkami a historií. Auditní log. |

Pravidla a akceptační kritéria popisuje [specifikace](docs/spec.md). Známé odchylky eviduje nezávislá testovací sada níže.

## Proč projekt vznikl

Cvičný projekt ukazuje stavbu aplikace s AI, oddělení obchodních pravidel od frameworku, nasazení a hlavně testování. Aplikace slouží jako podklad pro samostatné QA portfolio.

## Jak je aplikace otestovaná

### Testy v tomto repozitáři

Počty ověřené výpisem testů dne 14. 12. 2026. Počet testů neznamená úspěšný běh.

| Vrstva nebo kontrola | Rozsah | Příkaz |
| --- | --- | --- |
| Unit testy | 57 testů pravidel a společné logiky | `npm run test:unit` |
| Integrační testy | 226 testů s PostgreSQL | `npm run test:unit` |
| Testy architektury | 26 testů kontrol a vlastností projektu | `npm run test:unit` |
| E2E testy | 70 testů v Playwrightu, Chromium | `npm run test:e2e` |
| Hranice modulů a struktura | Pravidla A-* a S-* | `npm run check:architecture`, `npm run check:structure` |
| Matice požadavků | Vazba testů na požadavky a akceptační kritéria | `npm run check:requirements` |
| Souhrnná kontrola | Typy, lint, architektura, struktura, veřejná konfigurace, nepoužitý kód, Vitest a matice | `npm run check` |

`test:unit` spouští všechny tři vrstvy Vitestu, celkem 309 testů, a nejdřív provede migrace testovací databáze. Matice potřebuje jeho výstup a u E2E ověřuje přítomnost testu, nikoli výsledek běhu. Lokální E2E používají testovací databázi; proti nasazené ukázce smějí testy jen číst.

Při úpravě dokumentace prošly `npm run typecheck` a `npm run lint`. Celá regresní sada nebyla znovu spuštěna.

### Nezávislá sada booking-qa-suite

[booking-qa-suite na GitHubu](https://github.com/tomaspolak82-commits/booking-qa-suite) obsahuje samostatné E2E testy v Playwrightu a TypeScriptu. AI agenti navrhují a píšou testy pod pevnými pravidly; člověk rozhoduje a ověřuje. Sada běží lokálně proti vlastní kopii aplikace a testovací databázi.

| Výsledek k 14. 12. 2026 | Hodnota |
| --- | --- |
| Akceptační kritéria | 407 ze 414 uzavřeno (98 %), 7 odloženo |
| Test casy | 736: 720 automatizovaných a 16 kontrolou kódu |
| Aktuální automatizované testy | 861 |
| Poslední běh celé sady | 848 z 864 prošlo; 16 pádů odpovídá známým chybám aplikace |
| Nálezy aplikace | 11: 5 středních a 6 nízkých |

Zdroje: [README sady](https://github.com/tomaspolak82-commits/booking-qa-suite/blob/main/README.md), [pokrytí](https://github.com/tomaspolak82-commits/booking-qa-suite/blob/main/docs/coverage.md), [testovací zpráva](https://github.com/tomaspolak82-commits/booking-qa-suite/blob/main/docs/test-report.md) a [nálezy](https://github.com/tomaspolak82-commits/booking-qa-suite/tree/main/docs/bugs). Rozdíl 864 a 861 vznikl odstraněním tří duplicit po posledním běhu celé sady. Zpráva uvádí, že poslední brána formálně neprošla a běhy testů v GitHub Actions dosud neproběhly.

Výsledky sady ukazuje [dashboard](https://tomaspolak82-commits.github.io/booking-qa-suite/).

## Technologie

Výběr závislostí z [package.json](package.json):

| Technologie | Role |
| --- | --- |
| Next.js 16.4.5, React 19.3.0, TypeScript | Stránky, serverové akce a typovaný kód |
| Tailwind CSS | Styly a vlastní téma |
| Drizzle ORM, Drizzle Kit, pg | Databázové schéma, migrace a spojení s PostgreSQL |
| Zod, ALTCHA | Kontrola vstupů a ochrana proti robotům |
| Vitest, Playwright, axe-core | Unit, integrační a E2E testy, automatická kontrola přístupnosti |
| dependency-cruiser, ESLint, knip | Hranice modulů, statická kontrola a nepoužitý kód |

## Architektura

Aplikace je modulární monolit v Next.js. Obchodní pravidla jsou v samostatných modulech a nezávisí na Next.js ani databázi. Každý modul vlastní své tabulky; změna a její auditní záznam se ukládají v jedné transakci. Nasazená ukázka používá Vercel a PostgreSQL v Neonu podle [technických rozhodnutí](docs/decisions.md). Podrobnosti a kontrolovaná pravidla jsou v [architektuře](docs/architecture.md).

```mermaid
flowchart LR
    B["Prohlížeč"] --> N["Next.js na Vercelu"]
    N --> D["PostgreSQL v Neonu"]
```

## Spuštění lokálně ve Windows

PowerShell, Node.js 24, npm a běžící PostgreSQL 18. Souhrnná kontrola navíc vyžaduje gitleaks 8.30.1; E2E testy vyžadují Chromium pro Playwright.

| Proměnná prostředí | Účel |
| --- | --- |
| `DATABASE_URL` | Připojení aplikace k vývojové databázi |
| `TEST_DATABASE_URL` | Samostatná databáze pro testy; název končí `_test` |
| `ALTCHA_HMAC_KEY` | Serverové ověření ALTCHA |
| `E2E_APP_DATABASE_URL` | Volitelné samostatné připojení aplikace při lokálních E2E testech |
| `BASE_URL` | Volitelná cílová adresa pro E2E testy jen pro čtení |

V kořeni repozitáře, s dostupnými proměnnými prostředí:

```powershell
npm ci
npm run db:migrate
npm run dev
```

Vývojový server běží na `http://localhost:3000`. Samostatné kontroly a sestavení:

```powershell
npm run typecheck
npm run lint
npm run build
npm run start
```

## Stav projektu

Projekt je uzavřený, aplikace se nemění a slouží jako aplikace pod testem.

Známé omezení: v CI tohoto repozitáře padají 3 integrační testy pravidla M-10 (upozornění na rezervace mimo novou pracovní dobu) v `tests/integration/shared-settings.test.ts`. Příčina zatím není prošetřená.

## Dokumentace

- [Specifikace a akceptační kritéria](docs/spec.md)
- [Architektura a její kontroly](docs/architecture.md)
- [Technická rozhodnutí](docs/decisions.md)

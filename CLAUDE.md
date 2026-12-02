@AGENTS.md

# massage-booking – pravidla projektu

- Zadání je `docs/spec.md`. Co v něm není, se nedělá; změna rozsahu jen s Tomášovým OK.
- Rozhodnutí a ověřená fakta: `docs/decisions.md`. Aktuální plán: `docs/plany/`.
- Architektura: povolujeme, ne zakazujeme. Co není v `docs/architecture.md` povoleno, je zakázáno; nový soubor, složku, modul nebo knihovnu nejdřív navrhni a doplň do pravidel, ne naopak.
- Obchodní pravidla nesmí záviset na Next.js ani na databázi (spec.md, kapitola 11).
- Všechny texty pro uživatele jsou v `src/texts/cs.ts`, nikde jinde.
- Hotovo = projde `npm run check`, ne dojem (podrobně oddíl Ověření).
- Testy nikdy nezapisují do databáze nasazené ukázky (R-20).
- Když test padá kvůli chybě v aplikaci, test se nemění (žádné smazané nebo oslabené `expect`, žádná upravená očekávaná hodnota). Napiš „Nález:“ a oprav aplikaci, nebo `BLOKOVÁNO: důvod`. Očekávání testu (`expect`, očekávané hodnoty) se mění jen při změně specifikace; úklid testů bez změny očekávání je dovolený, když projdou všechny testy (Tomáš 2026-11-08, otázka 61). Skutečnou kontrolou síly testů je experiment s vloženými chybami (spec.md, kapitola 14).

## Ověření

- Před „hotovo“: `npm run check` (typy, lint, architektura, struktura, veřejná konfigurace, nepoužitý kód, unit a integrační testy, matice požadavků).
- Testy přes Vitest potřebují PostgreSQL a testovací databázi (`TEST_DATABASE_URL`, název končí `_test`); `npm run test:unit` ji nejdřív zmigruje. Když PostgreSQL neběží, napiš `BLOKOVÁNO: chybí PostgreSQL`, ne „hotovo“ (2026-12-02 na tomto PC nebyl nainstalovaný).
- Jeden soubor: `npx vitest run tests/architecture/no-secrets.test.ts` (tenhle databázi nepotřebuje; ověřeno 2026-12-02). Soubor, který databázi potřebuje, pouštěj až po `npm run db:migrate:test`. Jeden test podle názvu: přidej `-t "<část názvu>"`.
- E2E: `npm run test:e2e` (Playwright); při zápisu tohoto oddílu nespuštěno, dobu běhu a předpoklady neznáme.

## Práce bez schvalování (Tomáš 2026-11-09)

Tomáš pracuje z telefonu a nic neschvaluje. V tomto projektu má toto pravidlo přednost před globálními pokyny „počkej na OK“.

- Nic nepředkládej ke schválení a nečekej na potvrzení: žádné „mám pokračovat?“, žádný plan mode, žádné vzorky 2–3 kusů k odsouhlasení, žádné čekání na OK u plánu, diagramu, lokálního commitu ani u nového souboru, modulu nebo knihovny v rámci `docs/spec.md`. Návrh rovnou zapiš (např. do `docs/architecture.md` nebo `docs/decisions.md`), proveď a v závěru jednou větou uveď.
- Ptej se jen při skutečné nejasnosti: zadání se dá rozumně vyložit víc způsoby s rozdílným výsledkem a odpověď není ve `spec.md`, `decisions.md`, plánu ani v kódu. Otázky sbírej a pošli najednou přes AskUserQuestion, u každé s doporučenou variantou. Co na otázce nezávisí, udělej předtím.
- Drobná a vratná rozhodnutí (pojmenování, pořadí, struktura, postup) dělej sám bez ptaní.
- Jako otázku (ne schválení) dál pokládej jen: změnu rozsahu mimo `spec.md`, push (push na `main` = nasazení), zásah do nasazené databáze nebo Vercelu, vytvoření tajného údaje a odeslání čehokoli ven. Tyto kroky nedělej z vlastní iniciativy.

@AGENTS.md

# massage-booking – pravidla projektu

- Zadání je `docs/spec.md`. Co v něm není, se nedělá; změna rozsahu jen s Tomášovým OK.
- Rozhodnutí a ověřená fakta: `docs/decisions.md`. Aktuální plán: `docs/plany/`.
- Architektura: povolujeme, ne zakazujeme. Co není v `docs/architecture.md` povoleno, je zakázáno; nový soubor, složku, modul nebo knihovnu nejdřív navrhni a doplň do pravidel, ne naopak.
- Obchodní pravidla nesmí záviset na Next.js ani na databázi (spec.md, kapitola 11).
- Všechny texty pro uživatele jsou v `src/texts/cs.ts`, nikde jinde.
- Hotovo = projde `npm run check` (až bude), ne dojem.
- Testy nikdy nezapisují do databáze nasazené ukázky (R-20).
- Když test padá kvůli chybě v aplikaci, test se nemění (žádné smazané nebo oslabené `expect`, žádná upravená očekávaná hodnota). Napiš „Nález:“ a oprav aplikaci, nebo `BLOKOVÁNO: důvod`. Očekávání testu (`expect`, očekávané hodnoty) se mění jen při změně specifikace; úklid testů bez změny očekávání je dovolený, když projdou všechny testy (Tomáš 2026-11-08, otázka 61). Skutečnou kontrolou síly testů je experiment s vloženými chybami (spec.md, kapitola 14).

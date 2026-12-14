# Ověření dokumentace

Stav k 14. 12. 2026. Úprava se týká pouze README a dokumentace. Kód aplikace, testy a konfigurace se nemění. Repozitář `booking-qa-suite` byl použit jen ke čtení.

## Zdroje a porovnání README

Porovnány místní soubory druhého repozitáře: `README.md`, `docs/coverage.md`, `docs/test-report.md` a všechny reporty v `docs/bugs/` včetně jejich formátu. Následující údaje byly přeneseny do README aplikace:

| Údaj | README aplikace a README QA sady |
| --- | --- |
| Názvy | Aplikace `massage-booking`, nezávislá sada `booking-qa-suite` |
| Účel | Rezervační systém pro jednu masérku; samostatná sada lokálních E2E testů |
| Akceptační kritéria | 414 celkem, 407 uzavřeno, 7 odloženo |
| Test casy | 736: 720 automatizovaných, 16 kontrolou kódu |
| Aktuální E2E testy QA sady | 861 |
| Poslední běh celé QA sady | 864 testů, 848 prošlo, 16 pádů známých chyb |
| Nálezy | 11 reportů BUG-001 až BUG-011; 5 středních, 6 nízkých |
| Odkazy | Stejný GitHub repozitář a dashboard GitHub Pages |

Čísla platí k 14. 12. 2026. README QA sady vysvětluje rozdíl mezi 861 aktuálními testy a 864 testy posledního běhu odstraněním tří duplicit. Nejde o počet testů v aplikaci: ta má vlastní Vitest a Playwright.

## Rozdíly a omezení zdrojů

- README aplikace popisuje funkce a architekturu. README QA sady popisuje pravidla práce agentů, test case, revize a vrstvy regresních testů. Rozdíl odpovídá účelu repozitářů.
- README aplikace přidává datum převzatých čísel a poznámku, že dashboard bude dostupný po zveřejnění. Dostupnost externích odkazů nebyla ověřována publikováním.
- Zpráva QA sady stále používá číslo 864 i v obecném popisu rozsahu. Její poslední běh ho dokládá; aktuální počet 861 pochází z novějšího README. Dokumenty QA sady nebyly měněny.
- README a souhrn testovací zprávy QA sady uvádějí všech 11 reportů jako schválené. Některé jednotlivé reporty stále obsahují starší větu, že schválení neproběhlo. Samostatné záznamy schválení nebyly mezi zadanými podklady; jejich aktuální stav zde nezávisle nepotvrzuji.
- Testovací zpráva uvádí formálně neúspěšnou poslední bránu a dosud neprovedené běhy testů v GitHub Actions. README aplikace toto omezení přebírá. Údaje z README sady nejsou vydávány za nový běh testů.
- Původní pracovní poznámky zůstávají v existujících dokumentech podle zadání. Jejich umístění a rozhodnutí před zveřejněním eviduje [audit](publish-audit.md).

## Počty testů aplikace

`npx --no-install vitest list --json` skončil kódem 0. Výpis obsahoval 309 testů: 57 v `src/`, 226 v `tests/integration/` a 26 v `tests/architecture/`. Zařazení vychází z cesty souboru ve výstupu, ne z počítání řádků s deklarací testu.

`npx --no-install playwright test --list --reporter=json` skončil kódem 0. Sečtení položek `tests` pod všemi `specs` a vnořenými `suites` dalo 70 E2E testů. Výpis použil `BASE_URL` pro místní adresu, server se nespouštěl. Výpis zahrnuje i testy, které mohou být při běhu přeskočené.

Oba výpisy a požadované kontroly běžely s dočasnou ochranou čtení vyloučených souborů prostředí. Ta odmítla jejich otevření a pro kontrolu existence je hlásila jako nepřítomné. První výpis Vitestu skončil na této ochraně; po doplnění kontroly existence se výpis podařil. Testy nebyly spouštěny. Dočasné pomůcky nejsou součástí commitů.

## Kontroly změn

- `npm run typecheck`: návratový kód 0, typy cest vytvořeny a TypeScript bez chyby.
- `npm run lint`: návratový kód 0. První pokus zachytil styl importu v dočasné kontrolní pomůcce; po jejím přesunutí mimo rozsah ESLintu kontrola prošla.
- Unit, integrační a E2E testy nebyly znovu spuštěny. Kontroly typů a lint samy o sobě nedokazují nezměněný kód; ten se ověřuje také porovnáním Gitu.
- README má 119 řádků. Relativní odkazy v README a třech nových dokumentech kontroluje skript vůči existujícím souborům.
- Kontrola vyžádaného seznamu zakázaných výrazů v README a třech nových dokumentech vypouští pouze názvy proměnných prostředí. Obsah původních provozních návodů se nepřevádí do auditu.
- Oddíl Navázat je převzat doslovně z původního README. Neaktuální formulace jsou součástí požadovaného přesunu, nejsou novým ověřením stavu CI.

Syntaxe diagramu používá blok `mermaid` a jednoduchý `flowchart LR` podle [GitHub Docs pro diagramy](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/creating-diagrams). Tabulky mají prázdný řádek před hlavičkou, oddělovače s nejméně třemi pomlčkami a pevný počet sloupců podle [GitHub Docs pro tabulky](https://docs.github.com/en/get-started/writing-on-github/working-with-advanced-formatting/organizing-information-with-tables). Dokumentace GitHubu byla ověřena 14. 12. 2026.

Závěrečný ověřovací skript skončil kódem 0:

- 12 relativních odkazů vede na existující soubor.
- Kontrola vyžádaných výrazů: 0 shod po vynechání názvů proměnných prostředí, a to v každém ze čtyř kontrolovaných souborů.
- Místní Chromium vykreslilo pomocí markdown-it 14 a Mermaid 11 všech 7 tabulek a diagram v README. Počty sloupců sedí; diagram vytvořil SVG bez chyby. Skutečné vykreslení na GitHubu bude možné ověřit po zveřejnění.
- `git diff --stat` a kontrola cest proti výchozímu commitu potvrzují změny jen v README a dokumentaci. Aplikační soubory nemají rozdíl.

Při zahájení byly ve stagingu dva cizí obrázky. Později je Git hlásil jako nesledované. Žádný provedený příkaz neměnil jejich obsah ani staging; příčina změny stavu není ověřená. Do commitů této úlohy nepatří.

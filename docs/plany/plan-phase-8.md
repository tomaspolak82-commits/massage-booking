# Plán fáze 8: Vzhled a přístupnost

Diagram: [plan-phase-8.html](plan-phase-8.html)

## Kde navázat (stav 2026-11-10, noc)

- Fáze 1–7 uzavřené a nasazené. Poslední push `123ba63` (uzavření fáze 7).
- Podklady pro vzhled: `docs/plany/plan-phase-7.md`, odrážka „Pro fázi 8“ (Tomášův nástřel `design.jpg` v kořeni repozitáře, ve skutečnosti AVIF; změřené barvy `#F3BE31`, `#EE9127`, `#EA2653`, `#D41874`; ověřené galerie). Tomáš: galerie chce projít spolu, výběr bez předem daného filtru („neber to, že je to jen pro seniory“).
- Otázky číslovat od 98 (93–97 jsou níže).
- **Krok 1 (2026-11-10 21:43):** `/api/health` na veřejné adrese 200 `{"app":"ok","database":"ok"}`, fra1. CI běh 42897331668 pro `123ba63`: success (8 min 50 s). Neověřeno: že Vercel už servíruje `123ba63` (commit mění jen dokumenty, z odpovědi to poznat nejde).
- **Krok 2 (2026-11-10):** plán napsán (výchozí stav, návrh kritérií, T1–T8, kroky, rizika, otázky 93–96), diagram `plan-phase-8.html`. `npm run check` zelený (606 testů). Další: krok 3 (dokumentace).
- **Krok 3 hotový (2026-11-10):** decisions.md: Tailwind `--color-*: initial`, Next.js (`@tailwindcss/turbopack` místo `postcss` z dokumentace, `next/font`), `@axe-core/playwright` 4.14.0 (štítky, `target-size` vypnuté, fokus axe nekontroluje, 57 % problémů). architecture.md: oddíl „Vzhled“ (styly jen v `globals.css`, třídy jen z tématu, testy v existujících složkách). Balíček axe nainstalován, ale do `package.json` jde až s testem v kroku 5 (knip by nepoužitou závislost odmítl). **Nález (nízká, mimo fázi):** `npm audit` hlásí 11 středních zranitelností ve vývojových závislostech (`esbuild` přes `@esbuild-kit` z `drizzle-kit`, `minimatch` přes `@typescript-eslint`), produkční závislosti 0; existovaly už předtím. Bezpečnostní oprava = otázka 97. `npm run check`: první běh 1 test architektury vypršel na limit 120 s při vytíženém počítači (běh 520 s), druhý běh zelený (606, 301 s). Další: krok 4.
- **Krok 4 hotový (2026-11-10):** barvy tématu v `@theme` v `globals.css` (zatím jen přidané, nic je nepoužívá; výchozí paleta se vypne v kroku 6). `tests/architecture/theme-contrast.test.ts` (33 testů): vzorec WCAG ověřený na známých hodnotách (21 : 1, 1 : 1, `#767676` na bílé 4,54 : 1), fakta o nástřelu (bílý text projde jen na purpurové `berry`, tmavý text na žluté a oranžové ano, na červené `rose` a purpurové ne) a 17 dvojic text/pozadí ≥ 4,5 : 1 a 6 dvojic ovládacích prvků ≥ 3 : 1. Snímky „před“ (28, 360 a 1280 px, klient i správa) ve scratchpadu `shots/before-*.png`; dočasný test pro snímky `zz-screens.spec.ts` je ve scratchpadu, v repozitáři ne. Dnešní stav: čistý proud stejného písma bez mezer, jediný rámeček je lišta čekajících. **Nález (střední, prostředí):** při vytíženém počítači `npm run check` padá na časové limity (krok 3: 1 test, krok 4: 14 testů, běh přes 520 s místo 275–300 s); opakovaný běh zelený (639). Žádné selhání nebylo v očekávání. Další: krok 5.
- **Krok 5 hotový (2026-11-10):** `@axe-core/playwright` ^4.14.0 v `devDependencies`, `tests/e2e/accessibility.spec.ts` (N-2): axe se štítky `wcag2a`, `wcag2aa`, `wcag21a`, `wcag21aa`, `wcag22aa` na šířce 360 a 1280 px na stránkách klienta (úvod, místo u klienta, formulář s volnými časy, 404, přihlášení), na odmítnutém přihlášení a na 10 stránkách správy (vlastní karta s poznámkou a potvrzená rezervace na 15. 4. 2031, po testu smazané). **Výsledek dnešního stavu: 5/6 prošlo, 1 porušení:** `target-size` (WCAG 2.2, 2.5.8) u odkazu „Detail“ v liště čekajících na 360 px. Tím je ověřeno, že `wcag22aa` pravidlo `target-size` zapne. Nestylované HTML prohlížeče jinak axe nevadí (kontrast výchozí černé na bílé, popisky polí jsou). Test dnes padá, opraví ho krok 6; do pushe musí projít. **Nález (střední, mezera v testech):** žádný test neověřuje barvu stavů rezervace (M-2/AK3 „barvou i textem“), testy kontrolují jen text → doplním v kroku 7. `npm run check`: běh s 810 s spadl na 25 vypršených limitů (vytížení), opakovaný běh zelený (639, 247 s). Další: krok 6.
- **Krok 6 hotový (2026-11-10):** `globals.css`: výchozí paleta vypnutá (`--color-*: initial`), systémové písmo, základ 18 px (`font-size: 112.5 %`), zaoblení a stín panelů; `@layer base` pro prvky (barevný pruh nástřelu nahoře jako `border-image`, sekce jako světlé panely, pole a volby aspoň 44 px, purpurová tlačítka s bílým textem, obrys fokusu 3 px tmavý s odsazením, hlášky `role="alert"` s pruhem vlevo, tabulka, navigace v řádku, samostatné odkazy aspoň 28 px). Třídy z výchozí palety nahrazeny: lišta čekajících `border-l-8 border-sun`, stavy rezervace barvou tématu, různým stylem rámečku (čárkovaný, plný, tečkovaný) a textem. Audit: tabulka v rámečku s vlastním posuvníkem (`overflow-x-auto`, `tabIndex={0}`, `role="region"`, popisek „Auditní log“) a `min-w-[44rem]`, bez toho se na 360 px datum lámalo po slovech. Značky formulářů a texty beze změny. Playwright celý 58 prošlo, 1 přeskočen (jako dřív), včetně axe na všech stránkách (porušení `target-size` z kroku 5 opraveno). Snímky „po“ ve scratchpadu `shots/after-*.png`. **Nález (střední, můj test):** test axe z kroku 5 kontroloval stránku hned po `goto`; stránky s `<Suspense>` v tu chvíli mohou ukazovat jen „Načítám…“ (snímky to zachytily) → test teď čeká, až „Načítám…“ zmizí; výsledek kroku 5 (1 porušení) mohl být proto neúplný. Další: krok 7.
- **Krok 7 hotový (2026-11-10):** `accessibility.spec.ts` má 10 testů: axe a žádný vodorovný posuvník stránky (N-1, N-2) na 360 i 1280 px na stránkách klienta (i formulář u nás a u klienta s adresou), na odmítnutém přihlášení a na 10 stránkách správy; rezervace celá z klávesnice na 360 px (Tab, mezerník, Enter, psaní; každý prvek musí jít dosáhnout Tabem); viditelný obrys fokusu ≥ 2 px u každého prvku formuláře rezervace a přehledu správy; stavy rezervace (čeká, potvrzená, zrušená) se liší textem, barvou pozadí i stylem rámečku (doplňuje M-2/AK3, který barvu netestoval); základní písmo ≥ 18 px a text zvětšený na 200 % na 360 px bez vodorovného posuvníku. `theme-contrast.test.ts`: N-3 výchozí paleta vypnutá a žádná třída výchozí palety v `src` (vložená `bg-amber-100` → test spadl, soubor vrácen). **Nález (střední, vzhled):** při textu 200 % na 360 px stránka rezervace přetékala do strany; příčina `fieldset` s výchozím `min-width: min-content` → `min-width: 0` a `overflow-wrap: break-word`; očekávání testu beze změny. Playwright celý 61 prošlo, 1 přeskočen; `npm run check` zelený (641). Testy nemají ID kritérií (N-1/AK…), dokud Tomáš neschválí kritéria (otázka 94); po schválení jen doplnit ID do názvů. Další: krok 8.
- **Krok 8 hotový (2026-11-10 23:30):** srovnání „před a po“ (14 stránek × mobil 360 px a počítač 1280 px, přepínač šířky) ve scratchpadu `C:\Users\Lenovo\AppData\Local\Temp\claude\60330da7d612db00\fdf570fd-c13a-4edb-9666-a9e8f53bd965\scratchpad\shots\pred-a-po.html` (mimo repozitář, scratchpad se po skončení session může smazat; snímky jdou kdykoli pořídit znovu dočasným testem). Snímky „před“ pořízeny znovu ze stavu `e7f333e` (4 soubory vzhledu dočasně vrácené, pak `git checkout HEAD`), první sada měla na několika stránkách jen „Načítám…“. Stránka ověřena vykreslením v Playwrightu.
- **Ráno pro Tomáše (stav po noci):** noční kroky 1–8 hotové, commity `256b5df`, `edee385`, `4751886`, `4c6e0dc`, `b247751`, `caf6091` + tento; nic nepushnuto, nic ven. Vzhled podle nástřelu je hotový a otestovaný (axe bez porušení na všech stránkách na 360 i 1280 px, klávesnice, fokus, kontrast výpočtem, žádný vodorovný posuvník ani při textu 200 %). **Čeká na tebe (krok 9):** projít `pred-a-po.html`, odpovědi 93–97 (hlavně 93: nástřel, nebo galerie inspirací; 94: kritéria do spec.md). Po odpovědích: kritéria do spec.md a ID do názvů testů, případná úprava podle zvolené inspirace a vložené chyby (krok 10), review Codexem (11), push (12). **Nálezy noci:** (střední, prostředí) `npm run check` padá na časové limity při vytíženém počítači, opakování pomůže; (střední, můj test) axe bez čekání na obsah, opraveno; (střední, vzhled) `fieldset` přetékal při velkém textu, opraveno; (střední, mezera) M-2/AK3 netestoval barvu, doplněno; (nízká) 11 zranitelností ve vývojových závislostech (otázka 97).

- **Krok 10, část 1 (2026-11-11):** vložené chyby, které chytá unit test kontrastu (`sed` změní jeden token, `git diff --numstat` ověří 1 změněný řádek, test, `git checkout`): B01 šedý text `ink-muted` `#8a817b` → chyceno (2 testy, text na `paper` a `panel`); B02 světlý obrys fokusu `#d8d2cc` → chyceno (2 testy, fokus vedle `paper` a `panel`); B03 tlačítka na světlejší `berry` `#ea2653` → chyceno (3 testy). Vložená třída výchozí palety byla chycena už v kroku 7. **BLOKOVÁNO:** zbylé vložené chyby (odebraný obrys fokusu v CSS, pevná šířka 400 px, odebraný popisek pole, stav jen barvou) potřebují Playwright a ten lokální databázi; služba `postgresql-x64-18` je zastavená a `sc start` vrací „Přístup byl odepřen“ (spustit jde jen jako správce). Další: Tomáš spustí databázi, pak zbytek kroku 10; odpovědi 93–97.

- **Odpovědi 2026-11-11:** 93 → srovnání „před a po“ jako soukromá stránka na claude.ai (https://claude.ai/artifact/46qFrEwLsXettgmBbGB4FB, vidí jen Tomáš), potom spolu galerie a výběr 5 inspirací; 94 → kritéria do spec.md, jak jsou; 95 → písmo zařízení; 97 → `npm audit fix` bez `--force`. Zapsáno do decisions.md.
- **Krok 9, část 1 (2026-11-11):** kritéria N-1/AK1–AK2, N-2/AK1–AK5, N-3/AK1 ve spec.md. ID doplněna na začátek názvů testů (`accessibility.spec.ts`, `theme-contrast.test.ts`; N-1/AK2 navíc u `F-6/AK2` a `M-1/AK1` v `booking-flow.spec.ts`, které běží na výchozí šířce 1280 px). Žádné `expect` beze změny. **Nález (střední, mezera v testech):** N-1/AK1 (tlačítka a volby klienta ≥ 44 px) a N-1/AK2 na mobilu u správy neměl žádný test → nové testy „N-1/AK1 … at least 44 px high“ a „N-1/AK2 on a phone width the owner opens a pending booking from the bar and confirms it there“. **Neověřeno:** oba nové testy ani `check:requirements -- --phase 8` neběžely (databáze zastavená); `typecheck`, `lint`, `check:architecture`, `check:structure`, `check:public`, `check:unused` OK, `theme-contrast` 35/35, `playwright test --list` načte 12 testů souboru. Zbývající mezera N-1/AK2: detail, ruční zápis a karta se na 360 px jen otevírají (axe), neovládají. **Nález (nízká, můj návrh):** otázka 97 tvrdila, že `npm audit fix` opraví `minimatch`; `--dry-run` ukázal `changed: 0` (opravená verze `typescript-eslint` neexistuje) → nic neopraveno, zapsáno do decisions.md.
- **Krok 10, úklid AI stylu (2026-11-11):** otázky 98 a 99 (viz decisions.md). `globals.css`: pryč přechod nahoře a stíny panelů, nadpisy 700/600, boční pruh hlášek nahrazen tenkým rámečkem; lišta čekajících `bg-pending` místo `border-l-8 border-sun`; tlačítka obrysová, hlavní akce s třídami `bg-berry`. `theme-contrast.test.ts`: 4 nové dvojice na podbarvené liště (39/39). Typecheck, lint, architektura, struktura, veřejná konfigurace, nepoužitý kód OK. Snímky jen přihlášení a 404 (vykreslí se bez databáze, dočasný test smazán): bez pruhu, hlavní tlačítko vyplněné. **Neověřeno:** ostatní stránky, axe, fokus a 44 px (databáze zastavená). **Nález (střední, existoval už předtím):** stránka 404 je výchozí anglická stránka Next.js („This page could not be found.“), ne česky z `cs.ts` (pravidlo projektu, N-2 srozumitelné hlášky); snímek z noci ji má stejně. Oprava = vlastní `not-found.tsx` (nový soubor, nejdřív do architecture.md).
- **Ověření po spuštění databáze (2026-11-11):** Playwright celý 62 prošlo, 1 přeskočen, 1 spadl: `M-1/AK1 … pending bar` čekal na potvrzení rezervace, formulář ještě počítal ALTCHA („Ověřujeme…“) a vypršel limit 5 s; samostatně prošel (5,7 s), test beze změny. Nové testy N-1/AK1 (44 px) a N-1/AK2 (správa na mobilu) a axe nového vzhledu prošly. `npm run check` zelený (645), `check:requirements --phase 8` ok (N-1: 11 testů, N-2: 37, N-3: 2). Snímky nového vzhledu všech 14 stránek na stránce srovnání (verze 3). **Nález (střední, nestabilita):** výpočet ALTCHA při vytíženém počítači občas přesáhne 5 s výchozího čekání Playwrightu; dosud jen lokálně.
- **Další:** Tomáš spustí databázi (PowerShell jako správce: `Start-Service postgresql-x64-18`) → spustit nové testy, celý Playwright, `npm run check`, `--phase 8`, zbylé vložené chyby (krok 10). Mezitím Tomáš projde srovnání a spolu galerie (93).

- **Návrh stránky klienta (2026-11-11):** Tomášův návrh `masage desing.png`, otázky 98–103 (decisions.md). Nový požadavek N-5 (AK1, AK2) ve spec.md, pravidla v architecture.md (Vzhled). `page.tsx`: pás s fotkou (`next/image`, `fill`, `preload`), `main data-look="client"`; `booking-section.tsx`: fotka služby, štítek délky a ceny, tmavé tlačítko; `globals.css`: styly klienta jen pod `data-look`, barvy `night`, `mist`, `blush`; `cs.ts`: podtitul a popis fotky. Testy: `theme-contrast` 48 (+ N-5/AK1 výpočtem, vložené ztmavení 40 % → chyceno), `pages.spec.ts` N-5/AK1 N-5/AK2. Playwright (stránky, přístupnost, formulář) 23/23.
- **Navigace správy jako tlačítka (2026-11-11):** Tomáš chce odkazy nahoře a v přehledu jako tmavá tlačítka (decisions.md). `globals.css`: `nav a` barvy `night`, výška 44 px; `theme-contrast` + dvojice `paper`/`ink` (najetí myší).
- **Mezera pod polem (2026-11-11):** Tomáš: pole „Klient“ a tlačítko „Potvrdit“ jsou na sobě. `globals.css`: tlačítko hned pod polem má `margin-top: 0.5rem` (lišta, dny přehledu, ruční zápis).
- **Audit na mobilu a najetí myší (2026-11-11):** auditní log pod 40rem jako karty (`data-label`), tmavá tlačítka se po najetí myší obrátí do bílé (decisions.md).
- **Česká stránka 404 (2026-11-11):** `not-found.tsx`, texty `notFound` v `cs.ts`, test N-4 v `pages.spec.ts` (nejdřív červený, pak zelený). Nález z kroku 7 uzavřen.
- **Krok 10, zbytek vložených chyb (2026-11-11):** každá jedna změna, test, vrácení (`git diff` prázdný). (A) `:focus-visible` bez obrysu → N-2/AK3 spadl (24 prvků „outline none“). (B) `body` `min-width: 400px` → N-1/AK1 na 360 px spadl („scrolls sideways“ na všech stránkách). (C) smazaný popisek pole Jméno → axe `label (critical)` na obou formulářích. (D) stavy rezervace se stejným okrajem → N-2/AK5 spadl (3 různé okraje čekány, 1 nalezen). Všechny 4 chyceny. Další: krok 11 (Codex), krok 12 (push) jako otázky.
- **Krok 11, kontrola Codexem (2026-11-11):** výsledky a opravy v decisions.md. Nález (vysoká): přetékání časových dlaždic při textu 200 %, opraveno. Další: krok 12 (push) jako otázka.
- **Krok 12, push a nasazení (2026-11-11):** push `123ba63..6463345` na Tomášovo „push“ (otázka 105). CI zelené (run 42996813792), Vercel „success“ u `6463345`, `/api/health` 200, neznámá adresa 404 s textem „Stránka nenalezena“. Testy jen pro čtení proti veřejné adrese (`health`, `pages`, `public-exposure`) 9/9. Čeká: krok 13, Tomáš projde web na mobilu i počítači a schválí fázi 8.
- **Lišta bez čekajících (2026-11-11):** Tomáš na mobilu: nadpis „Čeká na potvrzení“ nad větou „Žádná rezervace nečeká na potvrzení.“ je nelogický → bez čekajících jen věta (oblast dál pojmenovaná pro čtečky). Prázdný stav test nemá: sdílená testovací databáze ho spolehlivě nevytvoří (jiné testy nechávají čekající rezervace). **Nápad na další fázi (Tomáš 2026-11-11):** smazat klienta, který nemá žádnou rezervaci; dnes mimo spec (M-6/AK3, kap. 15 bod 1, otázka 88), teď se nedělá. **Potvrzení rezervace (otázka 106, rámeček):** věta „Rezervace čeká na potvrzení, ozveme se vám telefonicky.“ hned pod nadpisem v rámečku barvy `pending`.
- **Krok 12b (2026-11-11):** push `6463345..4c36094` (otázka 107), CI zelené, Vercel „success“. Test F-1/AK1 proti veřejné adrese spadl: Tomáš přidal na ukázce službu „Nová služba“ a nechává ji tam. Test hledá službu podle názvu (decisions.md), veřejně i lokálně zelený.
- **Krok 13 (Tomáš 2026-11-11): fáze 8 schválena** („souhlas“). spec.md: „Uzavřené fáze: 1–8“, u N-3 zapsáno, že výběr inspirací nahradil Tomášův návrh. `check:requirements` hlídá i fázi 8.
## Noční práce (Tomáš 2026-11-10: „přes noc maximum možného bez mého klikání“)

Tomáš spí a nic neschvaluje (CLAUDE.md projektu, „Práce bez schvalování“). Pracuj samostatně po krocích, po každém kroku zelený `npm run check` a lokální commit. Stav po každém kroku zapiš sem do „Kde navázat“, ať jde navázat i po přerušení.

**Nedělej (ráno jako otázka nebo bod k rozhodnutí):** push, nic do Vercelu ani Neonu, nic ven (e-mail, sdílení, publikování), testy proti veřejné adrese, mazání cizích souborů, změna rozsahu mimo spec.md, uzavírání fáze. Když narazíš na skutečnou nejasnost, zapiš otázku sem a pokračuj tím, co na ní nezávisí. Po třech neúspěšných pokusech o stejnou chybu `BLOKOVÁNO: důvod` sem a jdi na další krok.

**Prostředí:** lokální PostgreSQL běží (služba `postgresql-x64-18`); když neběží, spustit ho jde jen jako správce → `BLOKOVÁNO` u kroků s databází, dělej ty bez ní (plán, téma, unit testy). Nepoužívat `node -e` ani node skripty ze scratchpadu (vyžadují potvrzení). Při knihovnách nejdřív Context7 a `npm view <balík> version`; nová knihovna nebo soubor = nejdřív zapsat do `docs/architecture.md`.

Kroky noci (pořadí podle priority; podrobně v tabulce Kroky níže):

1. **Kontrola nasazení `123ba63`:** `gh run list --branch main --limit 1`, `curl` na `/api/health`. Výsledek zapsat.
2. **Plán fáze 8** (tento soubor) a diagram.
3. **Ověřit dokumentaci:** Tailwind v4 (téma přes `@theme`, vypnutí výchozí palety), Next.js 16 (`node_modules/next/dist/docs/`, styly), `@axe-core/playwright`. Fakta do `docs/decisions.md`.
4. **Měřené podklady:** kontrast barev z nástřelu výpočtem podle WCAG jako unit test; dvojice text/pozadí, které projdou. Snímky „před“ (Playwright, lokálně) do scratchpadu.
5. **Test přístupnosti dnešního stavu:** axe na všech stránkách lokálně, seznam porušení. Neopravovat dřív, než je zapsaný.
6. **Téma a vzhled podle nástřelu** (vratné, Tomáš ráno posoudí).
7. **Testy fáze 8.**
8. **Ráno pro Tomáše:** snímky „před“ a „po“ jako jedna HTML stránka ve scratchpadu, shrnutí, otázky.

## Cíl

Stránky klienta i správy mají vlastní vzhled podle Tomášova výběru, fungují na mobilu od 360 px a splňují WCAG 2.x AA. Chování aplikace se nemění.

## Požadavky fáze 8 (sloupec Fáze ve spec.md)

N-1 (mobile-first pro klienty, správa na počítači i mobilu), N-2 (WCAG 2.x AA: velké písmo, kontrast, klávesnice, popisky polí, srozumitelné chyby, nikdy jen barvou), N-3 (bez typického AI stylu, výběr z 5 inspirací). Technika: Tailwind CSS s vlastním tématem, žádný výchozí vzhled (spec.md kap. 12). Žádný z požadavků zatím nemá kritérium.

## Výchozí stav (ověřeno v kódu 2026-11-10)

- `src/app/globals.css` obsahuje jen `@import "tailwindcss";` (výchozí téma Tailwindu, žádné vlastní tokeny). Tailwind 4.3.4 přes `@tailwindcss/turbopack` (pravidlo v `next.config.ts`), žádný `postcss.config`, žádný `tailwind.config`.
- V celém `src/` jsou třídy Tailwindu jen na dvou místech: rámeček lišty čekajících rezervací (`admin-section.tsx:64`, `border-2 border-amber-500 p-4`) a barvy stavů (`booking-status.tsx`, `amber`, `green`, `gray` z výchozí palety). Stav má vždy i text (M-2/AK3), tedy ne jen barvou.
- Stránky jsou čisté HTML prvky (`main`, `section`, `form`, `fieldset`, `label`, `table` jen ve výpisu auditu). Prohlížeč je zobrazuje výchozím stylem: Tailwind preflight zruší okraje a velikosti nadpisů, takže dnešní stránky vypadají jako jeden proud stejného písma.
- `layout.tsx`: `<html lang="cs">`, `<body>` s `{children}` a patičkou s upozorněním na ukázku. Žádné písmo se nenačítá.
- Přístupnost v kódu už dnes: popisky polí přes `<label htmlFor>`, nápovědy přes `aria-describedby` (telefon, adresa, časy blokace, adresa karty), chyby `role="alert"`, výsledek rezervace `aria-live="polite"`, navigace správy `nav` s `aria-label`. Chybové pole nemá `aria-invalid` (ověřím axe v kroku 5, WCAG to nevyžaduje, pokud je chyba popsaná textem).
- Testy hledají prvky podle role, popisku a `data-testid`, ne podle tříd (ověřím při kroku 6 během běhu Playwrightu).

## Návrh kritérií (do spec.md až po Tomášově OK, otázka 94)

| ID | Kritérium | Fáze |
|---|---|---|
| N-1/AK1 | Každá stránka klienta i správy na šířce 360 px nemá vodorovný posuvník stránky; široký obsah (výpis auditu) se posouvá jen uvnitř vlastního rámečku. Ovládací prvky mají cíl dotyku aspoň 24 × 24 px (WCAG 2.2, 2.5.8), tlačítka a volby klienta aspoň 44 px na výšku. | 8 |
| N-1/AK2 | Rezervaci jde dokončit na šířce 360 px i 1280 px; správa (lišta, detail, ruční zápis, karta) je ovladatelná na obou šířkách. | 8 |
| N-2/AK1 | Automatická kontrola axe-core (pravidla WCAG 2.0, 2.1 a 2.2, úroveň A a AA) nenajde porušení na žádné stránce klienta ani správy, ani ve stavu s chybovou hláškou. | 8 |
| N-2/AK2 | Barvy tématu: běžný text proti svému pozadí aspoň 4,5 : 1, velký text, hranice polí a fokus aspoň 3 : 1; ověřeno výpočtem z hodnot tématu (unit test), ne odhadem. | 8 |
| N-2/AK3 | Celá rezervace jde udělat jen klávesnicí; každý ovládací prvek má při fokusu viditelný obrys. | 8 |
| N-2/AK4 | Základní písmo aspoň 18 px; při zvětšení textu na 200 % se nic neztratí ani nepřekryje. | 8 |
| N-2/AK5 | Stav rezervace, chyba a vybraná volba se nikdy nepoznají jen barvou (vždy i text nebo tvar). | 8 |
| N-3/AK1 | Vlastní téma: výchozí paleta Tailwindu je vypnutá, v kódu jsou jen barvy, písma a mezery z tématu; hlídá kontrola. | 8 |

Výběr z 5 inspirací (N-3) je rozhodnutí Tomáše, ne automatické kritérium; zapíše se do decisions.md.

## Technická rozhodnutí (Claude)

- **T1 Téma:** tokeny v `globals.css` přes `@theme` (barvy, písmo, velikosti, mezery, zaoblení). Výchozí paletu Tailwindu vypnout (`--color-*: initial`), aby se nedala omylem použít (N-3/AK1). Přesnou syntaxi ověří krok 3.
- **T2 Kde žijí styly:** základní vzhled prvků (písmo, nadpisy, pole, tlačítka, fokus, tabulka) v `@layer base` v `globals.css`, rozložení stránek třídami v komponentách. Důvod: formulářů je přes 20 a stejný vzhled pro všechny pole bez opakování tříd; značky a texty se nemění, takže testy podle role a popisku zůstávají platné.
- **T3 Písmo:** systémové bezpatkové (`system-ui`, Segoe UI, Roboto, Arial), žádné stahování z internetu. Nástřel má tenké písmo; tenké řezy jsou na mobilu špatně čitelné, proto běžná a tučná váha (otázka 95).
- **T4 Barvy z nástřelu:** teplá řada žlutá–oranžová–červená–purpurová jako akcenty (pruh, rámeček lišty, aktivní volba), text tmavý. Bílý text jen na barvách, kde výpočet v kroku 4 dá aspoň 4,5 : 1. Konkrétní dvojice až po výpočtu.
- **T5 Kontrast jako test:** `tests/architecture/theme-contrast.test.ts` načte tokeny z `globals.css`, spočítá poměr podle WCAG 2.x (relativní jas, sRGB) a ověří zapsané dvojice. Umístění v `tests/architecture/` povoluje S-10 beze změny pravidel.
- **T6 axe:** `@axe-core/playwright` (verze 4.14.0, vydaná 2026-10-15, ověřeno `npm view`) jako vývojová závislost; nový soubor `tests/e2e/accessibility.spec.ts`. Stránky správy po přihlášení stejně jako dnešní testy (lokální testovací databáze).
- **T7 Žádná změna chování:** texty jen v `cs.ts`, značky formulářů beze změny, všechny dosavadní testy projdou beze změny očekávání (CLAUDE.md projektu).
- **T8 Vratnost:** vzhled je jen v `globals.css` a třídách; když Tomáš z inspirací vybere jiný směr, mění se hlavně tokeny.

## Hotovo, když (kontroluje skript, ne dojem)

1. `npm run check` zelený lokálně i v CI, uzavřené fáze 1–7 dál procházejí beze změny očekávání.
2. Playwright lokálně: axe bez porušení na všech stránkách, rezervace z klávesnice, 360 px bez vodorovného posuvníku.
3. Unit test kontrastu tokenů tématu.
4. `npm run check:requirements -- --phase 8` projde (po zápisu kritérií).
5. Vložené chyby (krok 9): odebraný obrys fokusu, světlý text pod 4,5 : 1, pevná šířka 400 px, popisek pole odebraný, stav jen barvou. Nějaký test je chytí.
6. Tomáš vybere vzhled a schválí ho na snímcích i na webu.

## Kroky

| # | Krok | Typ | Co se děje | Hotovo, když |
|---|---|---|---|---|
| 1 | Kontrola nasazení | ověřování | CI a `/api/health` u `123ba63`. | Výsledek zapsán |
| 2 | Plán | práce | Tento soubor, diagram. | Commit |
| 3 | Dokumentace | ověřování | Tailwind v4 `@theme`, Next.js 16 styly, `@axe-core/playwright`. | Fakta v decisions.md |
| 4 | Měřené podklady | ověřování | Kontrast barev nástřelu (unit test), snímky „před“. | Test, snímky ve scratchpadu |
| 5 | Přístupnost dnes | ověřování | axe na všech stránkách, seznam porušení. | Seznam v plánu, commit testu |
| 6 | Téma a vzhled | práce | Tokeny, základní vzhled prvků, stránky klienta, pak správa. | Testy beze změny; commit |
| 7 | Testy fáze 8 | práce | axe, klávesnice, fokus, 360 px, ne jen barvou. | Testy; commit |
| 8 | Ráno pro Tomáše | práce | Stránka „před a po“, shrnutí, otázky. | Stránka ve scratchpadu |
| 9 | Inspirace a výběr | čeká na Tomáše | Projít galerie spolu (N-3), odpovědi 93–96, kritéria do spec.md. | Výběr v decisions.md |
| 10 | Úprava podle výběru | práce | Tokeny a detaily podle zvolené inspirace, vložené chyby. | Testy; commit |
| 11 | Review Codexem | ověřování | Přístupnost, odchylky od spec. | Žádný otevřený nález vysoké závažnosti |
| 12 | Push a nasazení | čeká na Tomáše | Push na „push“, CI, Vercel. | CI zelené, produkce na novém commitu |
| 13 | Ověření a schválení | čeká na Tomáše | Testy jen pro čtení na veřejné adrese, Tomáš projde web na mobilu i počítači. | „Uzavřené fáze: 1–8.“ |

## Commity

Lokální commit po každém kroku 2–8 se zelenou kontrolou. Push až po kroku 11 na Tomášovo „push“.

## Rizika

- Vzhled podle nástřelu (krok 6) vzniká dřív než společný výběr inspirací (N-3). Když Tomáš vybere jiný směr, část práce se přepíše; tokeny (T8) to zmenšují.
- Preflight a základní styly mění vzhled všech stránek najednou; test, který by závisel na rozložení (viditelnost, klikatelnost), může začít padat. Pak se opravuje vzhled, ne test.
- axe nenajde všechno (README axe-core: v průměru 57 % problémů WCAG; viditelný fokus nekontroluje vůbec); klávesnice, fokus a zvětšení mají vlastní testy a ruční kontrolu.
- Tabulka auditu je široká; na 360 px musí mít vlastní posuvník, jinak N-1/AK1 neprojde.

## Otázky pro Tomáše

93. **Nástřel a inspirace (N-3).** Spec chce výběr z 5 inspirací, ty jsi chtěl galerie projít spolu. Přes noc dělám vzhled podle tvého nástřelu (`design.jpg`), všechno v tokenech, aby šel přebarvit. **Návrh:** ráno se podíváš na snímky „před a po“; pak spolu projdeme galerie (webdesign-inspiration.com, siteinspire.com, onepagelove.com, landingfolio.com) a vybereš 5 inspirací a z nich jednu. Když vyhraje nástřel, zůstane, jinak upravím tokeny a rozložení.
94. **Kritéria N-1/AK1 až N-3/AK1** (tabulka výše). **Návrh:** zapsat do spec.md, jak jsou. Hranice 24 px je minimum WCAG 2.2 AA, 44 px pro tlačítka klienta je přísnější volba kvůli seniorům a telefonu.
95. **Písmo.** Nástřel má tenké bezpatkové písmo. **Návrh:** systémové písmo zařízení v běžné a tučné váze (nic se nestahuje, čte se dobře). Alternativa: vlastní písmo přibalené k aplikaci (`next/font`, při sestavení se stáhne a pak servíruje z naší adresy); hezčí, ale +1 závislost na písmu a jeho licenci.
96. **Nová vývojová závislost `@axe-core/playwright` 4.14.0.** Je v rozsahu spec (N-2, testy), proto ji přidávám bez čekání; píšu jen pro informaci. Jde do `devDependencies`, do nasazené aplikace se nedostane.
97. **Bezpečnostní: zranitelnosti ve vývojových závislostech** (`npm audit`: 11 středních; `esbuild` ≤0.24.2 přes `drizzle-kit` → `@esbuild-kit`, umožní webu číst odpovědi vývojového serveru esbuild; `minimatch` přes `@typescript-eslint`, zahlcení). Nasazené aplikace se netýkají, `esbuild` z `drizzle-kit` při běhu `next dev` neběží. **Návrh:** `npm audit fix` bez `--force` (jen `minimatch`), `esbuild` nechat, dokud `drizzle-kit` nevydá verzi bez `@esbuild-kit` (oprava přes `--force` by měnila hlavní verzi `drizzle-kit`). Neprovedeno, čeká na OK.

## Čas (jen pro nás)

| Krok | Začátek | Konec | Poznámka |
|---|---|---|---|
| 1–2 | 21:43 | | |

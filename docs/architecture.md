# Architektura

Stav: 2026-11-10 · Zdroj zásad: [spec.md](spec.md), kapitola 11 · Kontroly: `npm run check:architecture` (pravidla A-\*), `npm run check:structure` (S-\*), `npm run lint` (S-4)

## Hlavní zásada: povolujeme, ne zakazujeme

Pravidla popisují, co je **povoleno**; vše ostatní je zakázané (seznam povoleného, ne seznam zakázaného). Nový soubor, složka, modul, import nebo knihovna proto vždy znamená vědomé rozhodnutí a úpravu pravidel, nikdy tichý průchod. Seznam zakázaného (heuristika) se použije jen tam, kde seznam povoleného zatím nejde vyjádřit, a je tak výslovně označen spolu s tím, co nechytí. (Tomáš, 2026-11-06)

## Tvar aplikace

Modulární monolit: jedna aplikace Next.js, uvnitř oddělené moduly se stejným tvarem. Next.js je jen vstupní vrstva, obchodní pravidla o něm nevědí.

```
src/
  app/                    Next.js: stránky, API, serverové akce; převádí kódy chyb na texty
  modules/<modul>/        viz Tvar modulu
  db/                     sdílené připojení k databázi a transakce (infrastruktura, žádné dotazy na tabulky)
  shared/                 jen result.ts (typ Result) a log.ts (technický log); nenačítá nic z aplikace (A-19)
  texts/cs.ts             všechny texty pro uživatele
migrations/               migrace databáze (Drizzle Kit); spouští scripts/db/migrate.mjs
```

Moduly (uzavřený seznam, S-2): `bookings` (rezervace včetně výpočtu volných termínů), `clients`, `services`, `settings` (rozvrh, blokace, parametry), `auth`, `audit`, `protection`. Nový modul = změna specifikace a seznamu v `scripts/check-structure.mjs`.

## Tvar modulu (uzavřený seznam souborů, S-3)

```
modules/<modul>/
  index.ts            jen přeposílá api.ts a contracts.ts (A-8)
  api.ts              veřejné operace; jediné, co volají stránky; začíná importem "server-only"
  contracts.ts        vstupy, výstupy a kódy chyb: Zod schémata a typy, bez logiky (A-9)
  domain/*.ts         čistá obchodní pravidla (A-4); testy domain/*.test.ts
  db/schema.ts        tabulky, které modul vlastní; nikdy se nevystavují ven
  db/repository.ts    dotazy jen na vlastní tabulky
```

Modul nemusí mít všechno (např. `services` nemá `domain/`), ale nic jiného mít nesmí. `protection` má od fáze 5 vlastní tabulky (použitá řešení ALTCHA, rezervace podle IP), plán fáze 5, T6.

## Jednotný výstup operací

Každá operace v `api.ts` vrací:

```ts
type Result<T, E extends string> = { ok: true; data: T } | { ok: false; error: E };
```

- Obchodní chyby (obsazený termín, limit, uzávěrka) se vracejí jako kód, nevyhazují se jako výjimky. Výjimka = neočekávaná technická chyba.
- Kódy chyb modulu jsou v jeho `contracts.ts` (např. `SLOT_TAKEN`). Každé pravidlo R-xx ze specifikace, které může selhat, má svůj kód.
- Texty ke kódům jsou jen v `src/texts/cs.ts`; převod kód → text dělá `app/`. Moduly texty nenačítají (A-10).
- Testy ověřují kód chyby, ne text.

Typ `Result` a pomocné funkce `ok()` a `fail()` jsou v `src/shared/result.ts` (rozhodnuto 2026-11-07, fáze 2). Smí je načíst `api.ts`, `domain/` (A-4) i `app/`. Kódy chyb modulu jsou v `contracts.ts` jako výčet typu, např. `type BookingError = "INVALID_INPUT" | "TIME_NOT_OFFERED"`.

## Technický log (spec L-2)

- Jediný vstup je `logError(event, operation, error?)` ze `src/shared/log.ts`. Ven jde jen pevný kód události, pevný název operace, kód chyby databáze (SQLSTATE, 5 znaků) a náhodné ID.
- Text chyby se nikdy nezapisuje: zpráva databáze může obsahovat parametry dotazu (jméno, telefon) nebo adresu databáze. Seznam povolených polí, ne mazání osobních údajů z libovolného textu (Codex, 2026-11-07).
- Kódy událostí a operací jsou uzavřené výčty v `log.ts`; nová událost = úprava výčtu.

## Průběh operace

1. Ověří vstup (Zod schéma z `contracts.ts`).
2. Otevře transakci.
3. Načte data přes vlastní `repository.ts`, cizí data jen přes `api.ts` jiného modulu.
4. Zavolá obchodní pravidla z `domain/` (data dostanou jako vstup; čas „teď“ také jako vstup).
5. Uloží změnu a **ve stejné transakci** zapíše auditní záznam: uloží se obojí, nebo nic.
6. Vrátí `Result`.

## Data a transakce

- Každá tabulka má jednoho vlastníka (modul, v jehož `db/schema.ts` je). Jiný modul k jejím datům přistupuje jen přes `api.ts` vlastníka.
- `src/db` obsahuje jen připojení, transakci a migrace, žádné dotazy na tabulky. Smí ho používat jen `db/` vrstvy modulů (A-7).
- Operace, která mění data více modulů (např. rezervace + audit), má jednoho vlastníka transakce (modul, který operaci nabízí).
- **Předání transakce (rozhodnuto 2026-11-07):** vlastník ji otevře přes svůj `db/repository.ts` (`withTransaction`, uvnitř `inTransaction` ze `src/db/transaction.ts`) a do `api.ts` jiného modulu předá neprůhledný typ `Tx`. Funkce, které `Tx` přijímají (např. `recordAudit(tx, …)`, `getActiveService(tx, …)`), jsou určené jen pro `api.ts` jiných modulů; `app/` žádné `Tx` nemá (A-2).
- `api.ts` smí ze `src/db` načíst jen typ `Tx`, a to jako `import type` (A-18): transakci předá dál, ale dotaz s ní nespustí. Na dotazy ji převádí jen `db/` vrstva funkcí `queries(tx)`.
- Cizí klíč mezi tabulkami dvou modulů (rezervace → služba) je ve vlastní SQL migraci, ne ve schématu Drizzle, aby `db/schema.ts` nenačítal cizí tabulku (A-3).
- Pravidla, která databáze neohlídá sama (mezery mezi masážemi, limit na telefon), se kontrolují uvnitř stejné transakce tak, aby neprošla ani dvě současná odeslání (spec R-01, R-06).
- **Operace přes rezervace a nastavení (rozhodnuto 2026-11-09, plán fáze 6, T5, otázka 76):** uložení blokace a rozvrhu potřebuje vypsat dotčené rezervace (spec R-14, M-10). Nabízí je proto `bookings` (`addBlock`, `removeBlock`, `saveSchedule`): otevře transakci, vezme zámek dostupnosti, najde dotčené rezervace a uloží přes funkce `settings` s předanou transakcí (`addBlock(tx, …)`, `removeBlock(tx, …)`, `replaceSchedule(tx, …)`), které kontrolují vstup, zapisují do tabulek `settings` a jejich audit. Směr závislosti zůstává `bookings → settings`; `settings` rezervace nikdy nečte (A-6). Formulář rozvrhu volá `bookings`, samostatné uložení rozvrhu v `settings` nezůstane, aby neobcházelo upozornění.
- **Auditní log a osobní údaje (rozhodnuto 2026-11-09, otázka 82):** záznamy rezervací nenesou jméno, telefon, adresu ani poznámku klienta, jen ID rezervace a neosobní údaje; změna osobního údaje jen jako název změněného pole. Výpis auditu (`app/`) si jména dohledá přes `bookings` podle ID záznamů na stránce; skládání dat dvou modulů pro zobrazení je úkol `app/`, ne modulu `audit` (A-3). Kontrola v databázi odmítne záznam `booking.*` s osobními údaji.
- **Kartotéka (rozhodnuto 2026-11-10, plán fáze 7, T1):** modul `clients` vlastní tabulky `clients` a `client_notes` a kolaci pro porovnání jmen (`CREATE COLLATION` ve vlastní migraci). Rezervace nese `client_id` (cizí klíč ve vlastní migraci, A-3). Klienta zakládá a přiřazuje `bookings` při potvrzení, ručním zápisu a přeřazení: ve své transakci pod zámkem dostupnosti volá `clients` funkcemi s předanou transakcí (`createClient(tx, …)`, `clientExists(tx, …)`). Směr závislosti je `bookings → clients`; `clients` rezervace nikdy nečte (A-6), poznámky proto na rezervaci neodkazují (otázka 90). Historii rezervací na kartě a filtr auditu podle klienta skládá `app/` z `clients`, `bookings` a `audit`.
- **Smazání klienta (rozhodnuto 2026-11-11, plán fáze 9, T3, T4):** `clients.deleteClient` zamkne kartu (`FOR UPDATE`), porovná otisk karty a poznámek, smaže poznámky a kartu a zapíše jeden `client.deleted` v jedné transakci. Že klient nemá rezervace, hlídá databáze (cizí klíč `bookings.client_id` bez `ON DELETE`, chyba 23503 → `CLIENT_HAS_BOOKINGS`); `clients` rezervace dál nečte. Operace, které na kartu odkazují nebo ji mění, kartu v transakci zamknou: `clientExists` (potvrzení, ruční zápis, přiřazení) a nová poznámka `FOR KEY SHARE`, úprava kontaktů `FOR UPDATE`, čtení karty `FOR KEY SHARE`; úprava a smazání poznámky zamykají jen poznámku, kterou smazání klienta zamyká také (`lockNotesOf`). Souběh se smazáním proto skončí `CLIENT_NOT_FOUND` nebo novou otázkou, ne technickou chybou; obě pořadí vynucuje test (`owner.test.ts`, Codex review fáze 9) (decisions.md, Ověřená fakta 2026-11-11).
- **Akce auditu** jsou uzavřený výčet v `audit/contracts.ts` a kontrola v databázi; nová akce = rozšíření výčtu, migrace a textu v `cs.ts` (test shodí akci bez textu, spec M-9/AK1).
- **Zámek dostupnosti (rozhodnuto 2026-11-07, plán fáze 4, T5):** každá změna, která mění, jaké časy jdou rezervovat (vytvoření rezervace, úprava, deaktivace a smazání služby, uložení rozvrhu a pravidel; od fáze 6 i potvrzení, zrušení, úprava, smazání a ruční zápis rezervace, blokace a hromadné zrušení, plán fáze 6, T1), si na začátku transakce vezme stejný zámek `lockAvailabilityWrites(tx)` ze `src/db/transaction.ts`. Je to infrastruktura (zámek, ne dotaz na tabulku), takže ho smí volat `db/repository.ts` každého modulu, aniž by moduly na sobě závisely (A-6). Pořadí v operaci: zámek → načtení → kontrola → změna a audit → konec transakce; izolace READ COMMITTED.

## Prohlížeč a server

- `api.ts` začíná `import "server-only"`: Next.js odmítne sestavení, pokud by se dostal do kódu pro prohlížeč.
- Do prohlížeče smí jen typy a schémata z `contracts.ts`.

## Vzhled (fáze 8, plán fáze 8, T1–T6)

- Jediný soubor se styly je `src/app/globals.css`: téma Tailwindu v `@theme` (barvy, písmo, velikosti, mezery; výchozí paleta vypnutá `--color-*: initial`) a základní vzhled prvků v `@layer base`. Další soubory CSS, CSS moduly ani styly v `style={…}` ne.
- Komponenty v `app/` používají jen třídy Tailwindu z tématu. Moduly (`src/modules`) o vzhledu nic nevědí.
- Žádné písmo se nestahuje z internetu (otázka 95).
- Tabulka, jejíž buňky mají `data-label`, je na telefonu (pod 40rem) jako karty; popisky jsou texty z `cs.ts`.
- Odkazy v `nav` mají vzhled tmavého tlačítka (`night`), pravidlo `nav a` v `globals.css`; zůstávají to odkazy `<Link>`.
- Vlastní stránka „nenalezeno“ je `src/app/not-found.tsx` (neznámá adresa i `notFound()`, stav 404, texty z `cs.ts`); `global-not-found` (pokusná funkce Next.js) ne.
- Stránka klienta má vlastní vzhled (N-5): v `globals.css` jen pod atributy `data-look="hero"` (pás s fotkou) a `data-look="client"` (`main` stránky klienta); atribut nastavuje jen `src/app/page.tsx`. Správa tyto styly nedostane (otázka 103).
- Fotky jsou v `src/app/photos/` (JPEG), načítá je komponenta `next/image` statickým importem, takže se servírují z adresy aplikace. Každá fotka má zdroj a licenci v decisions.md (N-5/AK2). Fotky z cizích adres (`remotePatterns`) ne.
- Kontrolu přístupnosti dělá `@axe-core/playwright` (vývojová závislost) v `tests/e2e/accessibility.spec.ts`; kontrast tokenů ověřuje `tests/architecture/theme-contrast.test.ts` (čte `globals.css`). Oba soubory odpovídají S-10 beze změny.

## Testy

- Testy obchodních pravidel leží v `domain/` vedle pravidel a nesmí potřebovat databázi ani Next.js: načítají jen `domain/` svého modulu a `vitest` (A-17).
- Test smí do vnitřku jen svého modulu; jiný modul používá přes jeho `index.ts`.
- Ostatní testy jsou v `tests/` (uzavřený seznam, S-10): `e2e/*.spec.ts` (Playwright), `integration/*.test.ts` (Vitest s databází) a jejich jediný společný pomocník `integration/support.ts` (náhodný telefon a vyřešená ALTCHA pro jednu rezervaci, A-21), `architecture/*.test.ts` a `architecture/cases.ts` (trvalý test pravidel). Nic jiného tam být nesmí; pomocné soubory, fixtures nebo snímky obrazovky Playwrightu znamenají vědomé rozšíření S-10.

## Pravidla a kontroly

| ID | Pravidlo | Kontrola |
|---|---|---|
| A-1 | `app/` smí do modulu jen přes `index.ts`. | dependency-cruiser |
| A-2 | `app/` nesahá do `src/db` ani na databázové knihovny. | dependency-cruiser |
| A-3 | Modul smí do jiného modulu jen přes jeho `index.ts`. | dependency-cruiser |
| A-4 | `domain/` smí načítat jen `domain/` téhož modulu a `src/shared/result.ts` (seznam povolených; knihovny se přidávají výslovně). | dependency-cruiser |
| A-5 | Moduly nezávisí na Next.js ani Reactu. | dependency-cruiser |
| A-6 | Žádné kruhové závislosti. | dependency-cruiser |
| A-7 | `src/db` a databázové knihovny smí jen `db/` vrstvy modulů (výjimka pro `api.ts` je A-18). Mimo `src/` smí databázi testy (`tests/`) a skripty (`scripts/`); `tests/integration/support.ts` ne (A-21). | dependency-cruiser |
| A-8 | `index.ts` přeposílá jen `api.ts` a `contracts.ts`. | dependency-cruiser |
| A-9 | `contracts.ts` smí načítat jen Zod. | dependency-cruiser |
| A-10 | Moduly nenačítají texty, vracejí kódy. | dependency-cruiser |
| A-11 | Každý import musí jít dohledat. | dependency-cruiser |
| A-12 | Kód v `src/` načítá jen `src/` a nainstalované balíčky (žádní prostředníci mimo `src/`). | dependency-cruiser |
| A-13 | Do `app/` smí jen `app/` (moduly si nesmí přes `app/` sáhnout pro Next.js). | dependency-cruiser |
| A-14 | `src/db` nenačítá moduly ani texty. | dependency-cruiser |
| A-15 | `src/texts` nenačítá nic. | dependency-cruiser |
| A-17 | Test v `domain/` načítá jen `domain/` svého modulu a `vitest`. | dependency-cruiser |
| A-16 | Jediná výjimka z A-2 a A-7: stránka stavu `app/api/health/route.ts` smí načíst `src/db/health.ts` a nic jiného z databáze. | dependency-cruiser |
| A-18 | `api.ts` smí ze `src/db` a databázových knihoven načíst jen `src/db/transaction.ts`, a to jen jako typ (`import type { Tx }`). | dependency-cruiser |
| A-19 | `src/shared` načítá jen `src/shared` a vestavěné moduly Node.js; jeho testy navíc `vitest`. | dependency-cruiser |
| A-20 | Platí pro `src/` (testy smí `altcha/lib` ke stavbě zadání, `shared-protection.test.ts` i k podvrženým; otázka 60). Knihovna `altcha`: serverovou část `altcha/lib` smí načíst jen `src/modules/protection/api.ts`, widget (`altcha`, `altcha/types/*`) jen klientská komponenta formuláře rezervace v `app/`. Nic jiného z balíčku nikde. Soubor widgetu je `src/app/altcha-widget.tsx` (vznikne v kroku 6 fáze 5). Aby dependency-cruiser viděl podcestu `altcha/lib`, čte pole `exports` v `package.json` balíčků (`enhancedResolveOptions`). | dependency-cruiser |
| A-21 | `tests/integration/support.ts` načítá jen vestavěné moduly Node.js a `altcha/lib`; načíst ho smí jen `tests/integration/*.test.ts` (ne `src/`, ne `e2e/`; Playwright má vlastního pomocníka). `check:architecture` proto prochází `src` i `tests` (otázka 60). | dependency-cruiser |
| S-1 | V `src/` jen složky `app`, `modules`, `db`, `texts`, `shared`; v `texts/` jen `cs.ts`; v `shared/` jen `result.ts`, `log.ts`, `log.test.ts`. | scripts/check-structure.mjs |
| S-2 | Jen moduly ze seznamu. | scripts/check-structure.mjs |
| S-3 | V modulu jen povolené soubory. | scripts/check-structure.mjs |
| S-4 | V modulech žádné `export *` ani dynamický `import()`. | ESLint |
| S-5 | `index.ts` obsahuje jen `export { … } from "./api"` nebo `"./contracts"`. | ESLint |
| S-6 | `contracts.ts` bez funkcí a tříd (jen schémata, konstanty, typy). | ESLint |
| S-7 | **Heuristika.** `domain/` nečte hodiny ani náhodu (`Date.now()`, `new Date()`, `Math.random()`) a nemá měnitelný stav na úrovni souboru. Nechytí jiné zdroje času a náhody (např. `performance.now()`, `crypto`). | ESLint |
| S-8 | **Heuristika.** V modulech žádné řetězce s českou diakritikou (texty patří do `src/texts/cs.ts`). Nechytí text bez diakritiky ani anglický. | ESLint |
| S-9 | `api.ts` obsahuje `import "server-only"`. **Heuristika:** `api.ts` a `db/repository.ts` nepřeposílají cizí soubory; nechytí funkci, která připojení vrátí jako hodnotu. | ESLint |
| S-10 | V `tests/` jen `e2e/*.spec.ts`, `integration/*.test.ts`, `integration/support.ts`, `architecture/*.test.ts` a `architecture/cases.ts`. | scripts/check-structure.mjs |
| S-11 | V modulech nejde pravidla vypnout komentářem (`eslint-disable` nemá účinek). | ESLint (`noInlineConfig`) |
| P-1 | Vercel nastavuje jen `vercel.json` (žádný `vercel.ts` apod.) a ten obsahuje jen `$schema` a `regions: ["fra1"]` (např. `public: true` by zveřejnilo zdrojový kód a záznamy sestavení). | scripts/check-public-config.mjs |
| P-2 | Next.js nastavuje jen `next.config.ts` (jiný `next.config.*` by měl přednost), jako prostý objekt, jen s povolenými volbami a s `poweredByHeader: false` (např. `productionBrowserSourceMaps` by zveřejnilo zdrojový kód). | scripts/check-public-config.mjs |
| P-3 | Proměnné prostředí čtou jen dva soubory: `src/db/client.ts`, a to jen `process.env.DATABASE_URL`, a od fáze 5 `src/modules/protection/api.ts`, a to jen `process.env.ALTCHA_HMAC_KEY`. Jinde v `src/` jsou slova `process`, `globalThis` a `global` zakázaná úplně (chytí běžné zápisy, server action i props). Žádné `NEXT_PUBLIC_` ani `import.meta.env`. **Heuristika:** textová kontrola nechytí záměrný trik (např. `eval`); to hlídá review. | scripts/check-public-config.mjs |
| P-4 | Nic, co web posílá ven, neobsahuje heslo k databázi ani adresu s přihlašovacími údaji; zdrojové mapy, `/_src` a `/_logs` nejsou veřejné. | `scripts/check-build-output.mjs` (sken celého sestavení v CI po buildu; hledá heslo z `DATABASE_URL` daného prostředí, tedy CI heslo, ne produkční) + Playwright `tests/e2e/public-exposure.spec.ts` (zvenku, lokálně, v CI a proti veřejné adrese). **Rozsah:** proti veřejné adrese test produkční heslo nezná, hledá jen vzory (adresa s přihlašovacími údaji, `neon.tech`, `sslmode`), a prochází jen úvodní stránku, `/api/health`, stránku 404 a skripty z úvodní stránky. Sestavení na Vercelu se neskenuje. |
| P-5 | `public/` (soubory pro každého, bez kontroly) obsahuje jen soubory ze seznamu; teď žádné. | scripts/check-public-config.mjs |
| K-1 | Žádné nepoužívané soubory, exporty a závislosti. | knip |

### Plán: nahradit heuristiky seznamy povoleného (fáze 2, s prvním modulem)

| Heuristika | Náhrada seznamem povoleného |
|---|---|
| S-8 (texty) a výjimky místo `Result` | Typová kontrola: každá operace v `api.ts` vrací `Result<data, kód>`, kde kódy jsou uzavřený výčet z `contracts.ts`. Modul pak nemá kam text vrátit. |
| S-9 (únik připojení) | Typová kontrola: `api.ts` smí vracet jen typy definované v `contracts.ts` (data, ne „schopnosti“). |
| S-7 (čas, náhoda) | Samostatné nastavení TypeScriptu pro `domain/` jen se základní knihovnou jazyka, bez API Node.js a prohlížeče (`performance`, `crypto`, `fetch`, časovače). Proveditelnost ověřit. S-7 zůstane pro `Date` a `Math`, které jsou součástí jazyka. |

Ověření pravidel: trvalý test `tests/architecture/` (součást `npm run check`, tedy i CI). Každý případ = povolená kostra + jedno záměrné porušení; test spustí stejné tři kontroly (dependency-cruiser, `check-structure`, ESLint) a ověří **přesnou** sadu pravidel, která spadla: chybějící pravidlo = kontrola zeslábla, pravidlo navíc = kontrola začala hlásit i to, co nemá. Počítají se jen chyby (pravidlo přepnuté na varování neblokuje, a test proto spadne) a ke každému pravidlu i soubor, kde spadlo. Pokrývá A-1 až A-21, S-1 až S-11, P-1 až P-3, P-5 a obchvaty B-1 až B-3, B-6 až B-10; B-4 a B-5 importy ani syntaxí zachytit nejdou (viz níže). Nové pravidlo = nový případ v `tests/architecture/cases.ts`. Původní ruční zkoušky z 2026-11-06 jsou v `docs/evidence/`. K-1 (knip) test nepokrývá, jeho zkouška je jen v `docs/evidence/`.

Pravidla bez automatické kontroly (hlídá je review na konci fáze):
- vlastnictví tabulek v SQL dotazech (obchvat B-4: repository modulu zapíše do cizí tabulky přes sdílené připojení),
- `domain/` dostává data, ne schopnosti – žádné funkce předané zvenku, které zapisují do databáze (obchvat B-5),
- veřejné operace vracejí `Result` a obchodní chyby nevyhazují jako výjimky (S-8 zachytí jen české texty, ne výjimku s anglickým textem),
- jeden vlastník transakce,
- testy jen do vlastního modulu,
- `api.ts` nevrací připojení k databázi ani jiné „schopnosti“ jako hodnotu funkce (S-9 hlídá jen přeposílání).

# Plán fáze 8: Vzhled a přístupnost

Plán se teprve píše (krok 1 noční práce). Požadavky fáze 8 ve spec.md: N-1 (mobile-first, správa na počítači i mobilu), N-2 (WCAG 2.x AA), N-3 (vzhled bez typického AI stylu, výběr z inspirací). Technika: Tailwind CSS s vlastním tématem (spec.md kap. 12, package.json `tailwindcss` ^4).

## Kde navázat (stav 2026-11-10, večer)

- Fáze 1–7 uzavřené a nasazené. Poslední push `123ba63` (uzavření fáze 7); CI v tu chvíli ještě běželo → ověřit jako první.
- Podklady pro vzhled: `docs/plany/plan-phase-7.md`, odrážka „Pro fázi 8“ (Tomášův nástřel `design.jpg` v kořeni repozitáře, ve skutečnosti AVIF; změřené barvy `#F3BE31`, `#EE9127`, `#EA2653`, `#D41874`; ověřené galerie). Tomáš: galerie chce projít spolu, výběr bez předem daného filtru („neber to, že je to jen pro seniory“).
- Otázky číslovat od 93.

## Noční práce (Tomáš 2026-11-10: „přes noc maximum možného bez mého klikání“)

Tomáš spí a nic neschvaluje (CLAUDE.md projektu, „Práce bez schvalování“). Pracuj samostatně po krocích, po každém kroku zelený `npm run check` a lokální commit. Stav po každém kroku zapiš sem do „Kde navázat“, ať jde navázat i po přerušení.

**Nedělej (ráno jako otázka nebo bod k rozhodnutí):** push, nic do Vercelu ani Neonu, nic ven (e-mail, sdílení, publikování), testy proti veřejné adrese, mazání cizích souborů, změna rozsahu mimo spec.md, uzavírání fáze. Když narazíš na skutečnou nejasnost, zapiš otázku sem a pokračuj tím, co na ní nezávisí. Po třech neúspěšných pokusech o stejnou chybu `BLOKOVÁNO: důvod` sem a jdi na další krok.

**Prostředí:** lokální PostgreSQL běží (služba `postgresql-x64-18`); když neběží, spustit ho jde jen jako správce → `BLOKOVÁNO` u kroků s databází, dělej ty bez ní (plán, téma, unit testy). Nepoužívat `node -e` ani node skripty ze scratchpadu (vyžadují potvrzení). Při knihovnách nejdřív Context7 a `npm view <balík> version`; nová knihovna nebo soubor = nejdřív zapsat do `docs/architecture.md`.

Kroky (pořadí podle priority):

1. **Kontrola nasazení `123ba63`:** `gh run list --branch main --limit 1`, `curl` na `/api/health`. Výsledek zapsat.
2. **Plán fáze 8** (tento soubor): výchozí stav ověřený v kódu (jak dnes vypadají styly, `globals.css`, Tailwind v4 nastavení), návrh kritérií N-1/AK…, N-2/AK…, N-3/AK… (jen jako návrh v plánu, do spec.md až po Tomášově OK), technická rozhodnutí, kroky, rizika, otázky od 93. Diagram podle skillu `diagram-planu` (`plan-phase-8.html`).
3. **Ověřit dokumentaci:** Tailwind v4 (téma přes `@theme`, Context7), Next.js 16 (`node_modules/next/dist/docs/`, styly), nástroj na automatickou kontrolu přístupnosti v Playwrightu (`@axe-core/playwright`: Context7, `npm view`, stabilní verze). Fakta do `docs/decisions.md`.
4. **Měřené podklady:** kontrast barev z nástřelu proti bílé a tmavé (výpočet podle WCAG jako unit test, ne odhad), návrh dvojic text/pozadí, které projdou 4,5:1 (běžný text) a 3:1 (velký text, ovládací prvky). Snímky současných stránek (Playwright, lokálně) do scratchpadu jako „před“.
5. **Test přístupnosti dnešního stavu:** axe na všech stránkách lokálně (klient i správa), seznam porušení. Neopravovat dřív, než je zapsaný.
6. **Téma a vzhled podle nástřelu** (vratné, Tomáš ráno posoudí): barvy, písmo, mezery jako tokeny Tailwind, mobile-first, stránky klienta pak správa. Žádná změna textů mimo `src/texts/cs.ts`, žádná změna chování; všechny dosavadní testy musí projít beze změny očekávání.
7. **Testy fáze 8:** axe bez porušení na všech stránkách, ovládání klávesnicí (rezervace celá z klávesnice), viditelný fokus, mobilní šířka 360 px bez vodorovného posuvníku, informace ne jen barvou.
8. **Ráno pro Tomáše:** snímky „před“ a „po“ (mobil i počítač) jako jedna HTML stránka ve scratchpadu, shrnutí v „Kde navázat“, otázky od 93.

## Otázky pro Tomáše

(zatím žádné)

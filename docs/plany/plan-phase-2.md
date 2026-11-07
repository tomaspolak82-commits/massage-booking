# Plán fáze 2: Chodící kostra

Stav: návrh k odsouhlasení · 2026-11-07 · Diagram: [plan-phase-2.html](plan-phase-2.html) · Specifikace: [../spec.md](../spec.md), kapitola 14

## Kde navázat (stav 2026-11-07)

- Fáze 1 uzavřena (Tomáš 2026-11-07, „Uzavřené fáze: 1.“).
- Tento plán čeká na Tomášova rozhodnutí 25–33 (níže) a na schválení kritérií. Do té doby se nepíše kód.

## Cíl

Tenká, ale celá cesta: klient vybere jedinou službu a čas, rezervace se uloží, majitelka se přihlásí, uvidí seznam a rezervaci potvrdí, obě změny jsou v auditním logu, všechno běží na internetu. Bez pravidel dostupnosti (fáze 3), bez kontroly obsazenosti a bez vzhledu (fáze 8). Smysl: první modul ověří tvar architektury (Result, transakce přes moduly, audit) dřív, než přijdou složitá pravidla.

## Požadavky fáze 2 (sloupec Fáze ve spec.md)

R-19 patička, F-1 výběr služby, F-6 potvrzení na obrazovce, M-2/AK1 seznam rezervací, M-3/AK1 potvrzení, L-1 auditní log, L-2 technický log, Z-1 přihlášení, Z-2 ověření přihlášení na serveru, Z-3 ochrana formulářů, N-4 jen čeština.

## Návrh kritérií (do spec.md až po Tomášově OK)

| ID | Kritérium | Fáze |
|---|---|---|
| F-1/AK1 | Úvodní stránka ukáže aktivní službu: název, popis, délku a cenu. | 2 |
| F-6/AK1 | Po odeslání se rezervace uloží ve stavu `čeká na potvrzení`. | 2 |
| F-6/AK2 | Obrazovka potvrzení ukáže shrnutí (služba, den, čas, jméno, telefon), větu „Rezervace čeká na potvrzení, ozveme se vám telefonicky“ a kontaktní telefon pro zrušení. | 2 |
| L-1/AK1 | Vytvoření rezervace zapíše auditní záznam (kdo, kdy, co) ve stejné transakci. | 2 |
| L-1/AK2 | Potvrzení zapíše záznam se stavem před a po („čeká na potvrzení → potvrzená“) a s tím, že to byla majitelka. | 2 |
| L-1/AK3 | Když se změna neuloží, auditní záznam nevznikne; když selže zápis auditu, neuloží se ani změna. | 2 |
| L-2/AK1 | Neočekávaná chyba při ukládání se zapíše do technického logu bez jména a telefonu klienta. | 2 |
| Z-1/AK1 | Heslo je v databázi jen jako otisk se solí; stejné heslo dá pokaždé jiný otisk. | 2 |
| Z-1/AK2 | Špatné heslo neprojde. | 2 |
| Z-1/AK3 | Po 5 neúspěšných pokusech během 15 minut se přihlášení na 15 minut zablokuje, i pro správné heslo. | 2 |
| Z-1/AK4 | Cookie přihlášení je HttpOnly, Secure a SameSite=Lax; v databázi je jen otisk jejího obsahu. | 2 |
| Z-1/AK5 | Přihlášení vyprší po 12 hodinách; po odhlášení přestane platit hned. | 2 |
| Z-2/AK1 | Operace správy (seznam, potvrzení) bez platného přihlášení vrátí chybu a nic nezmění; ověřuje server, ne skryté tlačítko. | 2 |
| Z-3/AK1 | Odeslání formuláře z cizího webu (hlavička Origin jiné domény) server odmítne. | 2 |

Další kritéria L-1 (služby, rozvrh, blokace, klienti, poznámky) přibudou ve fázích, kdy tyto funkce vzniknou, s jejich číslem fáze.

## Rozhodnutí pro Tomáše

25. **Otisk hesla:** návrh scrypt vestavěný v Node.js (žádná nová knihovna, OWASP ho uvádí jako přijatelný; parametry ověřím v OWASP před psaním kódu). Alternativa argon2: první volba OWASP, ale knihovna s nativním kódem (překlad pro Windows i Vercel).
26. **Přihlášení (session):** návrh vlastní, uložená v databázi: náhodný token v cookie, v databázi jen jeho otisk, platnost 12 h, odhlášení. Jeden účet, žádná registrace, takže knihovna typu Auth.js by přinesla víc kódu, než ušetří. Čísla 5 pokusů / 15 minut / 12 hodin jsou návrh.
27. **Formuláře:** serverové akce Next.js. Next.js sám porovná hlavičku Origin s adresou webu a cizí odmítne (ověřeno v dokumentaci a zdrojovém kódu Next.js přes Context7). Požadavek úplně bez Origin ale pustí s varováním; přihlašovací cookie SameSite=Lax ho stejně neprovází z cizího webu. Návrh: spolehnout se na to a ověřit testem Z-3/AK1.
28. **Výběr času ve fázi 2:** návrh: zítřek až +14 dní, časy po 30 minutách 9:00–16:30, bez kontroly obsazenosti (to je R-01 ve fázi 3, která tento výběr nahradí). Na nasazené ukázce tak jdou dvě rezervace na stejný čas; data jsou vymyšlená.
29. **Jediná služba:** vložit migrací (vymyšlený název, popis, 60 min, cena). Úpravy služeb jsou až fáze 4 (M-7).
30. **Omezený databázový účet** (rozhodnuto 2026-11-06 jako povinný pro fázi 2): připravím SQL, Tomáš ho spustí v Neon SQL Editoru. Vznikne nový tajný údaj: heslo účtu `massage_app`, uložené jen ve Vercelu (Secret) a v Neonu. Při úniku: kdo ho má, čte a mění data rezervací, ale nemůže měnit tabulky ani jiné účty. Řešení úniku: v Neonu změnit heslo a přepsat proměnnou ve Vercelu. Do té doby aplikace běží pod hlavním účtem.
31. **Migrace na Neonu:** návrh: spouští Tomáš ze svého počítače jedním příkazem, s hlavním účtem přímým spojením (bez pooleru, rozhodnuto 2026-11-06) zadaným jen pro ten příkaz. Heslo hlavního účtu tak nebude v GitHubu. Alternativa: migrace v GitHub Actions (nový tajný údaj v GitHubu, automatické).
32. **Heslo majitelky:** skript `npm run owner:set-password`, který Tomáš spustí proti Neonu. Heslo píše do skrytého vstupu v terminálu, uloží se jen otisk. Heslo do chatu nikdy.
33. **Playwright s prohlížečem:** první testy obrazovky (cesta klienta, přihlášení, potvrzení). Instalace Chromia lokálně i v CI (v CI asi o minutu delší běh, odhad). Testy, které zapisují, běží jen proti lokálnímu serveru s testovací databází (R-20); proti veřejné adrese jen čtou.

## Hotovo, když (kontroluje skript, ne dojem)

1. `npm run check` zelený lokálně i v CI, včetně matice s uzavřenou fází 1.
2. `npm run check:requirements -- --phase 2` projde: každý požadavek a kritérium fáze 2 má procházející test.
3. Playwright projde celou cestu (klient → uložení → přihlášení → potvrzení → audit) proti lokálnímu serveru v CI.
4. Na veřejné adrese projdou testy jen pro čtení (služba, patička, správa bez přihlášení nic neukáže) a Tomáš ručně udělá jednu rezervaci a potvrdí ji.
5. Aplikace na Vercelu se připojuje omezeným účtem (ověří SQL dotaz na práva účtu).
6. Nová pravidla architektury (Result, předání transakce, technický log) jsou v architecture.md a v trvalém testu.
7. Codex review bez otevřeného nálezu vysoké závažnosti.
8. Tomášovo OK.

## Kroky

| # | Krok | Typ | Co se děje | Hotovo, když |
|---|---|---|---|---|
| 1 | Rozhodnutí a kritéria | čeká na Tomáše | Odpovědi 25–33, kritéria do spec.md. | Zapsáno ve spec.md a decisions.md |
| 2 | Dokumentace | ověření | Context7: serverové akce, cookies, Drizzle transakce a migrace; OWASP parametry scrypt; nejnovější verze, pokud přibude knihovna. | Fakta v decisions.md |
| 3 | Společné základy | moje práce | Typ `Result`, předání transakce mezi moduly, technický log bez osobních údajů. Doplnit architecture.md, pravidla a trvalý test. | Trvalý test chytí porušení |
| 4 | Modul služeb | moje práce | Tabulka, migrace s jednou službou, `listActive`. | Test F-1/AK1 |
| 5 | Modul auditu | moje práce | Tabulka (datum, typ, kdo, co, před, po), zápis v cizí transakci. | Testy L-1/AK1–3 |
| 6 | Modul rezervací | moje práce | Vytvoření (jméno, telefon, služba, čas z pevné mřížky), potvrzení, seznam. Zod na vstupu. | Testy F-6/AK1, M-2/AK1, M-3/AK1 (bez obrazovky) |
| 7 | Modul přihlášení | moje práce | Otisk hesla, session v databázi, limit pokusů, odhlášení, skript pro heslo majitelky. | Testy Z-1/AK1–5, Z-2/AK1 |
| 8 | Obrazovky | moje práce | Klient: služba → čas → jméno a telefon → potvrzení. Správa: přihlášení, seznam, Potvrdit. Patička, texty v cs.ts, `lang="cs"`. Bez vzhledu. | Build projde |
| 9 | Testy obrazovek | ověření | Playwright s Chromiem: celá cesta lokálně a v CI; Z-3/AK1; veřejné testy jen čtou. | `--phase 2` projde |
| 10 | Databáze na internetu | čeká na Tomáše | Migrace na Neon, omezený účet, přepsání `DATABASE_URL`, heslo majitelky. Číslované kroky, hesla nikdy do chatu. | `/api/health` ok s novým účtem |
| 11 | Ověření na internetu | ověření | Playwright jen pro čtení proti veřejné adrese; Tomáš zkusí rezervaci a potvrzení. | Test projde, Tomáš potvrdí |
| 12 | Review Codexem | ověření | Nadbytečný kód, odchylky od specifikace, bezpečnost přihlášení. | Žádný otevřený nález vysoké závažnosti |
| 13 | Schválení fáze | čeká na Tomáše | Shrnutí, důkazy, `--phase 2`. | Tomášovo OK, „Uzavřené fáze: 1, 2.“ |

## Commity

Lokální commit po každém kroku 3–9 se zelenou kontrolou. Push na Tomášovo „push“ po krocích 3–7 (bez obrazovek) a po krocích 8–9; krok 10 až po pushi, který nese migrace.

## Rizika

- Přihlášení je vlastní kód: chyba tady je bezpečnostní. Proto kritéria Z-1 jako hranice a Codex review zaměřené na přihlášení.
- Předání transakce mezi moduly může narušit pravidlo „modul jen přes api.ts“. Rozhodnu ho v kroku 3 a zapíšu do architecture.md dřív, než ho použije druhý modul.
- Neon Free uspává databázi po 5 minutách: první požadavek po pauze je pomalejší, testy proti veřejné adrese s tím musí počítat (limit čekání).
- Mřížka času ve fázi 2 je dočasná; fáze 3 ji nahradí, ne obalí.

## Čas (jen pro nás)

| Krok | Začátek | Konec | Poznámka |
|---|---|---|---|
| | | | |

# Specifikace: rezervační systém pro masáže

Stav: návrh k odsouhlasení · Vytvořeno: 2026-11-06 · Autor zadání: Tomáš, sepsal Claude

## 1. Účel a cíle

Rezervační systém pro jednu masérku (Káťa). Služby hlavně pro seniory a rodiny, které o ně pečují. Masáž probíhá u masérky, nebo u klienta doma.

Cíle projektu:
1. Aplikace, která má hlavu a patu z pohledu architektury: oddělené moduly, které jde měnit nezávisle.
2. Nasazení na internet včetně databáze.
3. Testy (unit, API, E2E) a experiment s vloženými chybami (defect seeding).
4. Ukázka do portfolia (zatím soukromý repozitář).

Data jsou jen vymyšlená. Ostrý provoz se skutečnými lidmi vyžaduje vyřešit body v kapitole 15.

## 2. Rozsah

**Verze 1:** volné termíny, rezervace klientem bez registrace, potvrzování, přehled a správa pro majitelku, ruční zápis, blokování časů, kartotéka klientů se soukromými poznámkami, číselník služeb, rozvrh a nastavení v aplikaci, auditní log, technický log, ochrana proti robotům, nasazení na internet.

**Mimo rozsah (možná rozšíření později):**
- modul Oznámení: e-mail a SMS (potvrzení, změna, odkaz na zrušení); s ním přibude nepovinný e-mail klienta a souhlas GDPR
- opakované rezervace (zakládá majitelka)
- registrace a účty klientů
- platby
- více provozoven nebo masérek
- automatické blokování státních svátků (nebude ani později, rozhodnuto)

Pro rozšíření se nic nepřipravuje dopředu (žádná prázdná pole, tabulky ani moduly). Připravenost znamená čisté hranice modulů a události (kapitola 11).

## 3. Role

| Role | Přihlášení | Co smí |
|---|---|---|
| Klient | ne | vidí volné časy, vytvoří rezervaci |
| Majitelka | ano (jediný účet, heslo nastavené příkazem na serveru) | vše ve správě |

## 4. Pojmy

- **Služba:** položka číselníku: název, popis, délka (min), cena (jen informace), aktivní ano/ne.
- **Místo:** „u nás“ nebo „u klienta“. Určuje pauzu a povinnost adresy.
- **Rozvrh:** pracovní doba pro každý den v týdnu (může být zavřeno).
- **Blokace:** časový úsek nebo celý den, kdy majitelka nepracuje (dovolená, lékař).
- **Rezervace:** termín služby pro klienta. Stavy: `čeká na potvrzení`, `potvrzená`, `zrušená` (s údajem, kdo zrušil).
- **Obsazený čas:** úsek, kdy nelze vytvořit rezervaci (viz R-01).
- **Klient (kartotéka):** osoba s kontakty, historií rezervací a soukromými poznámkami majitelky. Nepozná se podle telefonu, rezervaci ke klientovi přiřazuje majitelka.

## 5. Pravidla

Každé pravidlo má číslo. Testy se na čísla odkazují.

| ID | Pravidlo |
|---|---|
| R-01 | Obsazený čas tvoří rezervace ve stavu `čeká na potvrzení` i `potvrzená` a blokace. Zrušená rezervace termín uvolní. Rezervace a blokace se nesmí překrývat; překryv hlídá i databáze, ne jen aplikace. Mezery mezi masážemi viz R-02 (hlídá aplikace v rámci jedné transakce, aby nepropustila ani dvě současná odeslání). |
| R-02 | Mezi dvěma po sobě jdoucími masážemi musí být mezera. Když je aspoň jedna z nich u klienta, mezera je aspoň „pauza na přesun“ (nastavitelná 0–60 min, výchozí 30). Když jsou obě u nás, mezera je aspoň „pauza u nás“ (výchozí 0). Před první a po poslední masáži dne se mezera nevyžaduje. |
| R-03 | Masáž může začínat jen v časech podle intervalu začátků (výchozí 30 min: 9:00, 9:30, 10:00…). |
| R-04 | Celá služba musí ležet v pracovní době daného dne. |
| R-05 | Klient rezervuje nejpozději den předem do 18:00 (hodina nastavitelná) a nejdál 90 dní dopředu (nastavitelné). |
| R-06 | Na jeden telefon smí být přes web nejvýš 2 budoucí rezervace ve stavu `čeká` nebo `potvrzená` (nastavitelné). Platí i při dvou současných odesláních. |
| R-07 | Majitelka smí při ručním zápisu porušit R-03 až R-06; aplikace ji upozorní. R-01 (překryv) porušit nesmí. |
| R-08 | Telefon jen český, kontrolovaný formát. U chyby hláška s kontaktem na majitelku. |
| R-09 | Adresa je povinná jen u místa „u klienta“. Jméno a telefon vždy, poznámka nepovinně. |
| R-10 | Klient přes web nic neruší ani nemění. Zrušení po telefonu nebo SMS majitelce, provede ho majitelka. |
| R-11 | Hláška „Rezervace přijata“ se ukáže, až když databáze potvrdí uložení. Při chybě srozumitelná hláška a kontakt. Opakované odeslání (dvojklik, opakování po výpadku) nevytvoří druhou rezervaci. |
| R-12 | Klientská část nikdy nedostane údaje o cizích rezervacích ani blokacích, ani skryté v kódu stránky. Dostane jen volné časy. Den bez volného času zobrazí jen „V tento den není volný termín“, bez důvodu a bez údajů. |
| R-13 | Rezervace si při vzniku uloží název, délku a cenu služby. Pozdější změna služby nebo rozvrhu existující rezervace nemění. |
| R-14 | (Jen správa.) Blokace přes existující rezervace: aplikace upozorní majitelku a vypíše dotčené rezervace (jméno, čas, telefon). Nic sama neruší. |
| R-15 | Službu nelze smazat, jen deaktivovat. Neaktivní služba se klientům nenabízí. |
| R-16 | Časy se ukládají v jednotném světovém čase (UTC) a zobrazují v čase Europe/Prague. Přechod na letní a zimní čas nesmí posunout žádnou rezervaci. |
| R-17 | Nepotvrzená rezervace se nikdy neruší automaticky. |
| R-18 | Ochrana proti robotům: ALTCHA (bez externí služby) a omezení počtu odeslání na serveru. Senior nesmí řešit žádnou hádanku. |
| R-19 | Patička každé stránky: „Ukázkový projekt – rezervace nejsou skutečné.“ |
| R-20 | Testy nikdy nezapisují do databáze nasazené ukázky. Testy proti veřejné adrese jen čtou. |

## 6. Klientská část

1. Výběr služby (název, popis, délka, cena).
2. Výběr místa (u nás / u klienta).
3. Výběr dne. Zobrazí se jen volné časy jako velká tlačítka; obsazené se nezobrazují.
4. Formulář: jméno, telefon, adresa (jen u klienta), poznámka (třeba „budou dvě osoby“).
5. Odeslání. Ověření ALTCHA proběhne samo („Ověřujeme…“).
6. Potvrzení na obrazovce: shrnutí, „Rezervace čeká na potvrzení, ozveme se vám telefonicky“, kontakt pro zrušení.

## 7. Správa (majitelka)

- Lišta nad rozvrhem: čekající rezervace s tlačítkem **Potvrdit** přímo v liště. Nepřehlédnutelná.
- Denní a týdenní přehled. Stavy barevně a vždy s textem.
- Detail rezervace: potvrdit, zrušit, upravit (úprava se zapíše do auditního logu).
- Ruční zápis rezervace (R-07).
- Blokování hodin a celých dnů (R-14).
- Kartotéka: seznam klientů, karta s kontakty, historie rezervací, soukromé poznámky k masážím (co se masírovalo, na co si dát pozor). Při potvrzení přiřadí rezervaci k existujícímu klientovi, nebo založí nového.
- Číselník služeb: přidat, upravit, deaktivovat.
- Rozvrh a nastavení (kapitola 8).
- Auditní log: čitelný výpis změn.

## 8. Nastavení (data, ne kód)

| Nastavení | Výchozí |
|---|---|
| Týdenní rozvrh | Po–Pá 9:00–17:00 |
| Interval začátků (v jakých časech smí masáž začít; nesouvisí s délkou masáže) | 30 min |
| Pauza u nás / pauza na přesun (R-02) | 0 / 30 min (rozsah 0–60) |
| Uzávěrka (nejpozději kdy lze rezervovat) | den předem 18:00 |
| Nejzazší termín (jak daleko do budoucnosti lze rezervovat) | 90 dní ode dneška |
| Limit rezervací na telefon | 2 |
| Kontaktní telefon pro klienty | (vymyšlený) |

Každá změna nastavení se zapíše do auditního logu.

## 9. Logy

- **Auditní log** (pro majitelku): kdo, kdy, co, stav před a po, česky a srozumitelně („Změněna pracovní doba ve středu: 9–17 → 10–18“). Zaznamenává rezervace, klienty, služby, rozvrh, blokace a nastavení. Zápis vzniká až po úspěšném uložení. Obsah soukromých poznámek nekopíruje, jen „poznámka změněna“.
- **Technický log** (pro správce): chyby a pády serveru, bez osobních údajů.
- **Uložení:** auditní log je tabulka v databázi s indexem podle data a typu záznamu, ne soubor. Prohlíží se po stránkách s filtrem (období, typ, rezervace, klient); nikdy se nenačítá celý. Stejně se v něm hledá i s AI: dotazem na období a typ. Technický log ukládá hosting s dobou uchování (např. 30 dní, ověří se u zvoleného hostingu).

## 10. Bezpečnost a ochrana dat

- Přihlášení majitelky: heslo uložené jen jako otisk (hash), zabezpečená session, omezení pokusů.
- Každá operace správy ověřuje přihlášení na serveru.
- Ochrana formulářů proti podvrženým požadavkům z cizích webů.
- R-12: klient nedostane cizí údaje.
- Žádné hesla ani klíče v repozitáři.

## 11. Architektura

**Modulární monolit:** jedna aplikace, uvnitř oddělené moduly.

| Modul | Odpovědnost |
|---|---|
| Rezervace | vytvoření, potvrzení, úprava, zrušení, pravidla R-01 až R-17; výpočet volných časů je čisté pravidlo uvnitř modulu (dříve samostatný modul Dostupnost – sloučeno 2026-11-06 kvůli kruhové závislosti) |
| Klienti | kartotéka a soukromé poznámky |
| Služby | číselník služeb |
| Nastavení | rozvrh, blokace, parametry |
| Přihlášení | účet majitelky, session |
| Audit | auditní log; poslouchá události ostatních modulů |
| Ochrana | ALTCHA, omezení počtu odeslání |

Zásady:
1. Obchodní pravidla jsou v čistém TypeScriptu bez závislosti na Next.js a na databázi. Musí jít spustit a otestovat samostatně.
2. Next.js je jen vstupní vrstva: stránky a API předávají požadavky modulům.
3. Modul sahá na jiný modul jen přes jeho veřejné rozhraní, ne do jeho vnitřních souborů.
4. Do databáze sahá každý modul jen svou vrstvou a jen do svých tabulek.
5. Auditní záznam se zapisuje ve stejné transakci jako změna: uloží se obojí, nebo nic (rozhodnuto 2026-11-06, Codex review). Budoucí modul Oznámení se napojí přes záznam události uložený ve stejné transakci; mechanismus se navrhne až s ním.
6. Všechny texty, které uživatel vidí (nadpisy, popisky jako „U nás“ / „U klienta“, hlášky), jsou v jednom textovém souboru. Změna textu nebo překlad znamená upravit jen tento soubor, ne kód. Kód pracuje s vnitřními názvy (např. `studio`, `client_home`), které se při změně textu nemění. Texty nejsou finální.
7. Žádný kód dopředu pro budoucí funkce.

## 12. Technologie

Rozhodnuto: TypeScript (strict), Next.js, Tailwind CSS (vlastní téma: barvy, písma, mezery; žádný výchozí vzhled), PostgreSQL, Drizzle ORM, Zod, Vitest, Playwright, GitHub Actions, ALTCHA. Hosting: Vercel Hobby (aplikace) + Neon Free (databáze, Frankfurt). Podrobnosti a ověřená fakta v [decisions.md](decisions.md).

## 13. Nefunkční požadavky

- Mobile-first pro klienty; správa použitelná na počítači i mobilu.
- Přístupnost WCAG 2.x úroveň AA: velké písmo, kontrast, ovládání klávesnicí, popisky polí, srozumitelné chybové hlášky, informace nikdy jen barvou.
- Vzhled bez typického AI stylu; výběr z 5 inspirací (skill `bez-ai-stylu`).
- Jen čeština.

## 14. Kvalita a postup

- **Kontrolní skript v CI** při každém nahrání: pravidla architektury (zásady 1–4 v kapitole 11), testy, nepoužívaný kód.
- **Fáze** mají podmínky „hotovo, když…“ zapsané jako automatické kontroly. Fáze je hotová, když skript svítí zeleně a Tomáš dá OK.
- **Review na konci fáze:** nezávislý názor Codexu na nadbytečný kód a odchylky od specifikace.
- **Co není ve specifikaci, nedělá se.** Změna rozsahu = úprava specifikace s Tomášovým OK.
- Skutečný čas fází se zapisuje jen pro nás.

Fáze (podrobný plán a diagram později):
1. Příprava: repozitář, kostra projektu, CI, kontrolní skript, výběr hostingu.
2. Chodící kostra: jedna služba → rezervace → uložení → majitelka vidí a potvrdí → auditní log → jeden test → nasazeno na internetu.
3. Dostupnost a rozvrh (R-01 až R-05, R-16).
4. Služby a nastavení v aplikaci.
5. Rezervace úplně (R-06, R-08 až R-13, R-18).
6. Správa: přehled, lišta potvrzení, ruční zápis, blokace (R-07, R-14, R-17).
7. Kartotéka a poznámky.
8. Vzhled a přístupnost.
9. Závěrečné review.

Potom: testovací strategie, testy a experiment s vloženými chybami (samostatný plán).

## 15. Rozhodnout před ostrým provozem

1. Doba uchování osobních údajů a mazání (GDPR).
2. Zdravotní údaje v poznámkách (zvláštní kategorie podle GDPR): zabezpečení, přístup, právní základ.
3. Zásady ochrany osobních údajů pro web.
4. Zálohy databáze a jejich obnova (Neon Free drží historii jen 6 hodin; potřeba pravidelný automatický export).
5. Hosting: Vercel Hobby zakazuje komerční použití; při skutečných rezervacích placený tarif nebo jiný hosting.
6. Technický log: Vercel Hobby drží logy 1 hodinu; pro ostrý provoz je potřeba jejich ukládání jinde.

## 16. Otevřené otázky

- Žádné.

## 17. Rozhodnutí

| Datum | Rozhodnutí |
|---|---|
| 2026-11-06 | Klient bez registrace, přihlašuje se jen majitelka. |
| 2026-11-06 | Čekající rezervace obsazuje termín; potvrzení telefonem od majitelky. |
| 2026-11-06 | E-maily a SMS až v modulu Oznámení; nic se nepřipravuje dopředu. |
| 2026-11-06 | ALTCHA místo CAPTCHA s hádankami; Cloudflare Turnstile jako záloha. |
| 2026-11-06 | Next.js a Tailwind kvůli uplatnění na trhu práce; obchodní pravidla nezávislá na frameworku. |
| 2026-11-06 | Chodící kostra nasazená na internet jako první fáze. |
| 2026-11-06 | Pauza na přesun platí mezi dvěma masážemi, když je aspoň jedna u klienta; volný čas před masáží nevadí (R-02). |
| 2026-11-06 | Texty v jednom souboru, upravují je vývojáři (ne majitelka v aplikaci). |

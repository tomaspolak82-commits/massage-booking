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
- **Rezervace:** termín služby pro klienta. Stavy: `čeká na potvrzení`, `potvrzená`, `zrušená` (s údajem, kdo zrušil: klient, nebo majitelka; ruší vždy majitelka, buď na přání klienta, nebo sama). Původ: přes web, nebo zapsaná majitelkou.
- **Obsazený čas:** úsek, kdy nelze vytvořit rezervaci (viz R-01).
- **Klient (kartotéka):** osoba s kontakty, historií rezervací a soukromými poznámkami majitelky. Nepozná se podle telefonu, rezervaci ke klientovi přiřazuje majitelka.

## 5. Pravidla

Každé pravidlo má číslo. Testy se na čísla odkazují.

**Čísla a testy (platí pro všechny tabulky požadavků v této specifikaci):**
- Předpony: R- pravidla (kap. 5), F- klientská část (kap. 6), M- správa (kap. 7), L- logy (kap. 9), Z- zabezpečení (kap. 10), N- nefunkční požadavky (kap. 13).
- Akceptační kritérium (AK) je řádek s číslem `R-05/AK2` hned pod svým požadavkem. Popisuje jeden ověřitelný případ, hlavně hranice. Kritéria se doplňují nejpozději na začátku fáze, do které požadavek patří.
- Sloupec **Fáze** říká, ve které fázi (kap. 14) musí mít požadavek test. Je jediným zdrojem tohoto přiřazení. Kritérium patří do fáze ve svém vlastním řádku (např. kritérium o změně nastavení až do fáze 4).
- Test odkazuje číslem na začátku svého názvu: `test("R-05/AK2 rejects a booking for tomorrow sent at 18:00", …)`. Jeden test smí uvést víc čísel. Požadavek s kritérii je pokrytý, až když má test každé jeho kritérium.
- Matici požadavků vypisuje a hlídá `npm run check:requirements` (součást `npm run check`).

| ID | Pravidlo | Fáze |
|---|---|---|
| R-01 | Obsazený čas tvoří rezervace ve stavu `čeká na potvrzení` i `potvrzená` a blokace. Zrušená rezervace termín uvolní. Nová rezervace se nesmí překrýt s jinou rezervací ani s blokací. Překryv dvou rezervací hlídá i databáze, ne jen aplikace. Blokace smí ležet přes existující rezervace (R-14). Mezery mezi masážemi viz R-02 (hlídá aplikace v rámci jedné transakce, aby nepropustila ani dvě současná odeslání). | 3 |
| R-01/AK1 | Rezervace ve stavu `čeká na potvrzení` obsadí svůj čas: jinému klientovi se nenabídne a odeslání na něj neprojde. | 3 |
| R-01/AK2 | Potvrzená rezervace obsadí čas stejně jako čekající. | 3 |
| R-01/AK3 | Blokace obsadí čas: na blokovaný čas se rezervace nenabídne a odeslání na něj neprojde. | 3 |
| R-01/AK4 | Po zrušení rezervace se její čas znovu nabízí. | 3 |
| R-01/AK5 | Rezervace končící v 10:00 a další začínající v 10:00 se nepřekrývají (při pauze 0 projdou obě); překryv o 1 minutu neprojde. | 3 |
| R-01/AK6 | Překrývající se zápis dvou rezervací odmítne i databáze, když ho aplikace nezastaví (zápis obcházející aplikační kontrolu skončí chybou). | 3 |
| R-01/AK7 | Dvě současná odeslání na stejný čas: uloží se právě jedno. | 3 |
| R-01/AK8 | Dvě současná odeslání na sousední časy, které spolu porušují mezeru R-02: uloží se právě jedno. | 3 |
| R-01/AK9 | Zrušená rezervace neobsazuje čas ani mezeru R-02: po zrušení se znovu nabízí i čas, který blokovala její pauza. | 3 |
| R-02 | Mezi dvěma po sobě jdoucími masážemi musí být mezera. Když je aspoň jedna z nich u klienta, mezera je aspoň „pauza na přesun“ (nastavitelná 0–60 min, výchozí 30). Když jsou obě u nás, mezera je aspoň „pauza u nás“ (výchozí 0). Před první a po poslední masáži dne se mezera nevyžaduje. | 3 |
| R-02/AK1 | Obě masáže u nás, pauza u nás 0: masáž 9:00–10:00 a další od 10:00 projdou. | 3 |
| R-02/AK2 | Aspoň jedna masáž u klienta, pauza na přesun 30: mezera 29 minut neprojde, 30 minut projde. | 3 |
| R-02/AK3 | Pauza na přesun platí v obou směrech: u klienta → u nás i u nás → u klienta. | 3 |
| R-02/AK4 | Masáž u klienta hned na začátku a hned na konci pracovní doby projde (před první a po poslední masáži dne se mezera nevyžaduje). | 3 |
| R-02/AK5 | Pauzu na přesun lze nastavit na 0 i 60 minut; 61 minut a záporná hodnota se neuloží. | 4 |
| R-02/AK6 | Pauza u nás 15 min, interval 30: po masáži u nás 9:00–10:00 se další masáž u nás od 10:00 nenabídne a neprojde, od 10:30 projde. | 3 |
| R-02/AK7 | Mezi masáží a blokací se pauza nevyžaduje: masáž u klienta končící ve 12:00 projde i před blokací od 12:00 (Tomáš 2026-11-07). | 3 |
| R-03 | Masáž může začínat jen v časech podle intervalu začátků (výchozí 30 min: 9:00, 9:30, 10:00…). | 3 |
| R-03/AK1 | S intervalem 30 min se nabízí 9:00 a 9:30; 9:15 se nenabízí a odeslání na 9:15 neprojde. | 3 |
| R-03/AK2 | Interval se počítá od začátku pracovní doby daného dne: při začátku v 9:15 se nabízí 9:15, 9:45… | 3 |
| R-03/AK3 | Po změně intervalu na 15 min se nabízí i 9:15. | 4 |
| R-03/AK4 | Rezervace končící mimo mřížku neposune mřížku: po rezervaci 10:00–10:45 (pauza 0) je další nabízený začátek 11:00. | 3 |
| R-04 | Celá služba musí ležet v pracovní době daného dne. | 3 |
| R-04/AK1 | Služba 60 min, pracovní doba 9:00–17:00: začátek 16:00 projde, 16:30 neprojde. | 3 |
| R-04/AK2 | Začátek přesně v 9:00 projde; čas před začátkem pracovní doby se nenabízí a odeslání na něj neprojde. | 3 |
| R-04/AK3 | Zavřený den nenabízí žádný čas. | 3 |
| R-04/AK4 | Služba delší než pracovní doba dne ani den s celodenní blokací nenabídne žádný čas. | 3 |
| R-05 | Klient rezervuje nejpozději den předem do 18:00 (hodina nastavitelná) a nejdál 90 dní dopředu (nastavitelné). | 3 |
| R-05/AK1 | Rezervace na zítřek odeslaná dnes v 17:59 projde. | 3 |
| R-05/AK2 | Rezervace na zítřek odeslaná dnes v 18:00 neprojde. | 3 |
| R-05/AK3 | Rezervace na dnešek neprojde v žádnou hodinu. | 3 |
| R-05/AK4 | Rezervace na den „dnes + 90 dní“ projde, na „dnes + 91 dní“ neprojde. | 3 |
| R-05/AK5 | Po změně uzávěrky na 12:00 projde odeslání v 11:59 a neprojde v 12:00; po změně nejzazšího termínu na 30 dní projde 30. den a neprojde 31. | 4 |
| R-05/AK6 | Všechny hranice se počítají v čase Europe/Prague, i v den přechodu na letní a zimní čas (R-16). | 3 |
| R-05/AK7 | Uzávěrka se počítá podle kalendářního dne, i přes víkend a zavřené dny: rezervace na pondělí odeslaná v neděli v 17:59 projde, v 18:00 neprojde (Tomáš 2026-11-07). | 3 |
| R-05/AK8 | Je-li den „dnes + 90 dní“ zavřený, nenabídne se žádný čas; den „dnes + 91 dní“ se nenabídne ani tak. | 3 |
| R-06 | Na jeden telefon smí být přes web nejvýš 2 budoucí rezervace ve stavu `čeká` nebo `potvrzená` (nastavitelné). Platí i při dvou současných odesláních. Rezervace zapsané majitelkou se nepočítají (R-06/AK5). | 5 |
| R-06/AK1 | S limitem 2: třetí budoucí rezervace na stejný telefon (čekající nebo potvrzená) neprojde; zrušená ani minulá rezervace se nepočítá. Budoucí = začátek je později než okamžik odeslání; probíhající masáž se nepočítá. | 5 |
| R-06/AK2 | Telefon se porovnává bez ohledu na zápis: `+420 777 123 456` a `777123456` jsou stejné číslo. | 5 |
| R-06/AK3 | Dvě současná odeslání na stejný telefon, když zbývá místo na jednu: uloží se právě jedno. | 5 |
| R-06/AK4 | Majitelka nastaví limit 1 až 10; 0 a 11 se neuloží, ani přímo v databázi. Změna se projeví u dalšího odeslání a zapíše se do auditního logu. Snížení pod počet, který už číslo má, existující rezervace nezruší, jen další neprojde. | 5 |
| R-06/AK5 | Do limitu se počítají jen rezervace odeslané přes web; rezervace zapsané majitelkou ne, ani když je majitelka později upraví. Operace majitelky limit nekontrolují (Tomáš 2026-11-09, otázka 72). | 6 |
| R-07 | Majitelka smí při ručním zápisu a úpravě rezervace porušit R-02 až R-05; aplikace ji upozorní a uloží až po potvrzení. Limit R-06 se na její rezervace nevztahuje. R-01 (překryv) ani R-16 (neexistující nebo opakovaný čas) porušit nesmí (Tomáš 2026-11-09, otázky 71 a 72). | 6 |
| R-07/AK1 | Ruční zápis nebo úprava mimo mřížku (9:15 při intervalu 30), mimo pracovní dobu, v zavřený den, na dnešek nebo po uzávěrce, za nejzazším termínem nebo s kratší pauzou (Tomáš 2026-11-09, otázka 71) neprojde hned: aplikace vyjmenuje porušená pravidla a uloží až po potvrzení. Bez porušení se uloží bez upozornění. | 6 |
| R-07/AK2 | Ruční zápis nebo úprava, která se překryje s jinou čekající nebo potvrzenou rezervací nebo s blokací, neprojde ani po potvrzení; databáze odmítne překryv dvou rezervací i tak (R-01/AK6). | 6 |
| R-07/AK3 | Upozornění se kontroluje znovu při potvrzení: když mezitím přibyla rezervace, která čas překryje, neuloží se nic; když se změnil seznam porušení (jiná pravidla, jiné odeslané hodnoty), aplikace se zeptá znovu. | 6 |
| R-07/AK4 | Čas, který v Praze neexistuje nebo se opakuje (dny přechodu, R-16/AK4), nejde zapsat ani po potvrzení; R-16 se porušit nesmí (Codex 2026-11-09). | 6 |
| R-08 | Telefon jen český, kontrolovaný formát. U chyby hláška s kontaktem na majitelku. | 5 |
| R-08/AK1 | Projde `777123456`, `777 123 456`, `+420777123456`, `+420 777 123 456`; neprojde 8 ani 10 číslic, `00420…`, `+421…`, první číslice 0, písmena. Chybná hláška obsahuje kontaktní telefon majitelky. | 5 |
| R-09 | Adresa je povinná jen u místa „u klienta“. Jméno a telefon vždy, poznámka nepovinně. | 5 |
| R-09/AK1 | U místa „U klienta“ neprojde prázdná adresa ani adresa jen z mezer nebo kratší než 5 znaků; 200 znaků projde, 201 ne. Jméno 1–100 znaků povinné vždy, poznámka nepovinná do 500 znaků. Délky hlídá aplikace i databáze. | 5 |
| R-10 | Klient přes web nic neruší ani nemění. Zrušení po telefonu nebo SMS majitelce, provede ho majitelka. | 5 |
| R-10/AK1 | Každá operace, která mění existující rezervaci, vyžaduje přihlášení majitelky; bez něj vrátí chybu a nic nezmění. Seznam operací modulu `bookings` hlídá test (nová operace bez zápisu do seznamu test shodí). | 5 |
| R-11 | Hláška „Rezervace přijata“ se ukáže, až když databáze potvrdí uložení. Při chybě srozumitelná hláška a kontakt. Opakované odeslání (dvojklik, opakování po výpadku) nevytvoří druhou rezervaci. | 5 |
| R-11/AK1 | Hláška o přijetí rezervace se ukáže jen po potvrzeném uložení. Když se uložení vrátí zpět (výpadek databáze před potvrzením, selhání zápisu auditu), klient uvidí srozumitelnou hlášku s kontaktním telefonem a rezervace v databázi není. Po uložení už akce nic z databáze nečte, takže uloženou rezervaci neohlásí jako chybu. Když se ztratí jen odpověď po potvrzeném uložení, řeší to R-11/AK2. | 5 |
| R-11/AK2 | Opakované odeslání téhož formuláře po chybě nebo výpadku nevytvoří druhou rezervaci a vrátí tu uloženou (navazuje na F-6/AK3), i když je jeho ALTCHA už spotřebovaná nebo prošlá. | 5 |
| R-12 | Klientská část nikdy nedostane údaje o cizích rezervacích ani blokacích, ani skryté v kódu stránky. Dostane jen volné časy. Den bez volného času zobrazí jen „V tento den není volný termín“, bez důvodu a bez údajů. | 5 |
| R-12/AK1 | Stránka s nabídkou (HTML i data pro prohlížeč) a odpověď serverové akce neobsahují jméno, telefon, adresu, poznámku, službu ani čas cizí rezervace nebo blokace; obsazený čas v ní není ani skrytý. Test používá jednoznačné testovací údaje a obsazený čas volí tak, aby se nekryl s žádným volným časem dne. | 5 |
| R-12/AK2 | Den bez volného času ukáže jen „V tento den není volný termín“, bez důvodu; hláška při obsazeném nebo nedostupném čase cizí údaje neobsahuje. | 5 |
| R-13 | Rezervace si při vzniku uloží název, délku a cenu služby. Pozdější změna služby nebo rozvrhu existující rezervace nemění. | 4 |
| R-13/AK1 | Rezervace si při vzniku uloží název, délku a cenu služby; pozdější úprava služby je nezmění v přehledu majitelky ani na potvrzení. | 4 |
| R-14 | (Jen správa.) Blokace přes existující rezervace: aplikace upozorní majitelku a vypíše dotčené rezervace (jméno, čas, telefon). Nic sama neruší. | 6 |
| R-14/AK1 | Blokace přes čekající nebo potvrzené rezervace: před uložením upozornění se seznamem (jméno, čas, telefon); po potvrzení se blokace uloží a rezervace zůstanou beze změny. Zrušená rezervace ani rezervace končící přesně v začátku blokace do seznamu nepatří; blokace bez dotčených rezervací se uloží bez upozornění. | 6 |
| R-15 | Službu, která má jakoukoli rezervaci (i zrušenou), nelze smazat, jen deaktivovat; službu bez rezervací smazat lze (Tomáš 2026-11-07). Neaktivní služba se klientům nenabízí. | 4 |
| R-15/AK1 | Deaktivovaná služba se klientům nenabídne a odeslání na ni neprojde ani ze stránky načtené před deaktivací; existující rezervace na ni zůstanou. | 4 |
| R-15/AK2 | Službu s jakoukoli rezervací (i zrušenou) nejde smazat, ani přímo v databázi pod účtem aplikace; službu bez rezervací smazat jde. | 4 |
| R-15/AK3 | Opakované odeslání formuláře (F-6/AK3) vrátí původní rezervaci i poté, co majitelka službu mezitím deaktivovala nebo upravila. | 4 |
| R-16 | Časy se ukládají v jednotném světovém čase (UTC) a zobrazují v čase Europe/Prague. Přechod na letní a zimní čas nesmí posunout žádnou rezervaci. | 3 |
| R-16/AK1 | Rezervace na 10:00 pražského času se uloží jako 9:00 UTC v zimě a 8:00 UTC v létě a zobrazí se zpět jako 10:00. | 3 |
| R-16/AK2 | Rezervace v den přechodu na letní čas (poslední neděle v březnu) i na zimní čas (poslední neděle v říjnu) se zobrazí v čase, který klient zvolil. | 3 |
| R-16/AK3 | Rezervace vytvořená v zimě na letní termín (a naopak) se zobrazí v původně zvoleném pražském čase. | 3 |
| R-16/AK4 | Ve dnech přechodu (2026-03-29, 2026-10-25) se nabízí stejná mřížka v pražském čase jako v jiné dny; čas, který v Praze neexistuje nebo se opakuje, se nenabízí. | 3 |
| R-17 | Nepotvrzená rezervace se nikdy neruší automaticky. | 6 |
| R-17/AK1 | Čekající rezervace, jejíž čas už proběhl, zůstane `čeká na potvrzení` a je dál v liště (M-1); žádná operace bez majitelky stav nezmění (seznam operací R-10/AK1). | 6 |
| R-18 | Ochrana proti robotům: ALTCHA (bez externí služby) a omezení počtu odeslání na serveru. Senior nesmí řešit žádnou hádanku. | 5 |
| R-18/AK1 | Odeslání bez ALTCHA, s neplatným, prošlým nebo už jednou použitým řešením server odmítne a nic neuloží. | 5 |
| R-18/AK2 | Jedno řešení ALTCHA uloží nejvýš jednu rezervaci, i když přijde dvakrát současně s různým `formToken` nebo v jiném zápisu. | 5 |
| R-18/AK3 | Z jedné IP adresy se během hodiny uloží nejvýš 10 rezervací; jedenácté odeslání server odmítne s hláškou a kontaktem, po hodině projde. Počítají se jen uložené rezervace, ne odmítnutá odeslání (obsazený čas, limit na telefon, chyba ve formuláři); ta brzdí ALTCHA, protože každé nové odeslání potřebuje nový výpočet. Ani souběžná odeslání limit nepřekročí. | 5 |
| R-19 | Patička každé stránky: „Ukázkový projekt – rezervace nejsou skutečné.“ | 2 |
| R-20 | Testy nikdy nezapisují do databáze nasazené ukázky. Testy proti veřejné adrese jen čtou. | 1 |

## 6. Klientská část

| ID | Krok | Fáze |
|---|---|---|
| F-1 | Výběr služby (název, popis, délka, cena). | 2 |
| F-1/AK1 | Úvodní stránka ukáže aktivní službu: název, popis, délku a cenu. Cena a délka rezervace se berou z databáze, ne z formuláře. | 2 |
| F-2 | Výběr místa (u nás / u klienta). | 5 |
| F-2/AK1 | Klient vybere místo „U nás“ nebo „U klienta“ (klient vidí popisek „U vás doma (přijedeme za vámi)“, aby si „u nás“ nevyložil jako svůj domov; Tomáš 2026-11-09, otázka 64); nabízené časy počítají s pauzou podle zvoleného místa (u klienta po masáži u nás 9:00–10:00 a pauze na přesun 30 se nabídne nejdřív 10:30). Bez zvoleného místa se časy nezobrazí (Tomáš 2026-11-08). | 5 |
| F-2/AK2 | Odeslání s místem, které klient nevybral nebo které neexistuje, neprojde; uložená rezervace má místo, které klient zvolil. Server ověří čas podle odeslaného místa: čas nabídnutý pro „U nás“ a odeslaný s „U klienta“, kde pauza na přesun nestačí, neprojde. | 5 |
| F-3 | Výběr dne. Zobrazí se jen volné časy jako velká tlačítka; obsazené se nezobrazují. | 3 |
| F-3/AK1 | Klient vybere službu a den (od zítřka do nejzazšího termínu); zobrazí se jen volné časy pro tuto službu jako tlačítka, obsazené ani nedostupné se nezobrazí. | 3 |
| F-4 | Formulář: jméno, telefon, adresa (jen u klienta), poznámka (třeba „budou dvě osoby“). | 5 |
| F-4/AK1 | Formulář má jméno, telefon, poznámku a u místa „U klienta“ i adresu; u „U nás“ se adresa nezobrazí a server ji neuloží, ani když přijde. | 5 |
| F-4/AK2 | Když se rezervace neuloží, formulář ukáže hlášku a hodnoty, které klient odeslal (jméno, telefon, adresa, poznámka), ne prázdná pole. | 5 |
| F-5 | Odeslání. Ověření ALTCHA proběhne samo („Ověřujeme…“). | 5 |
| F-5/AK1 | ALTCHA se vyřeší sama bez kliknutí na hádanku; během výpočtu formulář ukazuje „Ověřujeme…“. | 5 |
| F-6 | Potvrzení na obrazovce: shrnutí, „Rezervace čeká na potvrzení, ozveme se vám telefonicky“, kontakt pro zrušení. | 2 |
| F-6/AK1 | Po odeslání se rezervace uloží ve stavu `čeká na potvrzení`. | 2 |
| F-6/AK2 | Obrazovka potvrzení ukáže shrnutí (služba, den, čas, jméno, telefon), větu „Rezervace čeká na potvrzení, ozveme se vám telefonicky“ a kontaktní telefon pro zrušení. Telefon klienta se od fáze 5 ukazuje v uloženém tvaru `777 123 456`, ať ho klient napsal jakkoli (Tomáš 2026-11-08, otázka 59). | 2 |
| F-6/AK3 | Dvojí odeslání téhož formuláře (dvojklik, opakované odeslání) uloží jedinou rezervaci. | 2 |

## 7. Správa (majitelka)

| ID | Funkce | Fáze |
|---|---|---|
| M-1 | Lišta nad rozvrhem: čekající rezervace s tlačítkem **Potvrdit** přímo v liště. Nepřehlédnutelná. | 6 |
| M-1/AK1 | Lišta nad přehledem ukáže všechny čekající rezervace bez ohledu na zobrazený týden, nejstarší termín první, s tlačítkem Potvrdit; potvrzená z lišty zmizí. Bez čekajících lišta ukáže „Žádná rezervace nečeká na potvrzení“. | 6 |
| M-2 | Denní a týdenní přehled. Stavy barevně a vždy s textem. | 6 |
| M-2/AK1 | Majitelka vidí seznam rezervací se stavem (holý seznam, bez barev a týdenního pohledu). | 2 |
| M-2/AK2 | Denní a týdenní přehled; stavy barevně a vždy s textem. | 6 |
| M-2/AK3 | Týdenní přehled po–ne a denní přehled, přechod na předchozí a další týden nebo den; ukazuje rezervace všech stavů (stav barvou i textem) a blokace. Časy v pražském čase i v týdnu přechodu na letní a zimní čas. | 6 |
| M-3 | Detail rezervace: potvrdit, zrušit, upravit (úprava se zapíše do auditního logu). | 6 |
| M-3/AK1 | Majitelka potvrdí čekající rezervaci: stav se změní na `potvrzená` a potvrzení se zapíše do auditního logu. | 2 |
| M-3/AK2 | Majitelka zruší rezervaci z detailu; její čas se znovu nabízí. | 6 |
| M-3/AK3 | Majitelka upraví rezervaci z detailu; úprava se zapíše do auditního logu. | 6 |
| M-3/AK4 | Dvě současná potvrzení téže rezervace zapíšou jediné potvrzení a jediný auditní záznam. | 2 |
| M-3/AK5 | Zrušení vyžaduje volbu „na přání klienta“ / „ruším já“ (Tomáš 2026-11-09, otázka 74); stav, kdo zrušil a audit se uloží v jedné transakci. Zrušenou rezervaci nejde potvrdit ani upravit. | 6 |
| M-3/AK6 | Úprava služby uloží nový snímek (R-13) a audit zapíše název, délku a cenu služby před a po (Tomáš 2026-11-10, otázka 83); úprava bez změny služby původní snímek nezmění. Úprava beze změny nezapíše audit. | 6 |
| M-3/AK7 | Současné potvrzení, zrušení, úprava a smazání téže rezervace: platí právě jedno pořadí, výsledek a audit odpovídají jemu (žádná potvrzená zrušená rezervace). | 6 |
| M-3/AK8 | Úprava ze zastaralého formuláře (rezervace se mezi otevřením a odesláním změnila) neprojde a aplikace ukáže aktuální stav; nic se nepřepíše (Codex 2026-11-09). | 6 |
| M-3/AK9 | Úprava nekoliduje sama se sebou: posun rezervace o 30 minut v rámci jejího vlastního času projde (Codex 2026-11-09). | 6 |
| M-4 | Ruční zápis rezervace (R-07). | 6 |
| M-4/AK1 | Majitelka zapíše rezervaci (služba, místo, den, čas po 5 minutách, jméno, telefon, adresa u klienta, poznámka) se stejnými kontrolami údajů jako klient (R-08, R-09); uloží se jako `potvrzená` (Tomáš 2026-11-09, otázka 70), audit s majitelkou. Dvojí odeslání uloží jednu. Bez ALTCHA a bez limitu na IP. | 6 |
| M-5 | Blokování hodin a celých dnů (R-14). | 6 |
| M-5/AK1 | Majitelka zablokuje úsek dne (od–do po 5 minutách) nebo celý den; i v den přechodu času pokryje celý pražský den (23 a 25 hodin). Blokovaný čas se klientům nenabídne a odeslání na něj neprojde (R-01/AK3). Blokaci jde odstranit, čas se pak znovu nabízí. Vytvoření i odstranění zapíše audit. | 6 |
| M-5/AK2 | Blokace s koncem před začátkem nebo stejným jako začátek neprojde, ani přímo v databázi. Blokace se smí překrývat navzájem. | 6 |
| M-6 | Kartotéka: seznam klientů, karta s kontakty, historie rezervací, soukromé poznámky k masážím (co se masírovalo, na co si dát pozor). Při potvrzení přiřadí rezervaci k existujícímu klientovi, nebo založí nového. | 7 |
| M-6/AK1 | Potvrzení čekající rezervace v liště i v detailu nabídne „Nový klient“, nahoře klienty se stejným telefonem nebo jménem a pod nimi všechny ostatní klienty abecedně; bez návrhu je nový klient předvybraný, s návrhem nic předvybrané není a majitelka musí zvolit (Tomáš 2026-11-10, otázka 85). Potvrzení, založení klienta, přiřazení a audit jsou v jedné transakci. Opakované nebo souběžné potvrzení téže rezervace (i s jinou volbou) nezaloží druhého klienta a přiřazení nezmění. | 7 |
| M-6/AK2 | Klient se nikdy nepřiřadí sám: ani shoda telefonu nepřiřadí rezervaci bez volby majitelky. Rezervace si drží vlastní jméno, telefon a adresu; úprava karty klienta je nemění. | 7 |
| M-6/AK3 | Seznam všech klientů abecedně podle jména (s telefonem), každý s odkazem na kartu; bez hledání a stránkování (Tomáš 2026-11-10, otázka 88). Klient vzniká jen potvrzením, ručním zápisem nebo přiřazením „Nový klient“ v detailu potvrzené rezervace (Tomáš 2026-11-10, otázka 91); smazat jde jen klienta bez rezervací (M-6/AK8, Tomáš 2026-11-11), klienta s rezervacemi ne (kap. 15, bod 1). | 7 |
| M-6/AK4 | Karta klienta: jméno a telefon jdou upravit se stejnými kontrolami jako v rezervaci (R-08, R-09); adresa je nepovinná, vyplněná má 5–200 znaků bez mezer na okrajích a jde ji vymazat. Úprava ze zastaralého formuláře neprojde. Historie ukáže všechny rezervace klienta všech stavů, nejnovější první, s odkazem na detail. | 7 |
| M-6/AK5 | Poznámka: přidat, upravit, smazat; text 1–2 000 znaků a datum masáže (předvyplněné dnešní), bez vazby na rezervaci (Tomáš 2026-11-10, otázka 90). Na kartě nejnovější první. Žádný auditní záznam klienta ani poznámky neobsahuje text poznámky ani kontakty klienta (L-1), ověřeno v databázi. | 7 |
| M-6/AK6 | Ruční zápis přiřadí klienta stejně jako potvrzení. V detailu potvrzené rezervace jde klienta přiřadit nebo změnit, se zápisem do auditu; čekající ani zrušené rezervaci ne (Tomáš 2026-11-10, otázka 86). Změna ze zastaralého formuláře neprojde (M-3/AK8); ze dvou současných změn platí právě jedna. | 7 |
| M-6/AK7 | Kartotéka a všechny její operace jen pro přihlášenou majitelku (Z-2, Z-3); bez přihlášení nebo s cizím Origin nic nevrátí a nic nezmění. Klient cizí kartu ani poznámku nikdy nedostane (R-12). | 7 |
| M-6/AK8 | Klienta bez rezervací (ani zrušené) majitelka smaže po otázce, která ukáže počet jeho poznámek; smažou se i poznámky a zapíše se jeden `client.deleted` s počtem poznámek, bez osobních údajů a bez textu poznámek (Tomáš 2026-11-11, otázka 112). Potvrzení platí jen pro kartu a poznámky ve stavu z otázky; po změně karty nebo poznámky se nesmaže nic a otázka se ukáže znovu (Codex 2026-11-11). Klienta s rezervací smazat nejde, ani přímo v databázi pod účtem aplikace (cizí klíč). Souběh smazání s přiřazením rezervace, potvrzením, ručním zápisem nebo přidáním poznámky skončí jedním vítězem a srozumitelnou hláškou u druhého, nikdy technickou chybou. Když selže audit, karta i poznámky zůstanou. Jen pro přihlášenou majitelku (Z-2, Z-3). | 9 |
| M-6/AK9 | Seznam klientů označí klienty bez rezervací „bez rezervací“ (otázka 113). Výpis auditu u záznamů smazaného klienta ukáže „smazaný klient“. | 9 |
| M-7 | Číselník služeb: přidat, upravit, deaktivovat, znovu aktivovat, smazat službu bez rezervací (R-15). | 4 |
| M-7/AK1 | Majitelka přidá službu (název, popis, délka, cena); nová služba se hned nabízí klientům. | 4 |
| M-7/AK2 | Úprava služby se hned projeví v nabídce. Délka 15 a 240 min projde, 10, 245 a 17 min ne (krok 5 min); cena 0 a 20 000 Kč projde, −1 a 20 001 ne; název 1–80 a popis 1–500 znaků, prázdný nebo jen z mezer neprojde. | 4 |
| M-7/AK3 | Úpravy služeb a nastavení smí jen přihlášená majitelka; bez přihlášení nebo s cizím Origin server vrátí chybu a nic nezmění. | 4 |
| M-7/AK4 | Deaktivovanou službu jde znovu aktivovat; pak se zase nabízí. | 4 |
| M-7/AK5 | Když se úprava nebo nová služba neuloží, formulář ukáže hlášku a hodnoty, které majitelka odeslala, ne původní. | 4 |
| M-8 | Rozvrh a nastavení (kapitola 8). | 4 |
| M-8/AK1 | Změna pracovní doby dne (např. středa 10:00–18:00) se hned projeví v nabídce; zavření dne nabídku toho dne vyprázdní. | 4 |
| M-8/AK2 | Den s vyplněným jen jedním časem, se začátkem, který není před koncem, s časem mimo krok 5 minut nebo se sekundami se neuloží; databáze ho odmítne i mimo aplikaci. 0:00–24:00 projde. | 4 |
| M-8/AK3 | Pauza u nás 0 a 60 min projde, 61 a −1 ne; interval jen 10, 15, 20, 30 nebo 60 min; uzávěrka celá hodina 0–23; nejzazší termín 1 a 365 projde, 0 a 366 ne. Totéž odmítne i databáze. | 4 |
| M-8/AK4 | Změna kontaktního telefonu se projeví na obrazovce potvrzení rezervace; neplatný formát se neuloží. | 4 |
| M-8/AK5 | U uzávěrky obrazovka nastavení ukáže větu s příkladem pro zvolenou hodinu („Rezervaci na středu lze poslat nejpozději v úterý do 18:00“; u hodiny 0 „v pondělí do 24:00“). | 4 |
| M-8/AK6 | Zavřený den si pamatuje poslední pracovní dobu: po zrušení „Zavřeno“ jsou časy zpět. Nabídka ho bere jako zavřený. | 4 |
| M-8/AK7 | Když se rozvrh, pravidla nebo kontakt neuloží, formulář ukáže hodnoty, které majitelka odeslala (včetně „Zavřeno“), ne původní. U rozvrhu je hláška u každého chybného dne („Pátek: vyplňte čas od a do, nebo zaškrtněte Zavřeno.“). | 4 |
| M-9 | Auditní log: čitelný výpis změn. | 6 |
| M-9/AK1 | Auditní log ukáže každý typ záznamu česky (kdo, kdy, co, před → po), nejnovější první. Každá akce, kterou kód zapisuje, má svůj text (test shodí novou akci bez textu). | 6 |
| M-10 | Změna rozvrhu, po které by existující rezervace ležela mimo pracovní dobu: aplikace upozorní majitelku a vypíše dotčené rezervace (obdoba R-14). Nic sama neruší (Tomáš 2026-11-07, odloženo z fáze 4). Upozorňuje jen na rezervace, které ještě neskončily (Tomáš 2026-11-09, otázka 80). | 6 |
| M-10/AK1 | Uložení rozvrhu, po kterém by čekající nebo potvrzená rezervace, která ještě neskončila (i probíhající; Tomáš 2026-11-09, otázka 80), ležela celá nebo zčásti mimo pracovní dobu nebo v zavřený den: upozornění se seznamem před uložením; po potvrzení se rozvrh uloží a rezervace zůstanou. | 6 |
| M-11 | Majitelka smaže rezervaci natrvalo (zlomyslná, nesmyslná nebo testovací rezervace); běžný konec rezervace je dál zrušení (M-3). Před smazáním se aplikace zeptá. Smazání zapíše auditní záznam bez osobních údajů (např. „Smazána rezervace 12. 11. 10:00“). Auditní záznamy rezervací osobní údaje klienta neobsahují vůbec (L-1), takže po smazání v auditu žádné nezůstanou. Smazaný čas se znovu nabízí (Tomáš 2026-11-08; audit bez osobních údajů Tomáš 2026-11-09, otázka 82). | 6 |
| M-11/AK1 | Smazání po potvrzení: rezervace zmizí, její čas se znovu nabízí a zapíše se audit `booking.deleted` (datum a čas, bez osobních údajů). Smazání a záznam jsou v jedné transakci: když selže zápis auditu, rezervace zůstane. Ve výpisu auditu se u záznamů smazané rezervace místo jména ukáže „smazaná rezervace“. | 6 |
| M-11/AK2 | Žádný auditní záznam rezervace neobsahuje jméno, telefon, adresu ani poznámku klienta (ověřeno v databázi pro všechny akce `booking.*`, i po úpravě těchto údajů); změna osobního údaje se zapíše jen jako „změněno“ bez hodnot (Tomáš 2026-11-09, otázka 82). Role aplikace audit dál nesmí měnit (`UPDATE`, `DELETE` skončí chybou). Staré záznamy se jménem vyčistí migrace. | 6 |
| M-11/AK3 | Opakované odeslání formuláře smazané rezervace se bere jako nové odeslání se všemi kontrolami včetně ALTCHA (Tomáš 2026-11-09, otázka 81). | 6 |
| M-12 | Hromadné zrušení (hlavní případ: nemoc majitelky): majitelka vybere den nebo rozmezí dní a zruší v něm všechny rezervace najednou (M-3). Před provedením aplikace ukáže počet a seznam rezervací a zeptá se. Provede se všechno, nebo nic; každá rezervace dostane vlastní auditní záznam. Po zrušení aplikace vypíše jména a telefony dotčených klientů, protože je nic samo neobvolá. Hromadné smazání se nedělá, dokud se v provozu neukáže opakovaný problém s úklidem; jednotlivé neplatné rezervace řeší M-11 (Tomáš 2026-11-08, druhý názor Codexu). Problém s úklidem se ukázal při testování ukázky (Tomáš 2026-11-11): hromadně jde smazat jen zrušené rezervace (M-12/AK3). | 6 |
| M-12/AK1 | Majitelka vybere den nebo rozmezí dní; aplikace ukáže počet a seznam čekajících a potvrzených rezervací; po potvrzení jsou všechny zrušené (`owner`), každá s vlastním auditním záznamem, a aplikace vypíše jména a telefony. | 6 |
| M-12/AK2 | Když selže zrušení nebo audit jedné rezervace, nezruší se žádná. Když se seznam mezi zobrazením a potvrzením změnil, nezruší se nic a aplikace ukáže nový seznam. | 6 |
| M-12/AK3 | Hromadné smazání (Tomáš 2026-11-11, otázky 109–111): na stránce zrušení dnů majitelka vybere den nebo souvislé rozmezí dní (i minulé); aplikace ukáže počet a seznam **zrušených** rezervací, které v těch dnech začínají (pražský čas, od půlnoci do půlnoci, i v den přechodu času), a zeptá se. Čekající a potvrzené se hromadně nesmažou nikdy, nejdřív se zruší (M-12/AK1). Stránka to stále viditelně vysvětluje u tlačítka smazání: z bezpečnostních důvodů jde smazat jen zrušené rezervace, čekající nebo potvrzenou je nutné nejdřív zrušit (text na stránce, ne ikona s nápovědou; Tomáš 2026-11-11). Když ve vybraných dnech zůstaly nezrušené rezervace, aplikace k seznamu mazaných přidá varování s jejich počtem a seznamem a s tímtéž důvodem; zrušené ze stejných dnů jde smazat i tak. Po potvrzení jsou všechny smazané natrvalo, každá s vlastním záznamem `booking.deleted` bez osobních údajů (M-11/AK2). Rezervace začínající o půlnoci dalšího dne se nesmaže. Prázdný seznam nic nemaže a řekne to. | 9 |
| M-12/AK4 | Potvrzení smazání platí jen pro stejnou operaci, stejné rozmezí a stejný seznam rezervací v jejich verzích (Codex 2026-11-11). Když se seznam mezi zobrazením a potvrzením změnil nebo přišlo potvrzení k jinému rozmezí, nesmaže se nic a aplikace ukáže nový seznam. Když selže smazání nebo audit jedné rezervace, nesmaže se žádná. Druhé odeslání téhož potvrzení nic nesmaže ani nespadne. | 9 |

## 8. Nastavení (data, ne kód)

| Nastavení | Výchozí |
|---|---|
| Týdenní rozvrh | Po–Pá 9:00–17:00 |
| Interval začátků (v jakých časech smí masáž začít; nesouvisí s délkou masáže) | 30 min |
| Pauza u nás / pauza na přesun (R-02) | 0 / 30 min (rozsah 0–60 u obou) |
| Uzávěrka (nejpozději kdy lze rezervovat) | den předem 18:00 |
| Nejzazší termín (jak daleko do budoucnosti lze rezervovat) | 90 dní ode dneška |
| Limit rezervací na telefon (přibude s R-06 ve fázi 5) | 2 |
| Kontaktní telefon pro klienty (český formát) | (vymyšlený) |

Každá změna nastavení se zapíše do auditního logu.

## 9. Logy

| ID | Požadavek | Fáze |
|---|---|---|
| L-1 | **Auditní log** (pro majitelku): kdo, kdy, co, stav před a po, česky a srozumitelně („Změněna pracovní doba ve středu: 9–17 → 10–18“). Zaznamenává rezervace, klienty, služby, rozvrh, blokace a nastavení. Zápis vzniká až po úspěšném uložení. Obsah soukromých poznámek nekopíruje, jen „poznámka změněna“. Stejně u osobních údajů klienta v rezervaci (jméno, telefon, adresa, poznámka): záznam je neobsahuje, změnu zapíše jen jako „telefon změněn“ bez hodnot; výpis jméno doplní z rezervace, dokud existuje (Tomáš 2026-11-09, otázka 82). | 2 |
| L-1/AK1 | Vytvoření rezervace zapíše auditní záznam (kdo, kdy, co) ve stejné transakci. | 2 |
| L-1/AK2 | Potvrzení zapíše záznam se stavem před a po („čeká na potvrzení → potvrzená“) a s tím, že to byla majitelka. | 2 |
| L-1/AK3 | Když se změna neuloží, auditní záznam nevznikne; když selže zápis auditu, neuloží se ani změna. | 2 |
| L-1/AK4 | Změna služby (včetně aktivace, deaktivace a smazání), rozvrhu, pravidel a kontaktu zapíše auditní záznam se stavem před a po, jen se změněnými hodnotami, ve stejné transakci; uložení beze změny nezapíše nic; když selže zápis auditu, změna se neuloží. | 4 |
| L-1/AK5 | Vytvoření rezervace zapíše do auditu i místo; změna limitu na telefon se zapíše jako změna pravidel (navazuje na L-1/AK4). | 5 |
| L-2 | **Technický log** (pro správce): chyby a pády serveru, bez osobních údajů. | 2 |
| L-2/AK1 | Do technického logu jdou jen povolená pole (kód události, operace, náhodné ID); jméno, telefon, heslo, token ani adresa databáze nastražené v chybě se v logu neobjeví. | 2 |
| L-3 | **Uložení:** auditní log je tabulka v databázi s indexem podle data a typu záznamu, ne soubor. Prohlíží se po stránkách s filtrem (období, typ, rezervace, klient); nikdy se nenačítá celý. Stejně se v něm hledá i s AI: dotazem na období a typ. Technický log ukládá hosting s dobou uchování (např. 30 dní, ověří se u zvoleného hostingu). | 6 |
| L-3/AK1 | Auditní log má index podle data a podle typu (ověřeno v katalogu databáze). Výpis jde po 50 záznamech na stránku s filtrem období, typu a rezervace, v pevném pořadí i u záznamů se stejným časem (hromadné zrušení); dotaz nikdy nenačte víc než 51 řádků (jeden navíc jen zjistí, že existuje další stránka). Hranice 50 a 51 záznamů má test. | 6 |
| L-3/AK2 | Filtr auditu podle klienta (Tomáš 2026-11-09, otázka 79) ukáže záznamy karty, poznámek (i smazaných) a rezervací, které jsou ke klientovi přiřazené teď, ve stejném pořadí a po 50 jako L-3/AK1. Po přeřazení rezervace patří celá její historie novému klientovi; záznamy smazané rezervace filtr nenajde, protože vazbu smazání zrušilo. | 7 |

## 10. Bezpečnost a ochrana dat

| ID | Požadavek | Fáze |
|---|---|---|
| Z-1 | Přihlášení majitelky: heslo uložené jen jako otisk (hash), zabezpečená session, omezení pokusů. | 2 |
| Z-1/AK1 | Heslo je v databázi jen jako otisk scrypt se solí (parametry OWASP); stejné heslo dá pokaždé jiný otisk. Heslo kratší než 12 nebo delší než 256 znaků se nepřijme. | 2 |
| Z-1/AK2 | Špatné heslo neprojde. | 2 |
| Z-1/AK3 | Má-li jedna IP adresa za posledních 15 minut 5 neúspěšných pokusů, další pokus z ní se odmítne i se správným heslem; má-li účet za posledních 15 minut 20 neúspěšných pokusů, odmítne se každý pokus. Odmítnutý pokus se počítá jako neúspěšný. Ani souběžné pokusy limit nepřekročí. | 2 |
| Z-1/AK4 | Cookie přihlášení `__Host-session` je HttpOnly, Secure a SameSite=Lax; v databázi je jen otisk jejího obsahu. | 2 |
| Z-1/AK5 | Přihlášení vyprší po 12 hodinách (bez prodlužování); po odhlášení přestane platit hned. | 2 |
| Z-1/AK6 | Změna hesla zruší všechna přihlášení. | 2 |
| Z-2 | Každá operace správy ověřuje přihlášení na serveru. | 2 |
| Z-2/AK1 | Operace správy (seznam, potvrzení) bez platného přihlášení vrátí chybu a nic nezmění; ověřuje server, ne skryté tlačítko. | 2 |
| Z-3 | Ochrana formulářů proti podvrženým požadavkům z cizích webů. | 2 |
| Z-3/AK1 | Odeslání, které mění data (rezervace, přihlášení, odhlášení, potvrzení), s hlavičkou Origin cizího webu, s Origin `null` nebo úplně bez Origin server odmítne a nic nezmění. | 2 |
| Z-4 | Žádné hesla ani klíče v repozitáři. | 1 |

Klient nedostane cizí údaje: viz R-12.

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

| ID | Požadavek | Fáze |
|---|---|---|
| N-1 | Mobile-first pro klienty; správa použitelná na počítači i mobilu. | 8 |
| N-1/AK1 | Každá stránka klienta i správy na šířce 360 px nemá vodorovný posuvník stránky; široký obsah (výpis auditu) se posouvá jen uvnitř vlastního rámečku. Ovládací prvky mají cíl dotyku aspoň 24 × 24 px (WCAG 2.2, 2.5.8), tlačítka a volby klienta aspoň 44 px na výšku (Tomáš 2026-11-11, otázka 94). | 8 |
| N-1/AK2 | Rezervaci jde dokončit na šířce 360 px i 1280 px; správa (lišta, detail, ruční zápis, karta) je ovladatelná na obou šířkách. | 8 |
| N-2 | Přístupnost WCAG 2.x úroveň AA: velké písmo, kontrast, ovládání klávesnicí, popisky polí, srozumitelné chybové hlášky, informace nikdy jen barvou. | 8 |
| N-2/AK1 | Automatická kontrola axe-core (pravidla WCAG 2.0, 2.1 a 2.2, úroveň A a AA) nenajde porušení na žádné stránce klienta ani správy, ani ve stavu s chybovou hláškou. | 8 |
| N-2/AK2 | Barvy tématu: běžný text proti svému pozadí aspoň 4,5 : 1, velký text, hranice polí a fokus aspoň 3 : 1; ověřeno výpočtem z hodnot tématu (unit test), ne odhadem. | 8 |
| N-2/AK3 | Celá rezervace jde udělat jen klávesnicí; každý ovládací prvek má při fokusu viditelný obrys. | 8 |
| N-2/AK4 | Základní písmo aspoň 18 px (písmo zařízení, nic se nestahuje; Tomáš 2026-11-11, otázka 95); při zvětšení textu na 200 % se nic neztratí ani nepřekryje. | 8 |
| N-2/AK5 | Stav rezervace, chyba a vybraná volba se nikdy nepoznají jen barvou (vždy i text nebo tvar). | 8 |
| N-3 | Vzhled bez typického AI stylu; výběr z 5 inspirací (skill `bez-ai-stylu`). Výběr inspirací nahradil Tomášův vlastní návrh stránky (2026-11-11, otázky 98–103). | 8 |
| N-3/AK1 | Vlastní téma: výchozí paleta Tailwindu je vypnutá, v kódu jsou jen barvy, písma a mezery z tématu; hlídá kontrola. | 8 |
| N-4 | Jen čeština. | 2 |
| N-5 | Stránka klienta podle Tomášova návrhu (2026-11-11): nahoře pás s fotkou, nadpisem a podtitulem, u služeb fotka masáže; na širší obrazovce služba vlevo a formulář vpravo. Bez sekce „Proč si vybrat právě nás“ (Tomáš 2026-11-11, otázky 100–103). Správa se nemění. | 8 |
| N-5/AK1 | Pás: nadpis a podtitul z `cs.ts` jsou bílé na tmavém ztmavení fotky a mají aspoň 4,5 : 1 i nad bílým bodem fotky (výpočtem). Fotka pásu je jen ozdoba (prázdný `alt`), fotka služby má popis. | 8 |
| N-5/AK2 | Fotky jsou uložené v aplikaci a načítají se z její adresy, ne z cizí; zdroj a licence každé fotky jsou v decisions.md. | 8 |
| N-6 | Testy, které odesílají formulář rezervace, nepadají náhodně (Tomáš 2026-11-11, otázka 114). | 9 |
| N-6/AK1 | Testy čekají na konečný výsledek odeslání (potvrzení nebo hlášku) s limitem podle naměřené doby ověřování ALTCHA a odpovědi serveru (čísla v decisions.md), ne pevných 5 s; očekávání se nemění. Při pádu se uloží záznam průběhu. Celý Playwright projde 3× za sebou bez selhání při souběžném `npm run check`. | 9 |

## 14. Kvalita a postup

- **Kontrolní skript v CI** při každém nahrání: pravidla architektury (zásady 1–4 v kapitole 11), testy, nepoužívaný kód.
- **Fáze** mají podmínky „hotovo, když…“ zapsané jako automatické kontroly. Fáze je hotová, když skript svítí zeleně a Tomáš dá OK.
- **Review na konci fáze:** nezávislý názor Codexu na nadbytečný kód a odchylky od specifikace.
- **Co není ve specifikaci, nedělá se.** Změna rozsahu = úprava specifikace s Tomášovým OK.
- Skutečný čas fází se zapisuje jen pro nás.

Fáze (podrobný plán a diagram později). Které požadavky do fáze patří, určuje jen sloupec Fáze v tabulkách požadavků (kap. 5, 6, 7, 9, 10 a 13); fáze je hotová, až mají všechny její požadavky a jejich kritéria test. Před uzavřením fáze: `npm run check:requirements -- --phase N`.

Uzavřené fáze (mění se jen s Tomášovým OK; jejich požadavky hlídá každý běh kontroly): 1, 2, 3, 4, 5, 6, 7, 8.

1. Příprava: repozitář, kostra projektu, CI, kontrolní skript, výběr hostingu.
2. Chodící kostra: jedna služba → rezervace → uložení → majitelka vidí a potvrdí → auditní log → test ke každému požadavku a kritériu fáze 2 → nasazeno na internetu.
3. Dostupnost a rozvrh.
4. Služby a nastavení v aplikaci.
5. Rezervace úplně.
6. Správa: přehled, lišta potvrzení, ruční zápis, blokace.
7. Kartotéka a poznámky.
8. Vzhled a přístupnost.
9. Úklid dat a spolehlivé testy (Tomáš 2026-11-11).
10. Závěrečné review.

Potom: testovací strategie, testy a experiment s vloženými chybami (samostatný plán).

## 15. Rozhodnout před ostrým provozem

1. Doba uchování osobních údajů a mazání (GDPR). Ukázka smaže jen klienta bez rezervací (M-6/AK8, Tomáš 2026-11-11; dřív otázka 88); ostrý provoz musí vyřešit výmaz karty, poznámek a vazby rezervací i u klienta s rezervacemi.
2. Zdravotní údaje v poznámkách (zvláštní kategorie podle GDPR): zabezpečení, přístup, právní základ.
3. Zásady ochrany osobních údajů pro web.
4. Zálohy databáze a jejich obnova (Neon Free drží historii jen 6 hodin; potřeba pravidelný automatický export).
5. Hosting: Vercel Hobby zakazuje komerční použití; při skutečných rezervacích placený tarif nebo jiný hosting.
6. Technický log: Vercel Hobby drží logy 1 hodinu; pro ostrý provoz je potřeba jejich ukládání jinde.
7. Limit na telefon (R-06) prozradí, že cizí číslo už limit vyčerpalo (jméno, čas ani službu ne). Přijato jako zbytkové riziko pro ukázku (Tomáš 2026-11-08, otázka 52 v plan-phase-5.md); před ostrým provozem posoudit znovu.
8. Osobní údaje v auditním logu: dnes v něm nejsou (L-1, otázka 82 v plan-phase-6.md). Kdyby je ostrý provoz potřeboval, musí se vyřešit doba uchování, výmaz na žádost klienta a popis v zásadách (bod 3). Mazání v auditním logu jen přes oddělená práva, ne pod účtem aplikace, a jen se souhlasem majitele provozu (Tomáš 2026-11-09).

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
| 2026-11-07 | Blokace smí ležet přes existující rezervace (R-14); databáze hlídá jen překryv dvou rezervací, rezervaci přes blokaci zastaví aplikace (R-01). |
| 2026-11-07 | Interval začátků se počítá od začátku pracovní doby daného dne (R-03/AK2). |
| 2026-11-07 | Chodící kostra: majitelka vidí seznam a potvrdí rezervaci (M-2/AK1, M-3/AK1 ve fázi 2), zbytek správy ve fázi 6. |
| 2026-11-07 | Z-4 hlídá gitleaks (pevná verze) v testu, lokálně i v CI. |
| 2026-11-07 | Fáze 4: rozsahy nastavení a služeb (M-7/AK2, M-8/AK3), snímek služby v rezervaci už ve fázi 4 (R-13), znovu aktivovat a smazat službu bez rezervací (R-15), kontaktní telefon v nastavení, limit na telefon až s R-06; upozornění na rezervace mimo nový rozvrh až ve fázi 6 (M-10). Otázky 36–41 v plan-phase-4.md. |
| 2026-11-08 | Fáze 4: formuláře správy po chybě ukážou odeslané hodnoty, chyba rozvrhu u konkrétního dne, zavřený den si pamatuje časy (M-7/AK5, M-8/AK6, M-8/AK7). Nález z ověření na internetu, otázka 44 v plan-phase-4.md. |
| 2026-11-08 | Fáze 5: místo se volí před dnem a časem a není předvolené; hláška o limitu na telefon je přijaté zbytkové riziko (kap. 15); bez JavaScriptu rezervace přes web nejde, jen věta s telefonem; klíč ALTCHA vygeneruje Tomáš; vnitřní názvy míst `studio` a `client_home`; z jedné IP nejvýš 10 uložených rezervací za hodinu. Otázky 50–56 v plan-phase-5.md, nálezy Codexu ověřené. |
| 2026-11-08 | Majitelka smí rezervaci smazat natrvalo (M-11, fáze 6): zlomyslné a testovací rezervace z ručního testování. Automatické testy si databázi čistí samy a mazání v aplikaci nepotřebují. Uchování a anonymizace údajů (GDPR) zůstává v kap. 15. Otázka 57 v plan-phase-5.md. Hromadné zrušení dne nebo rozmezí dní (M-12, fáze 6, případ nemoci); hromadné smazání ne (výběr podle dne neplatné rezervace neoddělí, smazání je nevratné), znovu zvážit až při opakovaném problému s úklidem. Otázka 58 v plan-phase-5.md, Codex doporučil totéž. |
| 2026-11-08 | Fáze 5: telefon klienta se ukládá a všude ukazuje v jednom tvaru `777 123 456` (R-06/AK2, F-6/AK2); otázka 59 v plan-phase-5.md. |
| 2026-11-09 | Fáze 6: ruční zápis je hned potvrzený; majitelka smí po upozornění porušit i pauzu R-02; její rezervace se do limitu na telefon nepočítají; upozornění a otázky (R-07, R-14, M-10, M-11, M-12) jako krok před uložením se znovu kontrolou na serveru; zrušení s údajem, kdo zrušil; blokace a změnu rozvrhu nabízí modul Rezervace; úpravy chrání verze rezervace; M-10 jen na neskončené rezervace; opakované odeslání smazané rezervace je nové odeslání; auditní log rezervací bez osobních údajů; filtr auditu podle klienta ve fázi 7; jedno nasazení na konci. Otázky 70–82 v plan-phase-6.md, druhý názor Codexu ověřený. |
| 2026-11-07 | Fáze 2: přihlášení vlastní v databázi (scrypt, session 12 h, limit pokusů na IP i na účet), povinná hlavička Origin, výběr času bez kontroly obsazenosti, jediná služba migrací. Shoda s Codexem ve dvou kolech; Tomáš rozhodnutí svěřil (plan-phase-2.md). |
| 2026-11-10 | Fáze 6: audit úpravy rezervace zapíše při změně služby i délku a cenu (před → po), ne jen název; žádná úprava služby nevytvoří záznam bez hodnot. Otázka 83 v plan-phase-6.md (review Codexem). |
| 2026-11-10 | Fáze 7: klienta přiřazuje majitelka při potvrzení a ručním zápisu (výběr z návrhů a všech klientů, bez návrhu předvybraný nový), v detailu potvrzené rezervace ho jde změnit; poznámky jako seznam na kartě s datem masáže, bez vazby na rezervaci; bez hledání, stránkování, samostatného založení a smazání klienta; filtr auditu podle současného přiřazení. Otázky 84–90 v plan-phase-7.md, druhý názor Codexu ověřený. |
| 2026-11-10 | Fáze 7: kartu klienta založí i volba „Nový klient“ v detailu potvrzené rezervace (rezervace potvrzené před fází 7 jinak kartu nedostanou). M-6/AK3 upraveno, otázka 91 v plan-phase-7.md (review Codexem). |
| 2026-11-11 | Fáze 8: stránka klienta podle Tomášova návrhu (N-5), výběr inspirací (N-3) tím nahrazen; správa bez AI prvků. Otázky 93–108 v plan-phase-8.md. |
| 2026-11-11 | Fáze 9 (nová, závěrečné review je fáze 10): hromadně se mažou jen zrušené rezervace, živé se nejdřív zruší (dvojí volba, otázky 109–111); smazat jde klienta bez rezervací i s poznámkami (M-6/AK8, AK9); testy formuláře čekají na výsledek podle změřené doby (N-6). Druhý názor Codexu ověřený (souběh smazání klienta, zastaralé potvrzení). Testy fáze 9 píše Claude, Tomáš potom testuje aplikaci sám (otázka 115). |

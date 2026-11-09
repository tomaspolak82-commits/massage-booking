# Plán fáze 5: Rezervace úplně

Diagram: [plan-phase-5.html](plan-phase-5.html)

## Kde navázat (stav 2026-11-08)

- Plán napsán, čeká na odpovědi 50–54 (krok 1). Pak druhý názor Codexu k T1–T9 a kritéria do spec.md.
- Tomáš odpověděl (2026-11-08): 50 souhlas; 51 souhlas (po vysvětlení: místo před dnem a časem, bez předvolby); 52 souhlas (zbytkové riziko do spec kap. 15); 53 přijmout; 54 souhlas (klíč vygeneruje Tomáš, Claude ho neuvidí).
- 55 souhlas: druhý názor Codexu hotový (scratchpad `codex-2026-11-08-phase5-plan`, mimo repozitář, 55 368 tokenů). Nálezy ověřené v kódu a promítnuté do T1, T2, T6, T7, kritérií, kroku 2 a bodu 5 „Hotovo, když“ (značka „Codex 2026-11-08“).
- 56 (2026-11-08): Tomáš zvážil i `at_our_place`, nechal `studio` a `client_home` (T1). Zbytek změn po Codexu odsouhlasil („jinak souhlas“).
- Krok 1 hotový: kritéria fáze 5, riziko otázky 52 (kap. 15) a rozhodnutí (kap. 17) ve spec.md. Další: krok 2 (dokumentace). Otázky číslovat od 59.
- 57 (Tomáš 2026-11-08): majitelka smí rezervaci smazat natrvalo (zlomyslné a testovací rezervace) → nový požadavek M-11 ve spec, fáze 6 (mimo rozsah fáze 5). Pro fázi 5 z toho plyne jen to, že seznam operací v testu R-10/AK1 (T8) musí v budoucnu přijmout i smazání jako operaci jen pro přihlášenou majitelku.
- 58 (Tomáš 2026-11-08): hromadné zrušení dne nebo rozmezí (M-12, fáze 6, případ nemoci), hromadné smazání ne. Druhý názor Codexu (scratchpad `codex-2026-11-08-bulk-delete`, 18 169 tokenů) doporučil totéž.
- Krok 2 hotový (2026-11-08): fakta a rozhodnutí v decisions.md (ALTCHA server, widget, co knihovna nehlídá; Vercel IP; PostgreSQL souběh unikátního klíče; Next.js data pro prohlížeč), A-20 a rozšíření P-3 v architecture.md. Nové otázky nevznikly. Další: krok 3 (telefon, místo, adresa, poznámka). Otázky číslovat od 59.
- Krok 3 hotový (2026-11-08): migrace 0010 (místa `studio`/`client_home`, sloupce `customer_address` a `note`, kontroly jména, telefonu, adresy a poznámky v databázi, převod starých telefonů na `777 123 456`), `normalizePhone` v `domain/phone.ts`, kódy `INVALID_LOCATION`, `INVALID_PHONE`, `INVALID_ADDRESS`, kontrola starých dat v `db:setup-deployed` (`PHASE5_BLOCKERS_SQL`). `bookingOptions` bere místo. Do kroku 6 posílá formulář skryté `location=studio` a nabídka je pro „U nás“.
- 59 (Tomáš 2026-11-08): telefon klienta se v potvrzení i přehledu ukazuje v uloženém tvaru `777 123 456`; zapsáno do spec F-6/AK2 a kap. 17, test `booking-flow.spec.ts` podle toho upraven (i kontrola, že se původní zápis neukáže).
- Krok 4 hotový (2026-11-08): migrace 0011 (`max_bookings_per_phone` 1–10, výchozí 2), `phoneLimitReached` v `domain/phone.ts`, `countFutureByPhone` pod zámkem dostupnosti, kód `PHONE_LIMIT`, pole ve formuláři pravidel, místo v auditu `booking.created` (L-1/AK5). Testy `shared-phone-limit.test.ts` (R-06/AK1–AK4, L-1/AK5, souběh 5 kol). Testy, které rezervují, mají kvůli limitu náhodný telefon na rezervaci (testovací databáze drží rezervace z dřívějších běhů). Text hlášky `PHONE_LIMIT` zatím bez čísla, kontakt doplní krok 6 (T5). Další: krok 5 (modul `protection`).
- Krok 5 hotový (2026-11-08): `altcha` 3.5.0 nainstalován; modul `protection` (`checkSolution` mimo zámek, `admitSubmission` a `recordSubmission` v transakci rezervace, tabulky `altcha_used_challenges` a `booking_submissions`, migrace 0012, práva role); `createBooking` bere `guard` (řešení ALTCHA a adresu). Kontroly: P-3 se seznamem „soubor → proměnné“, A-20 (dvě pravidla), dependency-cruiser čte `exports` balíčků; 6 nových případů v trvalém testu. Testovací klíč v `vitest.config.mts`. Testy R-18/AK1–AK3 a R-11/AK2 (opakované odeslání s použitým řešením) v `shared-protection.test.ts`.
- 60 a 61 (Tomáš 2026-11-08, po druhém názoru Codexu, scratchpad `codex-2026-11-08-test-helpers`, 21 481 tokenů): **další práce = úklid testů jako samostatný commit před krokem 6**:
  1. S-10 povolí přesně `tests/integration/support.ts` jen s `randomPhone()` a `bookingGuard()` (úloha s testovacím klíčem a cost 1; chybějící `ALTCHA_HMAC_KEY` = hned chyba, ne text „undefined“).
  2. Nové A-21 v dependency-cruiseru: support importuje jen vestavěné moduly Node.js a `altcha/lib`; support importují jen `tests/integration/*.test.ts`; `check:architecture` kontroluje i `tests/integration`.
  3. A-20 výslovně jen pro `src/` (testy smí `altcha/lib` ke stavbě úloh, `shared-protection.test.ts` i k podvrženým).
  4. Žádná obálka `createBooking`: testy volají skutečné `createBooking(..., await bookingGuard())` výslovně.
  5. Případy v trvalém testu: povolený support; jiný název/podsložka (S-10); zakázaný import v supportu (A-21); support importovaný ze `src/` (A-12) a z `e2e/` (A-21).
  6. Komentář u `randomPhone` nesmí slibovat jedinečnost (jen nepravděpodobná shoda). Playwright si pomocníka drží ve vlastním souboru (krok 6).
  Pravidlo 61 je už v projektovém `CLAUDE.md`: očekávání testu se mění jen při změně specifikace, úklid bez změny očekávání je dovolený.
- Úklid testů hotový (2026-11-09): body 1–6 výše. Odchylky: `check:architecture` prochází celé `tests/` (jinak by import supportu z `e2e/` nikdo neviděl) a A-7 proto povoluje databázi v `tests/` a `scripts/` (dřív se tam nekontrolovalo vůbec). Souběžná odeslání v `bookings` a `shared-availability` si obě ochrany připraví předem, aby začala současně. Další: krok 6. Otázky číslovat od 62.
- **Mezi krokem 5 a 6 rezervace v prohlížeči nefungují** (ověřeno Playwrightem: 5 testů rezervace padá s hláškou `PROTECTION_UNAVAILABLE`, ostatních 19 prošlo). Krok 6 přidá widget, `src/app/api/altcha/route.ts`, testovací klíč pro server Playwrightu a náhodnou hlavičku `x-forwarded-for` na běh (jinak by testy v prohlížeči z jedné adresy narazily na limit 10 za hodinu). Pro `npm run dev` si Tomáš přidá `ALTCHA_HMAC_KEY` do `.env.local` (návod v kroku 6).
- Pozor pro krok 6 a 8: `check:requirements -- --phase 5` už počítá R-08/AK1 a F-4/AK1 jako pokryté testy serveru, ale kontakt v chybové hlášce (R-08/AK1) a zobrazení adresy jen u „U klienta“ (F-4/AK1) ověří až test v prohlížeči v kroku 6/8. Další otázky číslovat od 60.
- **Produkce vrácená na `04c049b` (2026-11-09).** Push `421563f` proti oddílu Commity nasadil kroky 3–5 bez migrací a klíče a web spadl; Tomáš produkci vrátil (Instant Rollback), web ověřen. Pushe teď produkci nemění. Krok 10: po migracích a klíči (krok 9) ve Vercelu zrušit vrácení („Undo rollback“) nebo nasazení povýšit do produkce, jinak se nový kód na web nedostane (decisions.md, 2026-11-09).
- Krok 6 hotový (2026-11-09): místo bez předvolby ve formuláři služby a dne (`?misto=studio|client_home`, bez místa věta místo časů), adresa jen u klienta, poznámka, odeslané hodnoty po chybě, kontakt ve všech chybových hláškách (načtený se stránkou, T5), věta v `<noscript>`, widget `src/app/altcha-widget.tsx` (neviditelný, `auto: "onsubmit"`, bez `humanInteractionSignature`, načtený až v prohlížeči) a `src/app/api/altcha/route.ts` (`connection()`, `no-store`). Playwright: testovací klíč pro server, náhodná `x-forwarded-for` na běh, testy jdou na `?misto=studio` a přepínače hledají jen ve skupině „Čas“ (stránka má i přepínače místa). Ověřeno: Playwright 24 prošlo / 1 přeskočen (jen Vercel). Testy v prohlížeči pro F-4/AK1, F-4/AK2, F-5/AK1 a kontakt v hlášce (R-08/AK1) zatím chybí → krok 8. Po uložení akce dál čte kontakt z databáze → krok 7 (R-11/AK1). Otevřené otázky: 62 (`log.test.ts`), 64 (popisek „U klienta“). Další: krok 7.
- 62 a 64 vyřešené (2026-11-09): `log.test.ts` hledá zakázané řetězce bez náhodného `id`; klient vidí „U vás doma (přijedeme za vámi)“ (spec F-2/AK1).
- Krok 7 hotový (2026-11-09): R-10/AK1 seznam operací `bookings` v `owner.test.ts`; R-11/AK1 akce po uložení nic nečte (kontakt přichází se stránkou), test `booking-rollback.test.ts` (selhání auditu → rezervace není); R-12/AK1–AK2 `tests/e2e/booking-privacy.spec.ts` (HTML i odpověď akce bez cizích údajů, plný den jen věta). Blokace do R-12 přibudou ve fázi 6. `--phase 5` hlásí už jen F-2/AK1, F-4/AK2, F-5/AK1 (testy v prohlížeči, krok 8). Další: krok 8 (Playwright, vložené chyby, měření ALTCHA na pomalém procesoru). Otázky číslovat od 65.
- Krok 8 hotový (2026-11-09): `tests/e2e/booking-form.spec.ts` (F-2/AK1, F-4/AK1, F-4/AK2 s R-08/AK1, F-5/AK1, R-11/AK1 s výpadkem zápisu auditu přes dočasný trigger). Měření ALTCHA v decisions.md (2026-11-09), `cost` zůstává 5 000, skutečný čas ověří Tomáš na telefonu v kroku 11.
  **Vložené chyby** (skript mimo repozitář, každá vložena, testy spuštěny, soubor vrácen přes `git checkout`):
  1. limit na telefon o 1 (`>` místo `>=`) → chyceno, 8 testů (`phone.test.ts`, `shared-phone-limit`);
  2. telefon bez normalizace → chyceno (`phone.test.ts`, `bookings`, `owner`, `shared-*`);
  3. adresa uložená i u „U nás“ → chyceno (`bookings`, `shared-phone-limit`);
  4. ALTCHA bez kontroly opakovaného použití → chyceno (`shared-protection`, 2 testy);
  5. ALTCHA bez kontroly podpisu → chyceno (`shared-protection`, 2);
  6. ALTCHA bez kontroly vypršení (naší i knihovny) → chyceno (`shared-protection`, 2);
  7. bez zámku zápisu rezervací, pod kterým se počítá limit IP i limit na telefon → chyceno (`bookings`, `shared-protection`, `shared-availability`, po 1);
  8. pauza počítaná pro „U nás“ místo odeslaného místa → chyceno (`bookings`, 1);
  9. potvrzení rezervace bez přihlášení → chyceno (`owner`: Z-2/AK1, R-10/AK1);
  10. selhání zápisu auditu ignorované → chyceno (`booking-rollback`);
  11. cizí rezervace poslané do prohlížeče s nabídkou → chyceno (`booking-privacy`, 2 ze 3; plný den formulář nevykreslí). První verze chyby četla uvnitř transakce a shodila stránku vyčerpáním spojení, to se za chycení nepočítalo;
  12. chyba po uložení ukázaná jako „přijato“ → **nejdřív nechyceno** (žádný test nevyvolal chybu ukládání přes akci); doplněn test R-11/AK1 v prohlížeči, pak chyceno.
  Nálezy: (nízká) `booking-rollback` neuklízel, rezervace z vložené chyby 10 pak blokovala čas → úklid před testem (`9a65a78`); (nízká) měřicí server po `TaskStop` běžel dál a obsadil port 3100, první běh chyb 11 a 12 v Playwrightu proto neplatný, zopakováno. „Hláška přijata před uložením“ z plánu = chyba 12; „limit IP bez zámku“ a „limit na telefon bez zámku“ = jeden zámek, chyba 7. Další: krok 9 (Tomáš: klíč ALTCHA ve Vercelu, `db:setup-deployed`).
- 65 (Tomáš 2026-11-09 „ok“): review Codexem (krok 12) před nasazením. Hotovo (scratchpad `codex-2026-11-09-phase5-review`, mimo repozitář, 37 238 tokenů). Ověřeno a opraveno (`f7390ae`): (a) řešení ALTCHA, které vyprší během čekání na zámek, se pod zámkem znovu kontroluje (jinak mohl úklid jiné rezervace smazat záznam o použití a řešení by prošlo podruhé), test v `shared-protection` bez opravy padá; (b) `setup-deployed` kontroluje data před změnou hesla role a nové heslo vypíše hned (dřív se při zastavení kontrolou ztratilo). Odmítnuto: okno mezi migrací a nasazením (známé riziko, otázka 56); limit na telefon počítaný k okamžiku po zámku (záměr kvůli uzávěrce, rozdíl jen během čekání na zámek); pravidla ve schématech `contracts.ts` (architektura je tam povoluje, S-6). **Otevřené, otázka 66:** odmítnuté odeslání řešení nespotřebuje, takže jedno řešení dovolí opakovaně zkoušet obsazené časy nebo limit na telefon až 10 minut; spec R-18/AK3 přitom píše, že každé nové odeslání potřebuje nový výpočet.
- 66 (Tomáš 2026-11-09): varianta (a), spotřebovat při každém odeslání; „Ověřujeme…“ se ukáže i při druhém výpočtu. Hotovo: `admitSubmission` řešení spotřebuje hned po kontrole použití (i před limitem IP a pravidly rezervace), `recordSubmission` jen zapíše uloženou rezervaci pro limit IP. Test „odmítnutá rezervace řešení nespotřebuje“ tvrdil opak spec R-18/AK3, jeho očekávání změněno podle odpovědi 66; nové testy: odmítnutí limitem IP řešení spotřebuje, v prohlížeči oprava formuláře → znovu „Ověřujeme…“ → uloženo. Další: krok 9.
- Kroky 9–10 hotové (2026-11-09): Tomáš dal `ALTCHA_HMAC_KEY` do Vercelu (Production, typ Secret), push `421563f..0c18cf5` na jeho „push“, CI zelené (run 42622646362), Vercel sestavil, produkce zůstala na `04c049b`. `db:setup-deployed` se poprvé zastavil: 1 rezervace s telefonem mimo nový vzor (Tomášova testovací `+420123444`, 6 číslic); otázka 68 (a): Tomáš ji v Neon SQL Editoru přepsal na `777 000 001` (mimo aplikaci, bez záznamu v auditu). Pak skript prošel a Tomáš povýšil `0c18cf5` do produkce (Promote). Ověřeno zvenku: `/api/health` ok, `/api/altcha` 200 s `no-store`, stránka s volbou místa a polem adresy bez chyby, Playwright jen pro čtení 7/7. Nález (střední, Claude): CI dopoledního pushe `421563f` spadlo (5 testů rezervace mezi krokem 5 a 6, očekávané) a Claude to po pushi nezkontroloval. Další: krok 11 (Tomáš: rezervace u klienta s adresou z telefonu, doba „Ověřujeme…“, třetí rezervace na stejný telefon).
- Krok 11 hotový (2026-11-09): Tomáš z telefonu na veřejném webu udělal rezervaci u klienta s adresou, „Ověřujeme…“ trvalo pod 1 s (`cost` 5 000 potvrzený), třetí rezervace na stejný telefon odmítnuta limitem („vše ok“). Další: krok 13, schválení fáze (otázka 69).
- **Fáze 5 uzavřena (2026-11-09):** Tomáš „ano, uzavři fázi 5 a pushni“ (otázka 69); „Uzavřené fáze: 1, 2, 3, 4, 5.“ ve spec.md. Další: plán fáze 6. Otázky číslovat od 70.
- Dopady kroku 2 na další kroky: krok 5 musí odmítnout zadání bez `expiresAt` nebo s platností nad 10 min, krátký klíč, řešení z režimu `test` (`challenge: null`) a podepsat zadání vlastním `nonce` jako identitou; rozšířit P-3 a přidat A-20 do kontrol a trvalého testu. Krok 6: widget `auto: "onsubmit"`, zadání z `src/app/api/altcha/route.ts`, texty z `cs.ts` podle `statechange`, `humanInteractionSignature` vypnutý.

## Cíl

Klient si v jednom formuláři vybere místo, vyplní jméno, telefon, adresu (jen u klienta) a poznámku. Odeslání ochrání ALTCHA bez hádanky a limit odeslání na serveru. Na jeden telefon smí být přes web nejvýš 2 budoucí rezervace. Klientská část nikdy nedostane cizí údaje a nic neruší ani nemění. Bez ručního zápisu, blokací a přehledu (fáze 6).

## Požadavky fáze 5 (sloupec Fáze ve spec.md)

R-06 limit na telefon, R-08 český telefon, R-09 adresa jen u klienta, R-10 klient nic neruší, R-11 hláška až po uložení, R-12 žádné cizí údaje, R-18 ochrana proti robotům, F-2 výběr místa, F-4 formulář, F-5 odeslání s ALTCHA. Žádný z nich zatím nemá kritérium ani test (`npm run check:requirements -- --phase 5`: 10 problémů, 2026-11-08).

## Výchozí stav (ověřeno v kódu 2026-11-08)

- Místo je pevné: `WEB_LOCATION = "at_home"` v `src/modules/bookings/api.ts`. Hodnoty v databázi `at_home` / `at_client` (kontrola `bookings_location_known`).
- Formulář posílá službu, den, čas, jméno, telefon a `formToken`. Adresa ani poznámka v tabulce `bookings` nejsou.
- Telefon klienta kontroluje volný vzor `^\+?[0-9 ]{9,20}$` (`src/modules/bookings/contracts.ts`). Kontaktní telefon v nastavení už má český formát (`src/modules/settings/contracts.ts`, fáze 4, T9).
- Kontaktní telefon se načítá z databáze až po úspěšném uložení (`src/app/actions.ts`). Chybové hlášky klienta kontakt neobsahují.
- Formuláře fungují bez JavaScriptu (serverové akce, GET formulář pro službu a den).
- ALTCHA ani omezení počtu odeslání v kódu nejsou. Modul `protection` je v seznamu modulů (architecture.md), ale složka neexistuje. V decisions.md je `altcha 3.5.0` „až ve fázi 5“; `npm view altcha version` dnes vrací 3.5.0, serverová knihovna `altcha-lib` 2.8.0 (2026-11-08, ověřím v kroku 2, kterou z nich server potřebuje).
- Souběh rezervací řadí zámek `lockAvailabilityWrites` (fáze 4), počítání limitu na telefon pod ním je tedy bezpečné i pro dvě současná odeslání.

## Otázky pro Tomáše

50. **Kritéria a rozsahy.** Souhlasíš s kritérii v tabulce níže, včetně čísel? **Návrh:** ano. Čísla, která spec neurčuje a navrhuji je já:
    - Adresa 5–200 znaků, poznámka 0–500 znaků, jméno zůstává 1–100.
    - Telefon: nepovinné `+420`, pak 9 číslic (první není 0), mezery mezi trojicemi povolené. Stejný vzor jako kontaktní telefon. `00420` a cizí čísla neprojdou (spec: „jen český“).
    - Limit na telefon nastavitelný 1–10, výchozí 2 (kap. 8).
    - Omezení odeslání: jedna IP adresa nejvýš 10 rezervací za hodinu. Počítají se jen odeslání s platnou ALTCHA, ne chyby ve formuláři, aby se senior, který třikrát špatně napíše telefon, nezablokoval.
51. **Místo bez předvolby.** Místo mění volné časy (pauza na přesun, R-02), takže se musí vybrat před dnem a časem. Když bude předvolené „U nás“, senior, který chce masáž doma, ho snadno přehlédne a rezervuje bez adresy na špatné místo. **Návrh:** pořadí služba → místo → den → časy, místo bez předvolby; dokud není vybrané, časy se nezobrazí, jen věta „Vyberte, kde masáž proběhne“.
52. **Hláška o limitu prozradí cizí rezervace.** Kdo zadá cizí telefon, z hlášky „Na toto číslo už nejde rezervovat další termín“ pozná, že majitel čísla má aspoň 2 budoucí rezervace. Jméno, čas ani službu nepozná. Úplně se tomu vyhnout nejde: rezervaci buď odmítnu (a tím to prozradím), nebo přijmu (a limit neplatí). **Návrh:** přijmout to jako zbytkové riziko, hláška bez čísel („Přes web už na toto číslo další termín rezervovat nejde. Zavolejte prosím na …“) a zapsat do spec kap. 15 (před ostrým provozem). Napadá mě i varianta, že limit hlídá jen majitelka v přehledu (fáze 6), ale to odporuje R-06.
53. **Bez JavaScriptu rezervace nepůjde.** ALTCHA počítá úlohu v prohlížeči, bez JavaScriptu ji nikdo nevyřeší. Dnes formulář funguje i bez něj. **Návrh:** přijmout; bez JavaScriptu formulář ukáže větu „Rezervace přes web potřebuje zapnutý JavaScript. Objednat se můžete i telefonicky na …“. Výběr služby, místa a dne zůstane bez JavaScriptu funkční.
54. **Tajný klíč ALTCHA.** Server podepisuje zadání ALTCHA tajným klíčem (HMAC), aby robot nemohl poslat vlastní, snadné zadání. Co to je: náhodný řetězec 32 bajtů. Kde bude: proměnná prostředí `ALTCHA_HMAC_KEY` ve Vercelu a v `.env.local` (Git ji nevidí, gitleaks ji hlídá); pro testy a CI pevný testovací klíč, který nic nechrání. Co hrozí při úniku: útočník si sám podepíše snadná zadání a ALTCHA přestane brzdit roboty; zůstane omezení odeslání na IP. Data nikdo nezíská. Náprava: vygenerovat nový klíč a nahradit ho ve Vercelu. **Návrh:** klíč vygeneruješ ty příkazem, který připravím (vypíše ho jen do tvého okna), a vložíš ho do Vercelu v kroku 9. Já ho neuvidím.

### Kritéria k doplnění do spec.md (otázka 50)

| ID | Kritérium | Fáze |
|---|---|---|
| F-2/AK1 | Klient vybere místo „U nás“ nebo „U klienta“; nabízené časy počítají s pauzou podle zvoleného místa (u klienta po masáži u nás 9:00–10:00 a pauze na přesun 30 se nabídne nejdřív 10:30). Bez zvoleného místa se časy nezobrazí (otázka 51). | 5 |
| F-2/AK2 | Odeslání s místem, které klient nevybral nebo které neexistuje, neprojde; uložená rezervace má místo, které klient zvolil. Server ověří čas podle odeslaného místa: čas nabídnutý pro „U nás“ a odeslaný s „U klienta“, kde pauza na přesun nestačí, neprojde (Codex 2026-11-08). | 5 |
| F-4/AK1 | Formulář má jméno, telefon, poznámku a u místa „U klienta“ i adresu; u „U nás“ se adresa nezobrazí a server ji neuloží, ani když přijde. | 5 |
| F-4/AK2 | Když se rezervace neuloží, formulář ukáže hlášku a hodnoty, které klient odeslal (jméno, telefon, adresa, poznámka), ne prázdná pole. | 5 |
| F-5/AK1 | ALTCHA se vyřeší sama bez kliknutí na hádanku; během výpočtu formulář ukazuje „Ověřujeme…“. | 5 |
| R-06/AK1 | S limitem 2: třetí budoucí rezervace na stejný telefon (čekající nebo potvrzená) neprojde; zrušená ani minulá rezervace se nepočítá. Budoucí = začátek je později než okamžik odeslání; probíhající masáž se nepočítá. | 5 |
| R-06/AK2 | Telefon se porovnává bez ohledu na zápis: `+420 777 123 456` a `777123456` jsou stejné číslo. | 5 |
| R-06/AK3 | Dvě současná odeslání na stejný telefon, když zbývá místo na jednu: uloží se právě jedno. | 5 |
| R-06/AK4 | Majitelka nastaví limit 1 až 10; 0 a 11 se neuloží, ani přímo v databázi. Změna se projeví u dalšího odeslání a zapíše se do auditního logu. Snížení pod počet, který už číslo má, existující rezervace nezruší, jen další neprojde. | 5 |
| R-08/AK1 | Projde `777123456`, `777 123 456`, `+420777123456`, `+420 777 123 456`; neprojde 8 ani 10 číslic, `00420…`, `+421…`, první číslice 0, písmena. Chybná hláška obsahuje kontaktní telefon majitelky. | 5 |
| R-09/AK1 | U místa „U klienta“ neprojde prázdná adresa ani adresa jen z mezer nebo kratší než 5 znaků; 200 znaků projde, 201 ne. Jméno 1–100 znaků povinné vždy, poznámka nepovinná do 500 znaků. Délky hlídá aplikace i databáze. | 5 |
| R-10/AK1 | Každá operace, která mění existující rezervaci, vyžaduje přihlášení majitelky; bez něj vrátí chybu a nic nezmění. Seznam operací modulu `bookings` hlídá test (nová operace bez zápisu do seznamu test shodí). | 5 |
| R-11/AK1 | Hláška o přijetí rezervace se ukáže jen po potvrzeném uložení. Když se uložení vrátí zpět (výpadek databáze před potvrzením, selhání zápisu auditu), klient uvidí srozumitelnou hlášku s kontaktním telefonem a rezervace v databázi není. Po uložení už akce nic z databáze nečte, takže uloženou rezervaci neohlásí jako chybu. Když se ztratí jen odpověď po potvrzeném uložení, řeší to R-11/AK2 (Codex 2026-11-08). | 5 |
| R-11/AK2 | Opakované odeslání téhož formuláře po chybě nebo výpadku nevytvoří druhou rezervaci a vrátí tu uloženou (navazuje na F-6/AK3), i když je jeho ALTCHA už spotřebovaná nebo prošlá. | 5 |
| R-12/AK1 | Stránka s nabídkou (HTML i data pro prohlížeč) a odpověď serverové akce neobsahují jméno, telefon, adresu, poznámku, službu ani čas cizí rezervace nebo blokace; obsazený čas v ní není ani skrytý. Test používá jednoznačné testovací údaje a obsazený čas volí tak, aby se nekryl s žádným volným časem dne. | 5 |
| R-12/AK2 | Den bez volného času ukáže jen „V tento den není volný termín“, bez důvodu; hláška při obsazeném nebo nedostupném čase cizí údaje neobsahuje. | 5 |
| R-18/AK1 | Odeslání bez ALTCHA, s neplatným, prošlým nebo už jednou použitým řešením server odmítne a nic neuloží. | 5 |
| R-18/AK2 | Jedno řešení ALTCHA uloží nejvýš jednu rezervaci, i když přijde dvakrát současně s různým `formToken` nebo v jiném zápisu (Codex 2026-11-08). | 5 |
| R-18/AK3 | Z jedné IP adresy se během hodiny uloží nejvýš 10 rezervací; jedenácté odeslání server odmítne s hláškou a kontaktem, po hodině projde. Počítají se jen uložené rezervace, ne odmítnutá odeslání (obsazený čas, limit na telefon, chyba ve formuláři); ta brzdí ALTCHA, protože každé nové odeslání potřebuje nový výpočet. Ani souběžná odeslání limit nepřekročí. | 5 |
| L-1/AK5 | Vytvoření rezervace zapíše do auditu i místo; změna limitu na telefon se zapíše jako změna pravidel (navazuje na L-1/AK4). | 5 |

## Technická rozhodnutí (Claude; druhý názor Codexu v kroku 1)

- **T1 Názvy míst:** dnešní `at_home` znamená „u nás“, ale čte se jako „u klienta doma“. Původní návrh: migrace přejmenuje hodnoty na `studio` a `client_home` (příklad ze spec, kap. 11, zásada 6). **Codex 2026-11-08 (ověřeno v kódu):** stará verze mezi migrací a nasazením nové hodnoty nezná: zápis `at_home` kontrola odmítne a `client_home` porovná jen s `at_client` (`availability.ts:109`), takže by nabídla časy bez pauzy na přesun. **Otázka 56 (Tomáš 2026-11-08): `studio` a `client_home`,** jedna migrace se stejným postupem jako ve fázi 4 (migrace a hned push). `db:setup-deployed` před migrací ověří, že žádná rezervace nemá `at_client`, jinak skončí bez změny; pak stará verze v okně před nasazením nenabídne časy bez pauzy na přesun. Texty „U nás“ / „U klienta“ zůstávají v cs.ts.
- **T2 Telefon (R-08, R-06/AK2):** jedna funkce v `domain/` modulu `bookings` převede telefon na tvar `777 123 456`; ten se ukládá a podle něj se počítá limit. Vzor sdílí se `settings` (kontakt) jen tak, že `settings` dostane stejné pravidlo; moduly si nesahají do vnitřních souborů (A-pravidla), přesné umístění rozhodnu podle architecture.md v kroku 3. `db:setup-deployed` před migrací spočítá staré rezervace s telefonem, který novému vzoru neodpovídá, a při nálezu skončí bez změny (stejný postup jako ve fázi 4, T4). **Codex 2026-11-08:** migrace navíc převede všechny platné staré zápisy na tvar `777 123 456` a kontrola v databázi pak jiný tvar nepřijme; jinak by se stará rezervace `+420777123456` do limitu nezapočítala.
- **T3 Adresa a poznámka (R-09, F-4):** sloupce `customer_address` (prázdný u `studio`, povinný u `client_home`, kontrola v databázi) a `note` v `bookings`. Délky ve znacích v Zod i v databázi (`char_length`), stejně jako ve fázi 4.
- **T4 Limit na telefon (R-06):** sloupec `max_bookings_per_phone` v `booking_rules` (1–10, výchozí 2), formulář pravidel a audit `rules.updated`. Počítá se pod zámkem `lockAvailabilityWrites` dotazem „budoucí čekající nebo potvrzené se stejným telefonem“. Počítají se všechny rezervace v tabulce; jiné než webové zatím neexistují (ruční zápis je fáze 6 a R-07 tam limit dovolí porušit).
- **T5 Kontakt v chybových hláškách (R-08, R-11):** stránka s formulářem kontaktní telefon načte při zobrazení a předá ho formuláři. Chybová hláška ho vezme odtud, nemusí sahat do databáze, která může být zrovna nedostupná (R-11/AK1).
- **T6 Modul `protection` (R-18):** nový modul ze seznamu ve spec. ALTCHA: server vydá zadání podepsané klíčem `ALTCHA_HMAC_KEY`, ověří řešení a uloží identitu zadání (podepsaný náhodný řetězec ze zadání, ne celé odeslané řešení) do tabulky použitých řešení do vypršení zadání; unikátní klíč v databázi a zápis ve stejné transakci jako rezervace zaručí, že jedno řešení uloží nejvýš jednu rezervaci (R-18/AK2, Codex 2026-11-08). Omezení odeslání: tabulka uložených rezervací podle IP, zápis a počítání pod zámkem dostupnosti ve stejné transakci (limit přihlášení v `auth` zámek nemá, vzorem tedy není). Na Vercelu nejde držet stav v paměti, proto databáze. IP bere existující `clientAddress()` (`request-guard.ts`); jeho předpoklad o hlavičce `x-forwarded-for` na Vercelu je jen v komentáři, v kroku 2 ho ověřím v dokumentaci Vercelu a zapíšu do decisions.md. Klíč čte jen jeden soubor modulu `protection`; pravidlo P-3 v architecture.md se v kroku 2 rozšíří o `ALTCHA_HMAC_KEY` v tomto jednom souboru, jinak kontrola architektury neprojde (Codex 2026-11-08). Konkrétní knihovnu a API ověřím v kroku 2 (Context7, `npm view`).
- **T7 Pořadí kontrol v odeslání (upraveno, Codex 2026-11-08):** Origin (Z-3) → vstup (Zod) → zámek → stejný `formToken` vrátí uloženou rezervaci (F-6/AK3, R-11/AK2), bez kontroly ALTCHA → podpis a platnost ALTCHA, řešení dosud nepoužité, limit IP (`protection`) → služba, místo, čas, limit na telefon → uložení rezervace, spotřebování řešení, záznam pro limit IP a audit v jedné transakci. Původní pořadí (ALTCHA před `formToken`) by opakované odeslání po ztracené odpovědi odmítlo jako použité řešení. Vrácení uložené rezervace bez ALTCHA nic neprozradí: `formToken` je náhodný a zná ho jen ten, kdo formulář odeslal.
- **T8 R-10 jako kontrola skriptem:** test vypíše veřejné operace modulu `bookings` a porovná je se seznamem povolených; u každé operace, která mění existující rezervaci, ověří odmítnutí bez přihlášení. Seznam povoleného, ne hledání zakázaného (architecture.md).
- **T9 R-12 test:** Playwright načte nabídku dne s cizí rezervací a blokací a v odpovědi serveru (HTML i data serverových komponent) hledá jméno, telefon, adresu, poznámku a obsazené časy. Vložená chyba: posílat do prohlížeče celý seznam rezervací dne.

## Hotovo, když (kontroluje skript, ne dojem)

1. `npm run check` zelený lokálně i v CI, uzavřené fáze 1–4 dál procházejí.
2. `npm run check:requirements -- --phase 5` projde.
3. Integrační testy pod rolí aplikace: limit na telefon i při souběhu, adresa a délky odmítnuté i databází, použité řešení ALTCHA odmítnuté.
4. Playwright lokálně: klient vybere místo, vyplní formulář včetně adresy, ALTCHA proběhne sama, rezervace se uloží; R-12 v odpovědi serveru.
5. Vložené chyby (limit o 1, telefon bez normalizace, adresa u „U nás“ uložená, ALTCHA bez kontroly opakovaného použití, ALTCHA bez kontroly podpisu, ALTCHA bez kontroly vypršení, limit IP bez zámku, limit na telefon bez zámku, pauza počítaná podle místa z nabídky místo odeslaného, změna rezervace bez přihlášení, audit mimo transakci rezervace, cizí rezervace v datech stránky, hláška „přijata“ před uložením) nějaký test chytí; vypíšu všechny provedené a výsledek.
6. Na veřejné adrese projdou testy jen pro čtení a Tomáš ručně ověří rezervaci u klienta s adresou.

## Kroky

| # | Krok | Typ | Co se děje | Hotovo, když |
|---|---|---|---|---|
| 1 | Rozhodnutí a kritéria | čeká na Tomáše | Odpovědi 50–54, druhý názor Codexu k T1–T9, kritéria do spec.md. | Kritéria ve spec.md, rozhodnutí v tomto plánu |
| 2 | Dokumentace | ověřování | Context7: ALTCHA (server i widget, automatické řešení, vypršení, identita zadání), Next.js (serverová akce s chybou a odeslanými hodnotami, data serverových komponent pro R-12), Zod, PostgreSQL. Vercel: hlavička `x-forwarded-for`. `npm view` u nových balíčků. | Fakta v decisions.md, knihovny a P-3 (`ALTCHA_HMAC_KEY`) doplněné do architecture.md |
| 3 | Telefon, místo, adresa, poznámka | práce | Migrace (názvy míst, sloupce, kontroly), normalizace telefonu, kontrola starých dat v `db:setup-deployed`. | Integrační testy R-08, R-09, F-2/AK2; commit |
| 4 | Limit na telefon | práce | Sloupec v pravidlech, počítání pod zámkem, formulář pravidel, audit. | Testy R-06/AK1–AK4, L-1/AK5; commit |
| 5 | Modul `protection` | práce | ALTCHA (zadání, ověření, použitá řešení), limit odeslání na IP, práva role. | Testy R-18/AK1–AK2; commit |
| 6 | Klientský formulář | práce | Místo bez předvolby, adresa jen u klienta, poznámka, ALTCHA, odeslané hodnoty po chybě, kontakt v hláškách, věta bez JavaScriptu. | Build projde; commit |
| 7 | R-10, R-11, R-12 | práce | Seznam operací `bookings`, selhání uložení s hláškou, kontrola dat stránky. | Testy R-10/AK1, R-11, R-12; commit |
| 8 | Testy a kontrola | ověřování | Playwright lokálně, `--phase 5`, vložené chyby. | Vše zelené, vložené chyby chycené |
| 9 | Klíč a databáze na internetu | čeká na Tomáše | Tomáš vygeneruje `ALTCHA_HMAC_KEY` a vloží ho do Vercelu; `npm run db:setup-deployed`. | Skript skončí ✔, proměnná ve Vercelu |
| 10 | Push a nasazení | čeká na Tomáše | Push na „push“, CI, Vercel; zrušit vrácení produkce na `04c049b` (Undo rollback), jinak se nasazení na web nepřiřadí. | CI zelené, Vercel nasadil |
| 11 | Ověření na internetu | čeká na Tomáše | Testy jen pro čtení; Tomáš udělá rezervaci u klienta s adresou a zkusí třetí rezervaci na stejný telefon. | Testy projdou, Tomáš potvrdí |
| 12 | Review Codexem | ověřování | Ochrana, limit, únik dat (R-12), odchylky od spec, nadbytečný kód. | Žádný otevřený nález vysoké závažnosti |
| 13 | Schválení fáze | hotovo | Shrnutí, důkazy, `--phase 5`. | Tomášovo OK, „Uzavřené fáze: 1, 2, 3, 4, 5.“ |

## Commity

Lokální commit po každém kroku 3–7 se zelenou kontrolou. Push až po kroku 9 (kód potřebuje migrace a klíč ALTCHA).

## Rizika

- Mezi migrací na Neonu a nasazením kódu stará verze neumí nové hodnoty míst a telefonu (T1, T2). Otázka 56: jedno okno jako ve fázi 4 (migrace a hned push); rezervace na webu v něm selžou s hláškou a telefonem, Tomáš mezitím rozvrh ani rezervace nemění.
- ALTCHA na pomalém telefonu seniora může počítat několik sekund. Obtížnost nastavím tak, aby výpočet na běžném telefonu trval do 1–2 s; ověřím v kroku 8 (zpomalení procesoru v Playwrightu), číslo zapíšu do decisions.md.
- Za jednou IP adresou může být víc lidí (domov seniorů, mobilní operátor). Limit 10 za hodinu na rezervace s platnou ALTCHA by je neměl zasáhnout; otázka 50.
- Staré rezervace na Neonu mají telefon ve volném formátu z fáze 2–4. Když neprojde novým vzorem, migrace se zastaví (T2) a rozhodneme, co s ním.

## Čas (jen pro nás)

| Krok | Začátek | Konec | Poznámka |
|---|---|---|---|
| | | | |

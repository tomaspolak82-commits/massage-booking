# Plán fáze 6: Správa

Diagram: [plan-phase-6.html](plan-phase-6.html)

## Kde navázat (stav 2026-11-09)

- Plán napsán, čeká na odpovědi 70–81 (krok 1), pak kritéria do spec.md. Otázky číslovat od 82.
- Odpovědi (Tomáš 2026-11-09): 70, 71, 73, 74, 76, 77, 79 (a i b), 80, 81 souhlas. **72 ne:** rezervace zapsané majitelkou se do limitu na telefon nepočítají („pak by si už klient nemohl nic udělat, pokud by měl něco naplánované třeba na rok“). Důsledek: rezervace potřebuje údaj o původu (`source`: `web` / `owner`, nastaví se při vzniku a úpravou se nemění), limit počítá jen `web`. Operace majitelky limit nekontrolují vůbec (R-06 omezuje jen odeslání přes web), `PHONE_LIMIT` proto mezi upozorněními R-07 není. **75:** Tomáš se ptá na názor Claude → otázka 82. Zbývá jen 82, pak kritéria do spec.md.
- **82 (Tomáš 2026-11-09): varianta (d)**, „jen uvést, co se změnilo“. Audit rezervací osobní údaje neukládá, jméno se ve výpisu doplní z rezervace, po smazání „smazaná rezervace“. Funkce s právy vlastníka (T6 v původní podobě, otázka 75 a) se nedělá. Kritéria M-11 a T6 upravena. Další: kritéria do spec.md.
- Tomáš 2026-11-09 k 82: mazání v auditním logu by v ostrém provozu muselo jít přes oddělená práva a se souhlasem majitele → spec kap. 15, bod 8.
- **Krok 1 hotový (2026-11-09):** 26 kritérií ve spec.md pod svými požadavky. Upravené texty: R-06 (i uzavřená fáze 5, odpověď 72), R-07, M-10, M-11, L-1 (i uzavřená fáze 2, odpověď 82), Pojmy (kdo zrušil, původ). Kap. 15 bod 8, kap. 17 řádek 2026-11-09. `check:requirements`: fáze 1–5 ok, `--phase 6` 14 problémů (jen chybějící testy). Další: krok 2 (dokumentace). Otázky číslovat od 83.
- **Krok 2 hotový (2026-11-09):** decisions.md: Next.js 16.4.5 `params` (Promise, uvnitř `<Suspense>`, bez `generateStaticParams`, `notFound()`), PostgreSQL `jsonb - text[]` a `?|` (ověřeno dotazem na lokální 18.6), rozhodnutí o auditu bez osobních údajů a o stránkách s ID. architecture.md: operace přes rezervace a nastavení (T5), audit bez osobních údajů a skládání výpisu v `app/`, uzavřený výčet akcí auditu, rozšířený seznam operací pod zámkem. Bezpečnost funkce `SECURITY DEFINER` z původního kroku 2 odpadla (odpověď 82). Nová A- ani S-pravidla nejsou potřeba: nové stránky jsou v `app/`, nové operace v existujících souborech modulů. Další: krok 3 (přehled a lišta). Otázky od 83.
- 78 (Tomáš 2026-11-09 „druhý názor prosím“): hotovo (scratchpad `codex-2026-11-09-phase6-plan`, mimo repozitář, 49 670 tokenů). Nálezy ověřené v kódu a v dokumentaci PostgreSQL 18 (Context7, CREATE FUNCTION, „Writing SECURITY DEFINER Functions Safely“), promítnuté do T2, T3, T6, T8, nového T11, kritérií a otázek 80–81 (značka „Codex 2026-11-09“). T5 (blokace a rozvrh přes `bookings`) Codex považuje za správnou hranici.

## Cíl

Majitelka má přehled dne a týdne s lištou čekajících rezervací, v detailu rezervaci potvrdí, zruší, upraví nebo smaže, zapíše rezervaci ručně, blokuje hodiny a dny, hromadně zruší rezervace při nemoci a prohlíží čitelný auditní log. Aplikace ji upozorní, když blokace nebo nový rozvrh zasáhne existující rezervace, a nic sama neruší. Bez kartotéky (fáze 7) a bez vzhledu (fáze 8).

## Požadavky fáze 6 (sloupec Fáze ve spec.md)

R-07 ruční zápis smí porušit R-03 až R-06, R-14 blokace přes rezervace, R-17 nepotvrzená se neruší sama, M-1 lišta čekajících, M-2 denní a týdenní přehled (M-2/AK2), M-3 detail (M-3/AK2, M-3/AK3), M-4 ruční zápis, M-5 blokace, M-9 auditní log, M-10 rozvrh přes rezervace, M-11 smazání, M-12 hromadné zrušení, L-3 uložení a prohlížení auditu. `npm run check:requirements -- --phase 6`: 13 problémů (2026-11-09). Kromě M-2/AK2 a M-3/AK2–AK3 nemá žádný z nich kritérium.

## Výchozí stav (ověřeno v kódu 2026-11-09)

- `/sprava` ukazuje holý seznam všech rezervací s tlačítkem Potvrdit (`admin-section.tsx`, M-2/AK1 a M-3/AK1 z fáze 2). Detail, zrušení ani úprava neexistují.
- `bookings` nabízí `bookingOptions`, `createBooking`, `listBookings` a `confirmBooking`. Role `massage_runtime` má na `bookings` jen `SELECT, INSERT, UPDATE`, mazat nesmí (`scripts/db/runtime-grants.sql`).
- Stav rezervace: `pending`, `confirmed`, `cancelled`. Údaj „kdo zrušil“ ze spec (kap. 4, Pojmy) v tabulce chybí.
- Tabulka `blocks` (vlastní ji `settings`) už existuje a nabídka ji čte (`listBlocks`). Zapisovat do ní nejde: role má jen `SELECT`, operace pro zápis není.
- `audit_log`: `occurred_at, action, actor, entity_id, before, after`. Role do něj smí jen přidávat a číst. Index podle data a typu chybí (L-3). Akce jsou volný text, v kódu jich je 8 (`booking.created`, `booking.confirmed`, `service.*`, `schedule.updated`, `rules.updated`, `contact.updated`). `booking.created` ukládá jméno klienta.
- Limit na telefon (R-06) počítá všechny budoucí nezrušené rezervace v tabulce bez ohledu na původ (plán fáze 5, T4).
- `bookings` volá `settings` (`getAvailabilitySettings`, `listBlocks`). Cesta zpět by byla kruh (A-6).

## Otázky pro Tomáše

70. **Ruční zápis je hned potvrzený.** Majitelka zapisuje rezervaci, kterou s klientem domluvila po telefonu, takže není co potvrzovat. **Návrh:** ruční zápis se uloží jako `potvrzená`. Audit ho zapíše s tím, že ho vytvořila majitelka.
71. **Pauza na přesun (R-02) při ručním zápisu a úpravě.** R-07 dovoluje porušit R-03 až R-06, R-02 v tom výčtu není. Doslova tedy majitelka nesmí zapsat masáž u klienta 20 minut po jiné, i když ví, že klient bydlí o dům dál. Překryv (R-01) je fyzicky nemožný, kdežto pauza je odhad. **Návrh:** rozšířit R-07 na „R-02 až R-06“, s upozorněním. Je to změna spec, proto se ptám.
72. **Ruční rezervace a limit na telefon.** Limit (R-06) platí „přes web“. Má se do něj počítat i rezervace, kterou zapsala majitelka? **Návrh:** ano, počítat všechny, jako dnes. Limit chrání majitelku před zahlcením jedním číslem. Klient se dvěma ručními rezervacemi si třetí přes web nezarezervuje, zavolá. Nic se nemění v kódu ani ve spec, jen to zapíšu do R-06/AK1.
73. **Upozornění a potvrzení jako krok před uložením.** R-07, R-14 a M-10 chtějí upozornění, M-11 a M-12 chtějí otázku před provedením. **Návrh:** jeden vzor pro všech pět: první odeslání nic neuloží a ukáže upozornění se seznamem a tlačítkem „Přesto uložit“ (nebo „Smazat“, „Zrušit vše“). Druhé odeslání server zkontroluje znovu pod zámkem. Když se mezitím něco změnilo (třeba přibyla rezervace), ukáže nový seznam a zeptá se znovu. Bez vyskakovacího okna prohlížeče (`confirm()`): funguje bez JavaScriptu, dá se ovládat klávesnicí a Playwright ho testuje stejně jako jiný formulář.
74. **Kdo zrušil.** Spec (kap. 4) chce u zrušené rezervace údaj, kdo zrušil, ale klient přes web nic neruší (R-10). Ruší vždy majitelka, buď na přání klienta (telefon, SMS), nebo sama. **Návrh:** nový sloupec `cancelled_by` s hodnotami `client` a `owner`. Při zrušení majitelka vybere „Na přání klienta“ / „Ruším já“ bez předvolby. Hromadné zrušení (M-12) zapíše `owner`. Ukáže se v detailu a v auditu. Dnešní zrušené rezervace (jestli nějaké jsou) dostanou v migraci `owner`.
75. **Smazání a auditní log (M-11).** M-11 chce z dřívějších auditních záznamů smazané rezervace odstranit jméno, telefon, adresu a poznámku. Role aplikace ale do auditu smí jen přidávat (rozhodnutí z fáze 2). Možnosti:
    - (a) **Návrh:** databázová funkce `scrub_booking_audit(id)`, která běží s právy vlastníka tabulky (`SECURITY DEFINER`). Umí jen jedno: v záznamech `booking.*` dané rezervace smaže pole s osobními údaji. Role aplikace dostane právo funkci spustit, `UPDATE` na `audit_log` dál nemá. Kdo ovládne aplikaci, může osobní údaje z auditu jen mazat, nic přepsat ani podvrhnout.
    - (b) Právo `UPDATE` jen na sloupce `before` a `after`. Je to jednodušší, ale kdo ovládne aplikaci, může přepsat celou historii.
    - (c) Do auditu vůbec nezapisovat osobní údaje, jen ID rezervace. Majitelka by v logu neviděla, čí rezervace to byla (L-1 chce srozumitelný výpis).
    Bezpečnost funkce s právy vlastníka ověřím v kroku 2 v dokumentaci PostgreSQL a Neonu. **Codex 2026-11-09:** aplikace smí do auditu dál přidávat záznamy, takže „nic nepodvrhne“ v (a) neplatí. Platí jen, že nic nepřepíše. Funkce smí vyčistit jen rezervaci, která už neexistuje (podrobnosti T6).
80. **M-10: které rezervace (Codex 2026-11-09).** Spec mluví o „existujících“ rezervacích, kritérium v mém prvním návrhu jen o budoucích. Rozvrh je týdenní, takže jeho změna by „zasáhla“ i všechny minulé rezervace v daný den týdne. Takové upozornění by bylo k ničemu. **Návrh:** upozornit na čekající a potvrzené rezervace, které ještě neskončily (i probíhající). Proběhlé rezervace vynechat a zapsat to do M-10 jako upřesnění.
81. **Smazaná rezervace a opakované odeslání (Codex 2026-11-09, ověřeno v `bookings/api.ts:107`).** Smazáním zmizí i náhodný `formToken`, podle kterého server pozná opakované odeslání téhož formuláře (R-11/AK2). Když klient (nebo vtipálek) po smazání pošle formulář znovu, server ho bere jako nové odeslání. S už použitou ALTCHA neprojde. S novou projde jen jako úplně nová rezervace přes všechny kontroly, tedy totéž, co by šlo udělat novým formulářem. **Návrh:** přijmout a zapsat do M-11 („po smazání se opakované odeslání bere jako nové“). Uchovávat token smazané rezervace by znamenalo novou tabulku kvůli případu, který nic neobchází.
76. **Kde leží blokace a změna rozvrhu (architektura).** Blokace (R-14) a změna rozvrhu (M-10) vlastní `settings`, ale potřebují vypsat dotčené rezervace z `bookings`. Ten už volá `settings`, cesta zpět by byla kruh (A-6). **Návrh:** operace „ulož blokaci“ a „ulož rozvrh“ nabídne `bookings`, protože spec mu dává pravidla R-01 až R-17 včetně R-14. Otevře transakci, vezme zámek dostupnosti, najde dotčené rezervace a uloží přes `settings` funkcemi s předanou transakcí (`addBlock(tx, …)`, `removeBlock(tx, …)`, `replaceSchedule(tx, …)`), stejně jako dnes `getActiveService(tx, …)`. Tabulky a kontroly zůstanou v `settings`. Výpočet hranic dne v pražském čase (celodenní blokace, i ve dnech přechodu času) zůstane v `bookings/domain/prague-time.ts`.
77. **Co jde upravit (M-3/AK3).** **Návrh:** u čekající a potvrzené rezervace jde změnit služba, místo, den a čas, jméno, telefon, adresa a poznámka. Změna času, služby nebo místa projde stejnými kontrolami jako ruční zápis (R-07, upozornění, překryv nikdy). Při změně služby se uloží nový snímek služby (R-13), jinak zůstane původní. Zrušenou rezervaci nejde potvrdit, upravit ani obnovit, na tentýž čas jde zapsat novou. Smazat (M-11) jde v každém stavu. Minulé rezervace jde upravit a zrušit (oprava záznamu).
78. **Druhý názor Codexu** na T1–T10 a kritéria před zápisem do spec. **Návrh:** ano, jako ve fázi 5. Nejvíc mě zajímá otázka 75 (funkce s právy vlastníka), 76 (hranice modulů) a souběh úprav.
79. **Rozsah L-3 a nasazení.** (a) L-3 chce filtr auditu i podle klienta, ale klienti (kartotéka) vzniknou až ve fázi 7. **Návrh:** kritérium „filtr podle klienta“ s fází 7 ve vlastním řádku (spec, kap. 5 to dovoluje). Technický log (druhá věta L-3) je vyřešený v kap. 15, bod 6 (Vercel Hobby drží logy 1 hodinu), kritérium pro něj nepřidám. (b) **Návrh:** jedno nasazení na konci, jako ve fázi 5 (migrace → push → kontrola). Dvě menší nasazení snižují riziko, ale znamenají dvakrát tvoje kroky v Neonu a Vercelu.
82. **Osobní údaje v auditu (navazuje na 75).** Claude doporučuje novou variantu (d): auditní záznamy rezervací osobní údaje vůbec neukládají. Jméno klienta se ve výpisu auditu doplní z tabulky rezervací, dokud rezervace existuje. Po smazání se ukáže „smazaná rezervace“. U úpravy jména, telefonu, adresy nebo poznámky audit zapíše jen „telefon změněn“ bez hodnot, stejně jako L-1 už dnes chce u soukromých poznámek. Staré záznamy `booking.created` se jménem jednorázově vyčistí migrace, která běží pod správcem. Pro (d): M-11 je splněné samo, nevznikne žádná funkce s právy vlastníka (méně kódu a žádné citlivé místo) a v databázi je méně osobních údajů (pomůže i GDPR, kap. 15). Proti: majitelka v auditu neuvidí původní hodnotu („telefon 777 111 222 → 777 333 444“), jen že se změnila. Pro L-1 („stav před a po“) to znamená výjimku pro osobní údaje, proto rozhoduješ ty. **Návrh:** (d). Když chceš v auditu vidět staré hodnoty, pak (a).

### Kritéria k doplnění do spec.md (otázky 70–82)

| ID | Kritérium | Fáze |
|---|---|---|
| R-06/AK5 | Do limitu se počítají jen rezervace odeslané přes web; rezervace zapsané majitelkou ne, ani když je majitelka později upraví. Operace majitelky limit nekontrolují (otázka 72, Tomáš: ne). | 6 |
| R-07/AK1 | Ruční zápis nebo úprava mimo mřížku (9:15 při intervalu 30), mimo pracovní dobu, v zavřený den, na dnešek nebo po uzávěrce, za nejzazším termínem nebo s kratší pauzou (otázka 71) neprojde hned: aplikace vyjmenuje porušená pravidla a uloží až po potvrzení. Bez porušení se uloží bez upozornění. | 6 |
| R-07/AK2 | Ruční zápis nebo úprava, která se překryje s jinou čekající nebo potvrzenou rezervací nebo s blokací, neprojde ani po potvrzení; databáze odmítne překryv dvou rezervací i tak (R-01/AK6). | 6 |
| R-07/AK3 | Upozornění se kontroluje znovu při potvrzení: když mezitím přibyla rezervace, která čas překryje, neuloží se nic; když se změnil seznam porušení (jiná pravidla, jiné odeslané hodnoty), aplikace se zeptá znovu. | 6 |
| R-07/AK4 | Čas, který v Praze neexistuje nebo se opakuje (dny přechodu, R-16/AK4), nejde zapsat ani po potvrzení; R-16 se porušit nesmí (Codex 2026-11-09). | 6 |
| R-14/AK1 | Blokace přes čekající nebo potvrzené rezervace: před uložením upozornění se seznamem (jméno, čas, telefon); po potvrzení se blokace uloží a rezervace zůstanou beze změny. Zrušená rezervace ani rezervace končící přesně v začátku blokace do seznamu nepatří; blokace bez dotčených rezervací se uloží bez upozornění. | 6 |
| R-17/AK1 | Čekající rezervace, jejíž čas už proběhl, zůstane `čeká na potvrzení` a je dál v liště (M-1); žádná operace bez majitelky stav nezmění (seznam operací R-10/AK1). | 6 |
| M-1/AK1 | Lišta nad přehledem ukáže všechny čekající rezervace bez ohledu na zobrazený týden, nejstarší termín první, s tlačítkem Potvrdit; potvrzená z lišty zmizí. Bez čekajících lišta ukáže „Žádná rezervace nečeká na potvrzení“. | 6 |
| M-2/AK3 | Týdenní přehled po–ne a denní přehled, přechod na předchozí a další týden nebo den; ukazuje rezervace všech stavů (stav barvou i textem) a blokace. Časy v pražském čase i v týdnu přechodu na letní a zimní čas. | 6 |
| M-3/AK5 | Zrušení vyžaduje volbu „na přání klienta“ / „ruším já“ (otázka 74); stav, kdo zrušil a audit se uloží v jedné transakci. Zrušenou rezervaci nejde potvrdit ani upravit. | 6 |
| M-3/AK6 | Úprava služby uloží nový snímek (R-13); úprava bez změny služby původní snímek nezmění. Úprava beze změny nezapíše audit. | 6 |
| M-3/AK7 | Současné potvrzení, zrušení, úprava a smazání téže rezervace: platí právě jedno pořadí, výsledek a audit odpovídají jemu (žádná potvrzená zrušená rezervace). | 6 |
| M-3/AK8 | Úprava ze zastaralého formuláře (rezervace se mezi otevřením a odesláním změnila) neprojde a aplikace ukáže aktuální stav; nic se nepřepíše (Codex 2026-11-09, T11). | 6 |
| M-3/AK9 | Úprava nekoliduje sama se sebou: posun rezervace o 30 minut v rámci jejího vlastního času projde (Codex 2026-11-09). | 6 |
| M-4/AK1 | Majitelka zapíše rezervaci (služba, místo, den, čas po 5 minutách, jméno, telefon, adresa u klienta, poznámka) se stejnými kontrolami údajů jako klient (R-08, R-09); uloží se jako `potvrzená` (otázka 70), audit s majitelkou. Dvojí odeslání uloží jednu. Bez ALTCHA a bez limitu na IP. | 6 |
| M-5/AK1 | Majitelka zablokuje úsek dne (od–do po 5 minutách) nebo celý den; i v den přechodu času pokryje celý pražský den (23 a 25 hodin). Blokovaný čas se klientům nenabídne a odeslání na něj neprojde (R-01/AK3). Blokaci jde odstranit, čas se pak znovu nabízí. Vytvoření i odstranění zapíše audit. | 6 |
| M-5/AK2 | Blokace s koncem před začátkem nebo stejným jako začátek neprojde, ani přímo v databázi. Blokace se smí překrývat navzájem. | 6 |
| M-9/AK1 | Auditní log ukáže každý typ záznamu česky (kdo, kdy, co, před → po), nejnovější první. Každá akce, kterou kód zapisuje, má svůj text (test shodí novou akci bez textu). | 6 |
| M-10/AK1 | Uložení rozvrhu, po kterém by čekající nebo potvrzená rezervace, která ještě neskončila (i probíhající, otázka 80), ležela celá nebo zčásti mimo pracovní dobu nebo v zavřený den: upozornění se seznamem před uložením; po potvrzení se rozvrh uloží a rezervace zůstanou. | 6 |
| M-11/AK1 | Smazání po potvrzení: rezervace zmizí, její čas se znovu nabízí a zapíše se audit `booking.deleted` (datum a čas, bez osobních údajů). Smazání a záznam jsou v jedné transakci: když selže zápis auditu, rezervace zůstane. Ve výpisu auditu se u záznamů smazané rezervace místo jména ukáže „smazaná rezervace“. | 6 |
| M-11/AK2 | Žádný auditní záznam rezervace neobsahuje jméno, telefon, adresu ani poznámku klienta (ověřeno v databázi pro všechny akce `booking.*`, i po úpravě těchto údajů); změna osobního údaje se zapíše jen jako „změněno“ bez hodnot (otázka 82). Role aplikace audit dál nesmí měnit (`UPDATE`, `DELETE` skončí chybou). Staré záznamy se jménem vyčistí migrace. | 6 |
| M-11/AK3 | Opakované odeslání formuláře smazané rezervace se bere jako nové odeslání se všemi kontrolami včetně ALTCHA (otázka 81). | 6 |
| M-12/AK1 | Majitelka vybere den nebo rozmezí dní; aplikace ukáže počet a seznam čekajících a potvrzených rezervací; po potvrzení jsou všechny zrušené (`owner`), každá s vlastním auditním záznamem, a aplikace vypíše jména a telefony. | 6 |
| M-12/AK2 | Když selže zrušení nebo audit jedné rezervace, nezruší se žádná. Když se seznam mezi zobrazením a potvrzením změnil, nezruší se nic a aplikace ukáže nový seznam. | 6 |
| L-3/AK1 | Auditní log má index podle data a podle typu (ověřeno v katalogu databáze). Výpis jde po 50 záznamech na stránku s filtrem období, typu a rezervace, v pevném pořadí i u záznamů se stejným časem (hromadné zrušení); dotaz nikdy nenačte víc než 51 řádků (jeden navíc jen zjistí, že existuje další stránka). Hranice 50 a 51 záznamů má test. | 6 |
| L-3/AK2 | Filtr auditu podle klienta (otázka 79). | 7 |

R-12/AK1 už blokace zmiňuje; test `booking-privacy.spec.ts` je doplní (plán fáze 5, krok 7).

## Technická rozhodnutí (Claude; druhý názor Codexu v kroku 1)

- **T1 Zámek:** každá operace majitelky, která mění rezervaci nebo obsazenost (potvrzení, zrušení, úprava, smazání, ruční zápis, blokace, rozvrh, hromadné zrušení), si vezme `lockAvailabilityWrites`. Souběh s klientským odesláním i mezi sebou pak řadí jeden zámek. Je to pomalejší než zámek řádku, ale pro jednu masérku zanedbatelné.
- **T2 Kontroly jako seznam porušení:** dnešní `domain/availability.ts` vrací, jestli je čas nabízený. Pro R-07 přidám čistou funkci, která vrátí seznam porušených pravidel (`OFF_GRID`, `OUTSIDE_HOURS`, `DAY_CLOSED`, `TOO_LATE`, `TOO_FAR`, `PAUSE`) a zvlášť překryv, který porušit nejde. Klientská cesta ji použije taky (každé porušení = odmítnutí), aby pravidla nebyla dvakrát. **Codex 2026-11-09:** klientská cesta si ponechá dnešní kódy chyb a jejich pořadí (`TIME_NOT_OFFERED` aj., `bookings/contracts.ts:38`; limit na telefon až po dostupnosti, `api.ts:126`), převod dělá tenká vrstva v `api.ts`. Před přepojením klienta porovná test starou a novou funkci na stejných případech včetně dnů přechodu a pauz. Neexistující a dvojznačný čas (R-16) je mezi neporušitelnými jako překryv. U úpravy se vlastní rezervace nepočítá do překryvu. Limit na telefon zůstává jen v klientské cestě (otázka 72).
- **T3 Dvoukrokové potvrzení (otázka 73):** akce vrátí `NEEDS_CONFIRMATION` se seznamem (kódy porušení nebo dotčené rezervace) a otiskem stavu. Formulář ho pošle zpět s potvrzením. Server pod zámkem spočítá seznam znovu, a když nesedí, vrátí nové `NEEDS_CONFIRMATION`. Otisk je seznam ID a verzí, ne tajemství; podvržený otisk nic neobejde, jen se server zeptá znovu. **Codex 2026-11-09:** otisk obsahuje operaci, odeslané hodnoty a výsledek kontroly (kódy porušení nebo ID a verze dotčených rezervací). Změna čehokoli z toho mezi oběma kroky = nová otázka. Otisk nedokazuje, že majitelka upozornění viděla. Přihlášená majitelka může krok potvrzení obejít ručně sestaveným požadavkem, ale tím jen potvrdí sama sobě, co smí. Přijímám to, protože upozornění chrání před omylem, ne před útokem.
- **T4 Kdo zrušil a původ (otázky 74, 72):** migrace přidá `cancelled_by` s kontrolou `(status = 'cancelled') = (cancelled_by is not null)` a `source` (`web` / `owner`, dnešní rezervace dostanou `web`). `countFutureByPhone` počítá jen `source = 'web'`.
- **T5 Blokace a rozvrh přes `bookings` (otázka 76):** `bookings` nabídne `addBlock`, `removeBlock`, `saveSchedule` a `cancelRange`. `settings` dostane funkce s předanou transakcí. Dnešní `settings.saveSchedule` se přesune (formulář rozvrhu bude volat `bookings`). Testy fáze 4 k rozvrhu se nemění, jen se přesměruje volání; očekávání zůstanou. Role dostane `INSERT, DELETE` na `blocks`.
- **T6 Smazání (otázka 82, varianta d; platí místo textu níže):** `DELETE` na `bookings` pro roli. Audit rezervací ukládá jen ID, stav, místo, čas a snímek služby. Osobní údaje klienta (`customerName`, `customerPhone`, `customerAddress`, `note`) se do `before` a `after` nezapisují; jejich změna jen jako seznam změněných polí bez hodnot. Výpis auditu (`app/`) si jména dohledá jedním dotazem přes `bookings` podle ID na stránce; chybějící rezervace = „smazaná rezervace“. Migrace odstraní `customerName` ze starých záznamů `booking.created` (běží pod správcem, role aplikace audit dál nemění). `bookings.deleteBooking` v jedné transakci smaže řádek a zapíše `booking.deleted`. Žádná funkce s právy vlastníka.
- ~~T6 původní (otázka 75 a, nahrazeno odpovědí 82)~~: Funkce `scrub_booking_audit` ve vlastní migraci a audit `booking.deleted` jen s datem a časem. **Codex 2026-11-09, ověřeno v dokumentaci PostgreSQL 18 (CREATE FUNCTION):** funkce dostane `SET search_path = public, pg_temp` (dočasné schéma poslední, jinak by šlo podvrhnout tabulku). Funkce vznikne a `REVOKE ALL … FROM PUBLIC` a `GRANT EXECUTE … TO massage_runtime` proběhnou v jedné transakci, protože nová funkce má jinak právo spuštění pro všechny. Funkce běží s právy svého vlastníka (ne vlastníka tabulky), vlastník tedy musí být správce migrací. Funkce zná pevný seznam klíčů s osobními údaji (`customerName`, `customerPhone`, `customerAddress`, `note`) v `before` i `after` a mění jen záznamy `booking.*` s daným `entity_id`. Když rezervace s tím ID ještě existuje, skončí chybou (čte cizí tabulku `bookings`, výjimka z vlastnictví tabulek se zapíše do architecture.md). Volá ji `audit/api.ts` (`scrubBookingEntries(tx, id)`), protože audit vlastní tabulku. `bookings.deleteBooking` v jedné transakci smaže řádek, zavolá vyčištění a zapíše `booking.deleted`.
- **T11 Verze rezervace (Codex 2026-11-09):** sloupec `version` (číslo, každá změna ho zvýší). Formulář detailu ho pošle a úprava, zrušení i potvrzení z detailu se starou verzí vrátí `STALE`. Bez toho by druhý otevřený formulář tiše přepsal novější změnu starými hodnotami (M-3/AK8). Potvrzení z lišty verzi nepotřebuje (mění jen stav a je idempotentní, M-3/AK4).
- **T7 Audit jako uzavřený seznam akcí:** akce budou výčet v `audit/contracts.ts` a kontrola v databázi. Texty („Změněna pracovní doba ve středu: 9–17 → 10–18“) skládá `app/` z `cs.ts`. Test projde výčet a u každé akce ověří, že má text (M-9/AK1).
- **T8 Index a stránkování auditu (L-3):** migrace přidá indexy `(occurred_at)` a `(action, occurred_at)` a index `(entity_id)` pro filtr rezervace. Výpis `LIMIT 51` (51. řádek říká, že existuje další stránka) s `OFFSET`; pro desítky tisíc záznamů stačí. Řazení `occurred_at desc, id desc`, aby záznamy se stejným časem (jedna transakce hromadného zrušení) měly pevné pořadí (Codex 2026-11-09).
- **T9 Seznam operací R-10/AK1:** nové operace `bookings` (`cancelBooking`, `updateBooking`, `deleteBooking`, `createManualBooking`, `addBlock`, `removeBlock`, `saveSchedule`, `cancelRange`) přibudou do seznamu v `owner.test.ts` jako operace jen pro majitelku.
- **T10 Stránky:** `/sprava` (lišta a týden, `?tyden=RRRR-MM-DD`, `?den=`), `/sprava/rezervace/[id]` (detail, zrušení, úprava, smazání), `/sprava/rezervace/nova`, `/sprava/blokace`, `/sprava/hromadne-zruseni`, `/sprava/audit`. Barvy stavů jen jako třídy Tailwindu s textem vedle. Vzhled řeší fáze 8. Jak Next.js 16.4.5 předává parametry dynamické cesty (`[id]`), ověřím v `node_modules/next/dist/docs` (krok 2).

## Hotovo, když (kontroluje skript, ne dojem)

1. `npm run check` zelený lokálně i v CI, uzavřené fáze 1–5 dál procházejí.
2. `npm run check:requirements -- --phase 6` projde.
3. Integrační testy pod rolí aplikace: R-07 (upozornění i překryv), R-14, M-10, M-11 (údaje z auditu pryč, role audit přímo nezmění), M-12 (všechno nebo nic), souběh potvrzení, zrušení a úpravy.
4. Playwright lokálně: lišta a potvrzení, týden a den, detail se zrušením a úpravou, ruční zápis s upozorněním, blokace s upozorněním, smazání, hromadné zrušení, auditní log po stránkách.
5. Vložené chyby (návrh, doplním v kroku 10): ruční zápis přes překryv, úprava bez kontroly překryvu, blokace bez upozornění, M-10 bez kontroly, hromadné zrušení po částech (bez transakce), jméno nebo telefon zapsané do auditu při vytvoření nebo úpravě, potvrzení zrušené rezervace, lišta bez minulých čekajících, operace majitelky bez přihlášení, audit bez textu pro novou akci, výpis auditu bez limitu, celodenní blokace v den přechodu o hodinu kratší, úprava ze zastaralého formuláře přijatá, smazání bez zápisu auditu. Nějaký test je chytí; vypíšu všechny provedené a výsledek.
6. Na veřejné adrese projdou testy jen pro čtení a Tomáš ručně ověří správu (krok 14).

## Kroky

| # | Krok | Typ | Co se děje | Hotovo, když |
|---|---|---|---|---|
| 1 | Rozhodnutí a kritéria | čeká na Tomáše | Odpovědi 70–81 (druhý názor Codexu hotový), kritéria do spec.md. | Kritéria ve spec.md, rozhodnutí v tomto plánu |
| 2 | Dokumentace | ověřování | PostgreSQL: `SECURITY DEFINER`, `search_path`, práva na funkce; Neon: vlastník funkce. Next.js 16.4.5: dynamická cesta, `searchParams`. Zápis do decisions.md, A- a S-pravidla do architecture.md. | Fakta v decisions.md, pravidla v architecture.md |
| 3 | Přehled a lišta | práce | M-1, M-2/AK3, R-17. | Testy; commit |
| 4 | Detail: zrušení a úprava | práce | Migrace `cancelled_by`, T2, T3, M-3/AK2–AK7. | Testy; commit |
| 5 | Ruční zápis | práce | M-4, R-07, R-06/AK5. | Testy; commit |
| 6 | Blokace | práce | T5, M-5, R-14, R-12 s blokací. | Testy; commit |
| 7 | Rozvrh přes rezervace | práce | M-10, přesun `saveSchedule`. | Testy fáze 4 beze změny očekávání; commit |
| 8 | Smazání a hromadné zrušení | práce | Migrace funkce a práv, M-11, M-12. | Testy; commit |
| 9 | Auditní log | práce | T7, T8, M-9, L-3. | Testy; commit |
| 10 | Testy a kontrola | ověřování | Playwright lokálně, `--phase 6`, vložené chyby. | Vše zelené, vložené chyby chycené |
| 11 | Review Codexem | ověřování | Práva a funkce auditu, souběh, odchylky od spec, nadbytečný kód. | Žádný otevřený nález vysoké závažnosti |
| 12 | Databáze na internetu | čeká na Tomáše | `npm run db:setup-deployed` (migrace, práva, funkce). | Skript skončí ✔ |
| 13 | Push a nasazení | čeká na Tomáše | Push na „push“, CI, Vercel. | CI zelené, produkce na novém commitu |
| 14 | Ověření na internetu | čeká na Tomáše | Testy jen pro čtení; Tomáš projde lištu, detail, ruční zápis, blokaci, smazání testovací rezervace a audit. | Testy projdou, Tomáš potvrdí |
| 15 | Schválení fáze | hotovo | Shrnutí, důkazy, `--phase 6`. | Tomášovo OK, „Uzavřené fáze: 1, 2, 3, 4, 5, 6.“ |

## Commity

Lokální commit po každém kroku 3–9 se zelenou kontrolou. Push až po kroku 12. Push na `main` = produkční nasazení (decisions.md 2026-11-09): před pushem projdu migrace a proměnné a ověřím CI hned po pushi.

## Rizika

- Fáze je větší než fáze 5 (13 požadavků, 6 nových stránek). Když se kroky 3–9 protáhnou, navrhnu rozdělit nasazení (otázka 79 b).
- Přesun `saveSchedule` (T5) sahá na uzavřenou fázi 4. Očekávání jejích testů se nemění (pravidlo 61), jen kód, který testy volají.
- Výpis auditu skládá záznamy a jména ze dvou modulů v `app/`; pro 50 záznamů na stránce je to jeden dotaz navíc (T6).
- Mezi migrací na Neonu a nasazením stará verze nezná `cancelled_by`. Kontrola `(status = 'cancelled') = (cancelled_by is not null)` by jí nevadila, protože stará verze nic neruší. Ověřím v kroku 12, stejně jako okno ve fázi 5.
- Týdenní přehled v týdnu přechodu času: den má 23 nebo 25 hodin. Hranice dne počítá `prague-time.ts`, test M-2/AK3 to pokryje.

## Čas (jen pro nás)

| Krok | Začátek | Konec | Poznámka |
|---|---|---|---|
| | | | |

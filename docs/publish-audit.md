# Kontrola před zveřejněním

Stav k 14. 12. 2026. Výchozí commit aplikace: `256e3a6`. Kontrola nic nemaže a historii nemění.

## Rozsah a výsledek

- `gitleaks git . --redact`, verze 8.30.1: návratový kód 0, prověřeno 177 commitů, žádný nález. Výsledek platí pro detekční pravidla nástroje, není potvrzením vhodnosti všech textů ke zveřejnění.
- Ručně prohledány aktuální verzované textové soubory mimo `src/` a `tests/`. Kontrola hledala provozní informace, kontakty, osobní jména, cesty s uživatelským jménem a pracovní poznámky. Výstup hledání obsahoval jen soubor, čísla řádků a kategorii.
- Soubory prostředí, místní nastavení nástrojů a databázové výpisy nebyly otevřeny. Automatické načítání souborů prostředí při výpisu testů a kontrolách bylo zablokováno dočasnou ochranou.
- Binární obrázky připravené v pracovním stromu nejsou tímto textovým auditem ověřené.

## Nálezy

Řádky původního README odkazují na stav před úpravou. Ostatní zdrojové dokumenty zůstaly beze změny. Hodnoty neveřejných údajů se zde neopakují.

| ID | Kde | Co bylo nalezeno | Závažnost | Návrh řešení a stav |
| --- | --- | --- | --- | --- |
| A-01 | Původní `README.md:29–59` | Neveřejné provozní postupy a podrobnosti místního prostředí. | střední | Z nového README odstraněno bez přesunu. Starší verze zůstávají v historii; další postup určí Tomáš. |
| A-02 | `docs/decisions.md:73–86,90–94` | Podrobnosti provozu a ochrany přístupu, které nejsou potřeba pro portfolio. | střední | Ponecháno podle zadání. Tomáš rozhodne o rozsahu veřejné dokumentace. |
| A-03 | `docs/plany/plan-phase-8.md:17`; commit `1fd8fff` | Absolutní cesta do uživatelského profilu a dočasného pracovního adresáře. | střední | Tomáš rozhodne o anonymizaci dokumentu a zacházení s historií. Plány se v této úloze nesmějí měnit. |
| A-04 | Původní `README.md:7–12`; `docs/project-status.md` | Interní stav, navazující úkoly a místní pracovní postup. | nízká | Oddíl Navázat přesunut beze změny na výslovný pokyn. Jeho veřejné ponechání musí posoudit Tomáš. |
| A-05 | `docs/spec.md:103–105,150,179–224,308,314–322,358–392`; `docs/decisions.md:59,99–115`; `docs/architecture.md:78–80,94,98,131–132`; `docs/plany/plan-phase-1.md:5` a pracovní oddíly plánů fází 2–9 | Interní otázky, pracovní pokyny, odkazy na dočasné výstupy a historické stavy. | nízká | Ponecháno. Tomáš rozhodne, které části archivovat nebo upravit před zveřejněním. |
| A-06 | `docs/spec.md:36,138,197,252,261–272,383`; `docs/architecture.md:147`; `docs/decisions.md:40,42–47,52,115` | Technické informace o ochraně přístupu a interní provozní souvislosti. | nízká | Zaznamenáno bez přebírání obsahu. Dokumenty podle zadání neměněny. |
| A-07 | `docs/plany/plan-phase-1.md:11–35`, `plan-phase-2.md:8,26–62`, `plan-phase-3.md:38,42`, `plan-phase-4.md:11–20,58,104–135`, `plan-phase-5.md:8–54,67–84,107–152`, `plan-phase-6.md:16–28,61,109`, `plan-phase-7.md:14–25,39,70–71`, `plan-phase-8.md:20,68–141`, `plan-phase-9.md:8–16,35–84,103`; odpovídající HTML plánů fází 1–5 | Další provozní informace v pracovních plánech. | nízká | Jen čtení. Tomáš rozhodne o veřejném rozsahu plánů. |
| A-08 | `docs/spec.md:7`; `docs/decisions.md:104`; historie Gitu | Osobní jméno postavy, jméno fotografa v uvedení zdroje a kontaktní metadata autora commitů. V historii je jedna různá e-mailová identita. | nízká | U postavy není nezávisle doložen původ. Fotograf je uveden kvůli zdroji fotografie. Tomáš posoudí osobní údaje a metadata autora před zveřejněním; hodnoty se zde neopakují. |

Shody ve schématech migrací, konfiguraci CI a skriptech byly také prověřeny. Názvy databázových polí a knihoven samy o sobě nejsou dokladem úniku. Gitleaks v historii nenahlásil žádnou hodnotu k řešení.

## Původ ukázkových dat

`docs/spec.md:15` výslovně říká, že data jsou vymyšlená. Komentáře v migraci `0001` (řádky 5–7) a `migrations/0008_contact.sql:8–9` totéž uvádějí u výchozí služby a kontaktu. Vkládání dat v SQL migracích se týká služby, kontaktu, rozvrhu a pravidel; nebyla nalezena migrační sada skutečných klientů nebo rezervací.

Tím je doložen záměr a původ výchozích dat v repozitáři. Nelze tím nezávisle ověřit, že každé příkladové jméno či číslo neodpovídá skutečnému člověku. Obsah nasazené databáze nebyl kontrolován. Tomáš musí před zveřejněním potvrdit, že ručně vložené údaje v ukázce jsou také vymyšlené.

## Rozhodnutí před zveřejněním

Nejdřív vyřešit A-02 a A-03 a potvrdit původ ručně vložených dat. Potom rozhodnout o pracovních dokumentech, původních verzích README, metadatech autora a obrázcích. Žádné zveřejnění ani změna historie nebyly provedeny.
